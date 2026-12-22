import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import {
  addStoreBottleStock,
  recordBottleMovement,
} from '../bottles/bottle-ledger';
import { hasMinRole } from '../common/decorators/access.decorators';
import type { StoreTenant } from '../common/decorators/access.decorators';
import { paginate, pageArgs } from '../common/dto/pagination.dto';
import { PrismaTx } from '../prisma/prisma.extension';
import { PrismaService } from '../prisma/prisma.service';
import { toUnits } from '../sales/packs';
import { CreateStockTransferDto, ListStockMovementsQuery } from './stock.dto';
import { LowStockService } from './low-stock.service';
import { recordStockMovement, weightedCost } from './stock-rules';

const STORE_REF = { select: { id: true, name: true } } as const;

const TRANSFER_SELECT = {
  id: true,
  fromStore: STORE_REF,
  toStore: STORE_REF,
  note: true,
  createdAt: true,
  modifierId: true,
  stockMovements: {
    where: { type: 'TRANSFER_OUT', deletedAt: null },
    select: {
      storeProductId: true,
      quantity: true,
      costPrice: true,
      storeProduct: {
        select: {
          product: { select: { code: true, name: true, packQuantity: true } },
        },
      },
    },
    orderBy: { storeProduct: { product: { name: 'asc' } } },
  },
  bottleMovements: {
    where: { type: 'TRANSFER_OUT', deletedAt: null },
    select: {
      quantity: true,
      description: true,
      bottleType: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.StockTransferSelect;

/** Descrição dos cascos que vão dentro dos produtos cheios e dos mandados vazios. */
export const FULL_BOTTLES = 'Junto com os produtos';
export const EMPTY_BOTTLES = 'Cascos vazios';

/**
 * Transferência de estoque entre lojas da mesma empresa (decidido pelo usuário, 2026-12-18):
 *  - chega na hora: sai da origem e entra no destino na mesma transação; tudo ou nada;
 *  - quem transfere: gerente ou mais na origem (rota) **e** no destino (o dono e o gerente geral já
 *    são em todas as lojas); atendente nunca;
 *  - não sai mais do que a origem tem (409, como na venda);
 *  - custo no destino = média ponderada (`weightedCost`); o preço de venda continua o do destino.
 *    Produto que o destino não vende entra lá com o preço e o custo da origem (ou volta, se tinha
 *    sido excluído, com o preço que tinha);
 *  - o casco vai junto no produto com vasilhame (o estoque de vasilhame pode ficar negativo, como na
 *    venda); cascos vazios mandados sozinhos exigem o estoque da origem;
 *  - não se cancela: errou, transfere de volta.
 */
@Injectable()
export class StockTransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly lowStock: LowStockService,
  ) {}

  /** Lojas da empresa para onde quem está logado pode transferir a partir desta. */
  async destinations(tenant: StoreTenant) {
    const rows = await this.prisma.membershipStore.findMany({
      where: {
        membershipId: tenant.membershipId,
        storeId: { not: tenant.storeId },
        store: { companyId: tenant.companyId, deletedAt: null },
      },
      select: { role: true, store: STORE_REF },
    });
    return rows
      .filter((r) => hasMinRole(r.role, Role.MANAGER))
      .map((r) => r.store)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(tenant: StoreTenant, dto: CreateStockTransferDto) {
    const { storeId, companyId } = tenant;
    const items = dto.items ?? [];
    const bottles = dto.bottles ?? [];
    if (dto.toStoreId === storeId)
      throw new BadRequestException(
        'Escolha uma loja de destino diferente da loja de origem.',
      );
    if (items.length === 0 && bottles.length === 0)
      throw new BadRequestException(
        'Informe pelo menos um produto ou casco para transferir.',
      );
    if (new Set(items.map((i) => i.storeProductId)).size !== items.length)
      throw new BadRequestException(
        'O mesmo produto apareceu mais de uma vez na transferência.',
      );
    if (new Set(bottles.map((b) => b.bottleTypeId)).size !== bottles.length)
      throw new BadRequestException(
        'O mesmo tipo de casco apareceu mais de uma vez na transferência.',
      );

    const destination = await this.prisma.store.findFirst({
      where: { id: dto.toStoreId, companyId },
      select: { id: true },
    });
    if (!destination)
      throw new NotFoundException('Loja de destino não encontrada.');
    const access = await this.prisma.membershipStore.findFirst({
      where: { membershipId: tenant.membershipId, storeId: dto.toStoreId },
      select: { role: true },
    });
    if (!access || !hasMinRole(access.role, Role.MANAGER))
      throw new ForbiddenException(
        'Para transferir, você precisa ser gerente ou dono também na loja de destino.',
      );

    const transferId = await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.create({
        data: {
          companyId,
          fromStoreId: storeId,
          toStoreId: dto.toStoreId,
          note: dto.note || null,
        },
        select: { id: true },
      });
      const fullBottles = await this.moveProducts(
        tx,
        storeId,
        dto.toStoreId,
        transfer.id,
        items,
      );
      await this.moveBottles(
        tx,
        companyId,
        storeId,
        dto.toStoreId,
        transfer.id,
        fullBottles,
        bottles,
      );
      return transfer.id;
    });
    await this.lowStock.afterStockDecrease(
      storeId,
      items.map((i) => i.storeProductId),
    );
    return this.get(storeId, transferId);
  }

  /** Tira da origem e põe no destino. Devolve os cascos que vão dentro dos produtos (por tipo). */
  private async moveProducts(
    tx: PrismaTx,
    fromStoreId: string,
    toStoreId: string,
    transferId: string,
    items: NonNullable<CreateStockTransferDto['items']>,
  ): Promise<Map<string, number>> {
    const fullBottles = new Map<string, number>();
    if (items.length === 0) return fullBottles;

    const products = await tx.storeProduct.findMany({
      where: {
        id: { in: items.map((i) => i.storeProductId) },
        storeId: fromStoreId,
        product: { deletedAt: null },
      },
      select: {
        id: true,
        productId: true,
        price: true,
        packPrice: true,
        costPrice: true,
        stock: true,
        product: {
          select: { name: true, packQuantity: true, bottleTypeId: true },
        },
      },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    if (byId.size !== items.length)
      throw new NotFoundException('Produto não encontrado nesta loja.');

    // Ordem fixa (pelo produto) evita deadlock entre transferências simultâneas.
    const lines = items
      .map((item) => {
        const p = byId.get(item.storeProductId)!;
        const { units } = toUnits(
          p.product.name,
          item.quantity,
          item.packs ?? 0,
          p.product.packQuantity,
        );
        return { p, units };
      })
      .sort((a, b) => a.p.productId.localeCompare(b.p.productId));

    for (const { p, units } of lines) {
      const taken = await tx.storeProduct.updateMany({
        where: { id: p.id, storeId: fromStoreId, stock: { gte: units } },
        data: { stock: { decrement: units } },
      });
      if (taken.count === 0)
        throw new ConflictException(
          `Estoque insuficiente para o produto "${p.product.name}". Disponível: ${p.stock}, solicitado: ${units}.`,
        );
      const origin = await tx.storeProduct.findUniqueOrThrow({
        where: { id: p.id },
        select: { stock: true, costPrice: true },
      });
      await recordStockMovement(tx, {
        storeId: fromStoreId,
        storeProductId: p.id,
        type: 'TRANSFER_OUT',
        quantity: -units,
        stockAfter: origin.stock,
        costPrice: origin.costPrice,
        transferId,
      });

      const arrived = await this.receive(tx, toStoreId, p, units);
      await recordStockMovement(tx, {
        storeId: toStoreId,
        storeProductId: arrived.id,
        type: 'TRANSFER_IN',
        quantity: units,
        stockAfter: arrived.stock,
        // o custo de cada unidade que chegou é o da origem (o da loja vira a média)
        costPrice: origin.costPrice,
        transferId,
      });

      const typeId = p.product.bottleTypeId;
      if (typeId)
        fullBottles.set(typeId, (fullBottles.get(typeId) ?? 0) + units);
    }
    return fullBottles;
  }

  /** Entrada no destino: soma ao estoque com o custo médio, ou põe o produto à venda lá. */
  private async receive(
    tx: PrismaTx,
    toStoreId: string,
    p: {
      productId: string;
      price: number;
      packPrice: number | null;
      costPrice: number;
    },
    units: number,
  ) {
    // Trava a linha do destino (se existir) antes de ler estoque e custo para a média.
    await tx.$queryRaw`SELECT id FROM tb_store_products WHERE "storeId" = ${toStoreId} AND "productId" = ${p.productId} FOR UPDATE`;
    const existing = await this.audit.withDeleted(() =>
      tx.storeProduct.findUnique({
        where: {
          storeId_productId: { storeId: toStoreId, productId: p.productId },
        },
        select: { id: true, stock: true, costPrice: true, deletedAt: true },
      }),
    );
    if (!existing) {
      return tx.storeProduct.create({
        data: {
          storeId: toStoreId,
          productId: p.productId,
          price: p.price,
          packPrice: p.packPrice,
          costPrice: p.costPrice,
          stock: units,
          isActive: true,
        },
        select: { id: true, stock: true },
      });
    }
    const costPrice = weightedCost(
      existing.stock,
      existing.costPrice,
      units,
      p.costPrice,
    );
    if (existing.deletedAt) {
      // Excluído no destino: volta à venda com o preço que tinha lá.
      return this.audit.withDeleted(() =>
        tx.storeProduct.update({
          where: { id: existing.id },
          data: {
            stock: Math.max(existing.stock, 0) + units,
            costPrice,
            isActive: true,
            deletedAt: null,
          },
          select: { id: true, stock: true },
        }),
      );
    }
    return tx.storeProduct.update({
      where: { id: existing.id },
      data: { stock: { increment: units }, costPrice },
      select: { id: true, stock: true },
    });
  }

  private async moveBottles(
    tx: PrismaTx,
    companyId: string,
    fromStoreId: string,
    toStoreId: string,
    transferId: string,
    fullBottles: Map<string, number>,
    empty: NonNullable<CreateStockTransferDto['bottles']>,
  ) {
    if (empty.length > 0) {
      const found = await tx.bottleType.count({
        where: { id: { in: empty.map((b) => b.bottleTypeId) }, companyId },
      });
      if (found !== empty.length)
        throw new NotFoundException('Tipo de vasilhame não encontrado.');
    }
    // Os vazios primeiro: não saem mais do que a loja tem. Depois os cascos dos produtos cheios, que
    // acompanham a mercadoria e podem deixar o estoque negativo (como na venda). Ordem fixa por tipo
    // dentro de cada grupo evita deadlock.
    const byType = (a: { bottleTypeId: string }, b: { bottleTypeId: string }) =>
      a.bottleTypeId.localeCompare(b.bottleTypeId);
    const moves = [
      ...empty
        .map((b) => ({
          bottleTypeId: b.bottleTypeId,
          quantity: b.quantity,
          allowNegative: false,
          description: EMPTY_BOTTLES,
        }))
        .sort(byType),
      ...[...fullBottles]
        .map(([bottleTypeId, quantity]) => ({
          bottleTypeId,
          quantity,
          allowNegative: true,
          description: FULL_BOTTLES,
        }))
        .sort(byType),
    ];

    for (const move of moves) {
      await addStoreBottleStock(
        tx,
        fromStoreId,
        move.bottleTypeId,
        -move.quantity,
        move.allowNegative,
      );
      await addStoreBottleStock(
        tx,
        toStoreId,
        move.bottleTypeId,
        move.quantity,
        true,
      );
      const common = {
        bottleTypeId: move.bottleTypeId,
        transferId,
        description: move.description,
      };
      await recordBottleMovement(tx, {
        ...common,
        storeId: fromStoreId,
        quantity: -move.quantity,
        type: 'TRANSFER_OUT',
      });
      await recordBottleMovement(tx, {
        ...common,
        storeId: toStoreId,
        quantity: move.quantity,
        type: 'TRANSFER_IN',
      });
    }
  }

  /** Uma transferência enviada ou recebida por esta loja. */
  async get(storeId: string, id: string) {
    const transfer = await this.prisma.stockTransfer.findFirst({
      where: { id, OR: [{ fromStoreId: storeId }, { toStoreId: storeId }] },
      select: TRANSFER_SELECT,
    });
    if (!transfer) throw new NotFoundException('Transferência não encontrada.');
    const [view] = await this.withAuthors([transfer]);
    return view;
  }

  /** Transferências enviadas e recebidas pela loja, da mais nova para a mais antiga. */
  async list(storeId: string, query: { page: number; limit: number }) {
    const where: Prisma.StockTransferWhereInput = {
      OR: [{ fromStoreId: storeId }, { toStoreId: storeId }],
    };
    const [rows, total] = await Promise.all([
      this.prisma.stockTransfer.findMany({
        where,
        select: TRANSFER_SELECT,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.stockTransfer.count({ where }),
    ]);
    return paginate(
      await this.withAuthors(rows),
      total,
      query.page,
      query.limit,
    );
  }

  /** Entradas, ajustes (com o motivo) e transferências da loja, da mais nova para a mais antiga. */
  async movements(storeId: string, query: ListStockMovementsQuery) {
    const where: Prisma.StockMovementWhereInput = {
      storeId,
      ...(query.storeProductId ? { storeProductId: query.storeProductId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        select: {
          id: true,
          type: true,
          quantity: true,
          stockAfter: true,
          costPrice: true,
          reason: true,
          createdAt: true,
          modifierId: true,
          storeProductId: true,
          storeProduct: {
            select: { product: { select: { code: true, name: true } } },
          },
          transfer: {
            select: { id: true, fromStore: STORE_REF, toStore: STORE_REF },
          },
        },
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    const authors = await this.authorNames(rows.map((r) => r.modifierId));
    const data = rows.map(({ modifierId, storeProduct, transfer, ...row }) => ({
      ...row,
      product: storeProduct.product,
      // a outra loja da transferência (para onde foi ou de onde veio)
      otherStore: transfer
        ? transfer.fromStore.id === storeId
          ? transfer.toStore
          : transfer.fromStore
        : null,
      transferId: transfer?.id ?? null,
      author: modifierId ? (authors.get(modifierId) ?? null) : null,
    }));
    return paginate(data, total, query.page, query.limit);
  }

  private async withAuthors(
    rows: Prisma.StockTransferGetPayload<{ select: typeof TRANSFER_SELECT }>[],
  ) {
    const authors = await this.authorNames(rows.map((r) => r.modifierId));
    return rows.map(
      ({ modifierId, stockMovements, bottleMovements, ...t }) => ({
        ...t,
        author: modifierId ? (authors.get(modifierId) ?? null) : null,
        items: stockMovements.map((m) => ({
          storeProductId: m.storeProductId,
          code: m.storeProduct.product.code,
          name: m.storeProduct.product.name,
          packQuantity: m.storeProduct.product.packQuantity,
          quantity: -m.quantity,
          costPrice: m.costPrice,
        })),
        bottles: bottleMovements.map((b) => ({
          bottleType: b.bottleType,
          quantity: -b.quantity,
          empty: b.description === EMPTY_BOTTLES,
        })),
      }),
    );
  }

  /** Nome de quem fez (modifierId; o registro nunca é alterado depois de criado). */
  private async authorNames(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map<string, string>();
    const users = await this.audit.withDeleted(() =>
      this.prisma.user.findMany({
        where: { id: { in: unique } },
        select: { id: true, name: true },
      }),
    );
    return new Map(users.map((u) => [u.id, u.name]));
  }
}
