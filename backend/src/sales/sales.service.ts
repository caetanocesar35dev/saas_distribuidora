import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod, Prisma, Role } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import {
  addCustomerBottleBalance,
  addStoreBottleStock,
  recordBottleMovement,
} from '../bottles/bottle-ledger';
import { lockCashShared } from '../cash-register/cash-lock';
import { paginate, pageArgs } from '../common/dto/pagination.dto';
import {
  fromCents,
  roundMoney,
  roundUnitCost,
  toCents,
} from '../common/utils/money';
import { addDays, startOfDayInTz } from '../common/utils/time';
import { Env } from '../config/env';
import { assertCreditLimit } from '../customers/credit-limit';
import { addCustomerDebt } from '../customers/customer-ledger';
import {
  ManagerApproval,
  verifyManagerApproval,
} from '../customers/manager-approval';
import { PrismaTx } from '../prisma/prisma.extension';
import { PrismaService } from '../prisma/prisma.service';
import { ensureOpenCash } from '../cash-register/cash-auto';
import {
  CreateLateSaleDto,
  CreateSaleDto,
  ListSalesQuery,
} from './dto/sales.dto';
import { itemTotalCents, toUnits } from './packs';
import { channelWhere } from './sale-channels';
import { resolveSaleChannel } from './sale-channels.service';
import { LowStockService } from '../stock/low-stock.service';
import { isQuoteExpired } from './quote-rules';

export interface SaleLineInput {
  storeProductId: string;
  /** Unidades avulsas (sem contar os fardos). */
  quantity: number;
  /** Fardos (venda em lote). */
  packs?: number;
  /** Unidades por fardo já gravadas (item de comanda); sem isso, vem do cadastro do produto. */
  packSize?: number | null;
  /** Só para uso interno (comanda: preço do momento em que o item foi adicionado). */
  price?: number;
  packPrice?: number | null;
  costPrice?: number;
}

export interface CreateSaleInput {
  storeId: string;
  companyId: string;
  userId: string;
  paymentMethod: PaymentMethod;
  /** Origem da venda (balcão, iFood...); sem ela, vale a padrão da empresa. */
  channelId?: string;
  customerId?: string | null;
  discount?: number;
  lines: SaleLineInput[];
  bottleReturns?: { bottleTypeId: string; quantity: number }[];
  /** Cascos que o cliente compra (o preço vem do tipo de vasilhame). */
  bottlePurchases?: { bottleTypeId: string; quantity: number }[];
  commandTabId?: string;
  /** O estoque já foi baixado antes (itens da comanda): não baixa de novo. */
  skipStock?: boolean;
  /** Papel de quem vende na loja: decide se pode passar do limite de crédito do fiado. */
  role: Role;
  /** Gerente ou dono confirmou a venda fiada acima do limite de crédito. */
  allowOverCreditLimit?: boolean;
  /**
   * Quem autorizou passar do limite, quando não é quem vende (gerente que digitou e-mail e senha
   * na tela do atendente). Sem isso, quem confirmou foi o próprio vendedor (`userId`).
   */
  creditApproverId?: string;
  /**
   * Venda antiga lançada depois: quando ela aconteceu. A venda fica com essa data e ganha
   * `registeredAt` = agora; o dinheiro entra no caixa aberto agora.
   */
  soldAt?: Date;
  /**
   * Orçamento que virou esta venda: tem de estar aberto. Dentro da validade, os produtos dele saem
   * com o preço do orçamento; vencido, com o preço de hoje. O orçamento passa a "Virou venda".
   */
  quoteId?: string;
}

/** Vasilhames de uma venda, por tipo, já conferidos (ver `planBottles`). */
interface BottlePlan {
  rows: {
    typeId: string;
    /** Saem emprestados (viram dívida do cliente). */
    borrowed: number;
    /** Vazios devolvidos na hora. */
    gave: number;
    /** Cascos comprados (ficam do cliente). */
    purchased: number;
    unitPrice: number | null;
  }[];
  /** Valor dos cascos comprados, em centavos (entra no total da venda). */
  purchaseCents: number;
}

const SALE_SELECT = {
  id: true,
  storeId: true,
  total: true,
  totalCost: true,
  discount: true,
  bottlesTotal: true,
  paymentMethod: true,
  status: true,
  createdAt: true,
  registeredAt: true,
  userId: true,
  user: { select: { id: true, name: true } },
  creditApprovedBy: { select: { id: true, name: true } },
  customerId: true,
  customer: { select: { id: true, name: true, phone: true } },
  commandTabId: true,
  quoteId: true,
  quote: { select: { id: true, number: true } },
  // A origem aparece mesmo se tiver sido excluída depois (leitura de relação não filtra).
  channel: { select: { id: true, name: true } },
  items: {
    where: { deletedAt: null },
    select: {
      id: true,
      storeProductId: true,
      quantity: true,
      packs: true,
      packSize: true,
      packPrice: true,
      price: true,
      costPrice: true,
      storeProduct: {
        select: {
          product: { select: { code: true, name: true, packName: true } },
        },
      },
    },
  },
  bottleMovements: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      type: true,
      quantity: true,
      unitPrice: true,
      bottleTypeId: true,
      bottleType: { select: { name: true } },
      description: true,
    },
  },
} satisfies Prisma.SaleSelect;

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
    private readonly lowStock: LowStockService,
  ) {}

  /**
   * Venda antiga lançada depois (só gerente e dono, decisão do usuário): igual à venda normal
   * (estoque, caixa aberto agora, fiado e limite), mas com a data em que aconteceu.
   */
  async createLate(
    storeId: string,
    companyId: string,
    userId: string,
    dto: CreateLateSaleDto,
    role: Role,
  ) {
    const soldAt = new Date(dto.soldAt);
    // Um minuto de folga para a diferença de relógio entre o navegador e o servidor.
    if (soldAt.getTime() > Date.now() + 60_000) {
      throw new BadRequestException('A data da venda não pode ser no futuro.');
    }
    return this.create(storeId, companyId, userId, dto, role, soldAt);
  }

  /** "DD/MM/AAAA HH:mm" no fuso da aplicação (descrição da entrada no caixa). */
  private formatSoldAt(date: Date): string {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: this.config.get('APP_TIMEZONE', { infer: true }),
      dateStyle: 'short',
      timeStyle: 'short',
    })
      .format(date)
      .replace(',', '');
  }

  async create(
    storeId: string,
    companyId: string,
    userId: string,
    dto: CreateSaleDto,
    role: Role,
    soldAt?: Date,
  ) {
    // Itens repetidos viram uma linha só (somando unidades avulsas e fardos).
    const merged = new Map<string, { quantity: number; packs: number }>();
    for (const item of dto.items) {
      const line = merged.get(item.storeProductId) ?? { quantity: 0, packs: 0 };
      line.quantity += item.quantity;
      line.packs += item.packs ?? 0;
      merged.set(item.storeProductId, line);
    }

    const credit = await this.creditApproval(storeId, dto, role);
    // Sem caixa aberto, abre um sozinho (decisão do usuário: o caixa não depende de abrir à mão).
    await ensureOpenCash(this.prisma, storeId);
    const saleId = await this.prisma.$transaction((tx) =>
      this.createInTx(tx, {
        storeId,
        companyId,
        userId,
        paymentMethod: dto.paymentMethod,
        channelId: dto.channelId,
        customerId: dto.customerId,
        discount: dto.discount,
        lines: [...merged].map(([storeProductId, line]) => ({
          storeProductId,
          ...line,
        })),
        bottleReturns: dto.bottleReturns,
        bottlePurchases: dto.bottlePurchases,
        ...credit,
        soldAt,
        quoteId: dto.quoteId,
      }),
    );
    await this.lowStock.afterStockDecrease(storeId, [...merged.keys()]);
    return this.get(storeId, saleId);
  }

  /**
   * Quem decide o limite de crédito do fiado: quem vende ou, se o atendente trouxe a autorização
   * de um gerente/dono (e-mail e senha conferidos agora), o papel de quem autorizou, já confirmado.
   */
  async creditApproval(
    storeId: string,
    dto: { allowOverCreditLimit?: boolean; managerApproval?: ManagerApproval },
    role: Role,
  ): Promise<{
    role: Role;
    allowOverCreditLimit?: boolean;
    creditApproverId?: string;
  }> {
    if (!dto.managerApproval)
      return { role, allowOverCreditLimit: dto.allowOverCreditLimit };
    const approver = await verifyManagerApproval(
      this.prisma,
      storeId,
      dto.managerApproval,
    );
    return {
      role: approver.role,
      allowOverCreditLimit: true,
      creditApproverId: approver.userId,
    };
  }

  /**
   * Cria a venda DENTRO de uma transação já aberta (também usada para fechar comanda).
   * Tudo ou nada: estoque, venda, itens, caixa ou fiado e vasilhames.
   * Preço e custo vêm sempre do banco (ou do item da comanda), nunca do cliente.
   */
  async createInTx(tx: PrismaTx, input: CreateSaleInput): Promise<string> {
    const { storeId, companyId } = input;

    await lockCashShared(tx, storeId);
    const cash = await tx.cashRegister.findFirst({
      where: { storeId, status: 'OPEN' },
    });
    if (!cash)
      throw new ConflictException(
        'Não há caixa aberto. Abra o caixa antes de realizar vendas.',
      );

    const quotePrices = input.quoteId
      ? await this.claimQuote(tx, storeId, input.quoteId)
      : null;

    const customerId = input.customerId ?? null;
    if (input.paymentMethod === 'CREDIT_STORE' && !customerId) {
      throw new BadRequestException(
        'Para vendas a prazo (fiado) é obrigatório informar o cliente.',
      );
    }
    let creditLimit: number | null = null;
    if (customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, companyId },
      });
      if (!customer)
        throw new NotFoundException('Cliente não encontrado nesta empresa.');
      creditLimit = customer.creditLimit;
    }

    // ---- produtos e estoque ----------------------------------------------------------------
    const productIds = [...new Set(input.lines.map((l) => l.storeProductId))];
    const products = await tx.storeProduct.findMany({
      where: {
        id: { in: productIds },
        storeId,
        product: { deletedAt: null },
        ...(input.skipStock ? {} : { isActive: true }),
      },
      select: {
        id: true,
        price: true,
        packPrice: true,
        costPrice: true,
        stock: true,
        product: {
          select: { name: true, bottleTypeId: true, packQuantity: true },
        },
      },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    if (byId.size !== productIds.length) {
      throw new NotFoundException(
        'Produto não encontrado, inativo ou de outra loja.',
      );
    }

    // ---- fardos -> unidades (daqui em diante, `quantity` é o total em unidades) -------------
    const lines = input.lines.map((original) => {
      // Produto do orçamento ainda válido: o preço prometido (unidade e embalagem).
      const promised = quotePrices?.get(original.storeProductId);
      const l = promised ? { ...original, ...promised } : original;
      const p = byId.get(l.storeProductId)!;
      const { units, packs, packSize } = toUnits(
        p.product.name,
        l.quantity,
        l.packs ?? 0,
        l.packSize ?? p.product.packQuantity,
      );
      return { ...l, quantity: units, packs, packSize };
    });

    if (!input.skipStock) {
      const wanted = new Map<string, number>();
      for (const l of lines)
        wanted.set(
          l.storeProductId,
          (wanted.get(l.storeProductId) ?? 0) + l.quantity,
        );
      // Ordem fixa evita deadlock entre vendas simultâneas que tocam os mesmos produtos.
      for (const [id, quantity] of [...wanted].sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        const result = await tx.storeProduct.updateMany({
          where: { id, storeId, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (result.count === 0) {
          const p = byId.get(id)!;
          throw new ConflictException(
            `Estoque insuficiente para o produto "${p.product.name}". Disponível: ${p.stock}, solicitado: ${quantity}.`,
          );
        }
      }
    }

    // ---- totais ----------------------------------------------------------------------------
    let subtotalCents = 0;
    let costCents = 0;
    const itemRows = lines.map((line) => {
      const p = byId.get(line.storeProductId)!;
      const price = roundMoney(line.price ?? p.price);
      // Item de comanda traz o preço do momento em que entrou, inclusive o da embalagem.
      const packPrice =
        line.packs > 0
          ? line.price === undefined
            ? p.packPrice
            : (line.packPrice ?? null)
          : null;
      const costPrice = roundUnitCost(line.costPrice ?? p.costPrice);
      const row = {
        storeProductId: line.storeProductId,
        quantity: line.quantity,
        packs: line.packs,
        packSize: line.packSize,
        price,
        packPrice,
        costPrice,
      };
      subtotalCents += itemTotalCents(row);
      costCents += toCents(roundMoney(costPrice * line.quantity));
      return row;
    });
    const discountCents = toCents(input.discount ?? 0);
    if (discountCents > subtotalCents) {
      throw new BadRequestException(
        'O desconto não pode ser maior que o valor total da venda.',
      );
    }
    // `lines` já está em unidades: 2 fardos de 12 com vasilhame levam 24 vasilhames.
    const bottles = await this.planBottles(
      tx,
      { ...input, lines },
      byId,
      customerId,
    );
    // O desconto vale só sobre os produtos; os cascos comprados entram depois, pelo preço cheio.
    const total = fromCents(
      subtotalCents - discountCents + bottles.purchaseCents,
    );

    // Limite de crédito antes de gravar a venda: passando dele, a venda guarda quem autorizou.
    const overCreditLimit =
      input.paymentMethod === 'CREDIT_STORE' &&
      (await assertCreditLimit(tx, {
        customerId: customerId!,
        companyId,
        creditLimit,
        amount: total,
        role: input.role,
        allowOverLimit: input.allowOverCreditLimit,
      }));

    // ---- venda e itens ---------------------------------------------------------------------
    const channelId = await resolveSaleChannel(tx, companyId, input.channelId);
    const sale = await tx.sale.create({
      data: {
        storeId,
        channelId,
        total,
        totalCost: fromCents(costCents),
        discount: fromCents(discountCents),
        bottlesTotal: fromCents(bottles.purchaseCents),
        paymentMethod: input.paymentMethod,
        status: 'COMPLETED',
        userId: input.userId,
        customerId,
        commandTabId: input.commandTabId,
        quoteId: input.quoteId ?? null,
        creditApprovedById: overCreditLimit
          ? (input.creditApproverId ?? input.userId)
          : null,
        ...(input.soldAt
          ? { createdAt: input.soldAt, registeredAt: new Date() }
          : {}),
      },
    });
    await tx.saleItem.createMany({
      data: itemRows.map((r) => ({ ...r, saleId: sale.id })),
    });

    // ---- caixa ou fiado --------------------------------------------------------------------
    if (input.paymentMethod === 'CREDIT_STORE') {
      if (total > 0) await addCustomerDebt(tx, customerId!, storeId, total);
    } else if (total > 0) {
      await tx.cashMovement.create({
        data: {
          cashRegisterId: cash.id,
          type: 'SALE',
          amount: total,
          description: input.soldAt
            ? `Venda #${sale.id.slice(0, 8)} lançada depois (de ${this.formatSoldAt(input.soldAt)})`
            : `Venda #${sale.id.slice(0, 8)}`,
        },
      });
    }

    await this.registerBottles(tx, storeId, bottles, sale.id, customerId);
    if (input.quoteId)
      await tx.quote.update({
        where: { id: input.quoteId },
        data: { status: 'CONVERTED' },
      });
    return sale.id;
  }

  /**
   * Trava o orçamento que vai virar venda e confere que ele está aberto (dois atendentes não o
   * convertem duas vezes). Devolve os preços prometidos por produto, ou null se já venceu.
   */
  private async claimQuote(
    tx: PrismaTx,
    storeId: string,
    quoteId: string,
  ): Promise<Map<string, { price: number; packPrice: number | null }> | null> {
    await tx.$queryRaw`SELECT id FROM tb_quotes WHERE id = ${quoteId} AND "storeId" = ${storeId} FOR UPDATE`;
    const quote = await tx.quote.findFirst({
      where: { id: quoteId, storeId },
      select: {
        status: true,
        validUntil: true,
        items: {
          where: { deletedAt: null },
          select: { storeProductId: true, price: true, packPrice: true },
        },
      },
    });
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');
    if (quote.status === 'CONVERTED')
      throw new ConflictException('Este orçamento já virou venda.');
    if (quote.status === 'REJECTED')
      throw new ConflictException(
        'Este orçamento foi recusado. Reabra antes de transformar em venda.',
      );
    if (isQuoteExpired(quote.validUntil, new Date())) return null;
    return new Map(
      quote.items.map((i) => [
        i.storeProductId,
        { price: i.price, packPrice: i.packPrice },
      ]),
    );
  }

  /**
   * Vasilhames da venda, ANTES de gravá-la (o valor dos cascos comprados entra no total). Cada
   * unidade de produto com vasilhame leva 1 vasilhame; desses, o cliente compra alguns cascos
   * (ficam dele) e o resto vai emprestado (vira dívida). Ele também pode devolver vazios na hora.
   * Quem sai devendo (ou com crédito) precisa estar identificado; quem só compra o casco, não.
   */
  private async planBottles(
    tx: PrismaTx,
    input: CreateSaleInput,
    products: Map<string, { product: { bottleTypeId: string | null } }>,
    customerId: string | null,
  ): Promise<BottlePlan> {
    // Na venda em lote, `quantity` já é o total em unidades (fardos convertidos).
    const taken = new Map<string, number>();
    for (const line of input.lines) {
      const bottleTypeId = products.get(line.storeProductId)!.product
        .bottleTypeId;
      if (bottleTypeId)
        taken.set(bottleTypeId, (taken.get(bottleTypeId) ?? 0) + line.quantity);
    }
    const sum = (list?: { bottleTypeId: string; quantity: number }[]) => {
      const map = new Map<string, number>();
      for (const r of list ?? [])
        map.set(r.bottleTypeId, (map.get(r.bottleTypeId) ?? 0) + r.quantity);
      return map;
    };
    const returned = sum(input.bottleReturns);
    const bought = sum(input.bottlePurchases);

    const typeIds = [
      ...new Set([...taken.keys(), ...returned.keys(), ...bought.keys()]),
    ].sort();
    if (typeIds.length === 0) return { rows: [], purchaseCents: 0 };

    const types = await tx.bottleType.findMany({
      where: { id: { in: typeIds }, companyId: input.companyId },
      select: {
        id: true,
        name: true,
        price: true,
        storeStocks: {
          where: { storeId: input.storeId, deletedAt: null },
          select: { price: true },
        },
      },
    });
    if (types.length !== typeIds.length)
      throw new NotFoundException(
        'Tipo de vasilhame não encontrado nesta empresa.',
      );
    // Preço do casco: o próprio da loja e, sem ele, o da empresa.
    const typeById = new Map(
      types.map((t) => [
        t.id,
        { name: t.name, price: t.storeStocks[0]?.price ?? t.price },
      ]),
    );

    let purchaseCents = 0;
    const rows = typeIds.map((typeId) => {
      const type = typeById.get(typeId)!;
      const took = taken.get(typeId) ?? 0;
      const gave = returned.get(typeId) ?? 0;
      const purchased = bought.get(typeId) ?? 0;
      let unitPrice: number | null = null;
      if (purchased > 0) {
        if (type.price === null)
          throw new BadRequestException(
            `O casco "${type.name}" não tem preço cadastrado. Defina o preço em Vasilhames ou deixe o vasilhame como troca ou empréstimo.`,
          );
        if (purchased > took)
          throw new BadRequestException(
            `Só dá para comprar o casco dos vasilhames que saem nesta venda: ${took} de "${type.name}".`,
          );
        unitPrice = roundMoney(type.price);
        purchaseCents += toCents(unitPrice) * purchased;
      }
      const borrowed = took - purchased;
      if (borrowed !== gave && !customerId) {
        throw new BadRequestException(
          'Para ficar com saldo devedor ou credor de vasilhames, é obrigatório selecionar um cliente na venda.',
        );
      }
      return { typeId, borrowed, gave, purchased, unitPrice };
    });
    return { rows, purchaseCents };
  }

  /** Grava os movimentos de vasilhame planejados em `planBottles`, já com a venda criada. */
  private async registerBottles(
    tx: PrismaTx,
    storeId: string,
    plan: BottlePlan,
    saleId: string,
    customerId: string | null,
  ) {
    const shortId = saleId.slice(0, 8);
    for (const { typeId, borrowed, gave, purchased, unitPrice } of plan.rows) {
      // TODO(decisão-produto): o estoque de vasilhame pode ficar negativo numa venda (não se barra o PDV);
      // nas movimentações manuais ele nunca fica negativo.
      // Na venda o estoque de vasilhame pode ficar negativo: não se barra a venda por isso.
      if (purchased > 0) {
        // O casco é do cliente agora: sai do estoque da loja, sem virar dívida.
        await addStoreBottleStock(tx, storeId, typeId, -purchased, true);
        await recordBottleMovement(tx, {
          storeId,
          bottleTypeId: typeId,
          quantity: -purchased,
          type: 'CUSTOMER_PURCHASE',
          unitPrice,
          customerId,
          saleId,
          description: `Casco comprado (venda #${shortId})`,
        });
      }
      if (borrowed > 0) {
        await addStoreBottleStock(tx, storeId, typeId, -borrowed, true);
        if (customerId)
          await addCustomerBottleBalance(
            tx,
            customerId,
            storeId,
            typeId,
            borrowed,
          );
        await recordBottleMovement(tx, {
          storeId,
          bottleTypeId: typeId,
          quantity: -borrowed,
          type: 'CUSTOMER_BORROW',
          customerId,
          saleId,
          description: `Empréstimo automático (venda #${shortId})`,
        });
      }
      if (gave > 0) {
        await addStoreBottleStock(tx, storeId, typeId, gave, true);
        if (customerId)
          await addCustomerBottleBalance(
            tx,
            customerId,
            storeId,
            typeId,
            -gave,
          );
        await recordBottleMovement(tx, {
          storeId,
          bottleTypeId: typeId,
          quantity: gave,
          type: 'CUSTOMER_RETURN',
          customerId,
          saleId,
          description: `Devolução no PDV (venda #${shortId})`,
        });
      }
    }
  }

  async get(storeId: string, id: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id, storeId },
      select: SALE_SELECT,
    });
    if (!sale) throw new NotFoundException('Venda não encontrada.');
    return sale;
  }

  async list(storeId: string, query: ListSalesQuery) {
    const tz = this.config.get('APP_TIMEZONE', { infer: true });
    const where: Prisma.SaleWhereInput = {
      storeId,
      ...(query.search ? { id: { startsWith: query.search } } : {}),
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...channelWhere(query.channelId),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate
                ? { gte: dayStart(query.startDate, tz) }
                : {}),
              ...(query.endDate
                ? { lt: addDays(dayStart(query.endDate, tz), 1) }
                : {}),
            },
          }
        : {}),
    };

    const [data, totalItems, totals] = await Promise.all([
      this.prisma.sale.findMany({
        where,
        select: SALE_SELECT,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.sale.count({ where }),
      // Receita e lucro: só vendas concluídas dentro do mesmo filtro.
      this.prisma.sale.aggregate({
        where: { ...where, status: 'COMPLETED' },
        _sum: { total: true, totalCost: true, bottlesTotal: true },
      }),
    ]);

    // Faturamento é só dos produtos: os cascos comprados vêm à parte (não têm lucro).
    const bottlesCents = toCents(totals._sum.bottlesTotal ?? 0);
    const revenueCents = toCents(totals._sum.total ?? 0) - bottlesCents;
    const costCents = toCents(totals._sum.totalCost ?? 0);
    const result = paginate(data, totalItems, query.page, query.limit);
    return {
      ...result,
      meta: {
        ...result.meta,
        totalRevenue: fromCents(revenueCents),
        totalProfit: fromCents(revenueCents - costCents),
        totalBottles: fromCents(bottlesCents),
      },
    };
  }

  /**
   * Cancela a venda: devolve o estoque, estorna caixa ou fiado e desfaz os vasilhames com
   * movimentos COMPENSATÓRIOS (os originais permanecem no histórico). Exige caixa aberto.
   */
  async cancel(storeId: string, id: string) {
    // Sem caixa aberto, abre um sozinho (decisão do usuário: o caixa não depende de abrir à mão).
    await ensureOpenCash(this.prisma, storeId);
    await this.prisma.$transaction(async (tx) => {
      await lockCashShared(tx, storeId);

      const sale = await tx.sale.findFirst({
        where: { id, storeId },
        include: { items: { where: { deletedAt: null } } },
      });
      if (!sale) throw new NotFoundException('Venda não encontrada.');
      if (sale.status === 'CANCELED')
        throw new ConflictException('Esta venda já está cancelada.');

      const cash = await tx.cashRegister.findFirst({
        where: { storeId, status: 'OPEN' },
      });
      if (!cash) {
        throw new ConflictException(
          'Para cancelar uma venda, o caixa precisa estar aberto para registrar o estorno.',
        );
      }

      // TODO(decisão-produto): venda a prazo já paga em parte NÃO pode ser cancelada (409, estorno manual).
      // A alternativa seria deixar o saldo do cliente ficar negativo (crédito).
      const isCredit = sale.paymentMethod === 'CREDIT_STORE' && sale.customerId;
      if (isCredit) {
        const debt = await tx.customerStoreBalance.findFirst({
          where: { customerId: sale.customerId!, storeId },
        });
        if (!debt || toCents(debt.balance) < toCents(sale.total)) {
          throw new ConflictException(
            'Não é possível cancelar: o cliente já pagou parte desta venda a prazo. Faça o estorno manualmente.',
          );
        }
      }

      // Reivindica o cancelamento de forma atômica: dois cancelamentos simultâneos, só um vence.
      const claimed = await tx.sale.updateMany({
        where: { id, storeId, status: 'COMPLETED' },
        data: { status: 'CANCELED' },
      });
      if (claimed.count === 0)
        throw new ConflictException('Esta venda já está cancelada.');

      // Estoque dos produtos (a oferta pode ter sido removida da loja depois da venda).
      const back = new Map<string, number>();
      for (const item of sale.items)
        back.set(
          item.storeProductId,
          (back.get(item.storeProductId) ?? 0) + item.quantity,
        );
      for (const [storeProductId, quantity] of [...back].sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        await this.audit.withDeleted(() =>
          tx.storeProduct.updateMany({
            where: { id: storeProductId, storeId },
            data: { stock: { increment: quantity } },
          }),
        );
      }

      // Vasilhames: movimento inverso para cada movimento da venda.
      const movements = await tx.bottleMovement.findMany({
        where: {
          saleId: id,
          type: {
            in: ['CUSTOMER_BORROW', 'CUSTOMER_RETURN', 'CUSTOMER_PURCHASE'],
          },
        },
        orderBy: { createdAt: 'asc' },
      });
      for (const m of movements) {
        await addStoreBottleStock(
          tx,
          storeId,
          m.bottleTypeId,
          -m.quantity,
          true,
        );
        // Casco comprado: volta ao estoque da loja (o dinheiro sai junto com o total da venda).
        if (m.type === 'CUSTOMER_PURCHASE') {
          await recordBottleMovement(tx, {
            storeId,
            bottleTypeId: m.bottleTypeId,
            quantity: -m.quantity,
            type: 'CUSTOMER_PURCHASE',
            unitPrice: m.unitPrice,
            customerId: m.customerId,
            saleId: id,
            description: `Estorno do casco (cancelamento da venda #${id.slice(0, 8)})`,
          });
          continue;
        }
        if (m.customerId)
          await addCustomerBottleBalance(
            tx,
            m.customerId,
            storeId,
            m.bottleTypeId,
            m.quantity,
          );
        await recordBottleMovement(tx, {
          storeId,
          bottleTypeId: m.bottleTypeId,
          quantity: -m.quantity,
          type:
            m.type === 'CUSTOMER_BORROW'
              ? 'CUSTOMER_RETURN'
              : 'CUSTOMER_BORROW',
          customerId: m.customerId,
          saleId: id,
          description: `Estorno (cancelamento da venda #${id.slice(0, 8)})`,
        });
      }

      if (isCredit) {
        await addCustomerDebt(tx, sale.customerId!, storeId, -sale.total);
      } else if (sale.total > 0) {
        await tx.cashMovement.create({
          data: {
            cashRegisterId: cash.id,
            type: 'OUT',
            amount: sale.total,
            description: `Cancelamento da venda #${id.slice(0, 8)}`,
          },
        });
      }

      // O orçamento que virou esta venda volta a "Aberto" (pode virar venda de novo).
      if (sale.quoteId)
        await tx.quote.updateMany({
          where: { id: sale.quoteId, status: 'CONVERTED' },
          data: { status: 'OPEN' },
        });
    });
    return this.get(storeId, id);
  }
}

/** Instante em que começa o dia (AAAA-MM-DD) no fuso da aplicação. */
function dayStart(day: string, timeZone: string): Date {
  return startOfDayInTz(new Date(`${day}T12:00:00Z`), timeZone);
}
