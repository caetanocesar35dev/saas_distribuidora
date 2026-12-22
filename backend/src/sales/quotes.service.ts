import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { paginate, pageArgs } from '../common/dto/pagination.dto';
import { fromCents, roundMoney, toCents } from '../common/utils/money';
import { onlyPhoneDigits } from '../common/utils/phone';
import { addDays, startOfDayInTz } from '../common/utils/time';
import { Env } from '../config/env';
import { PrismaTx } from '../prisma/prisma.extension';
import { PrismaService } from '../prisma/prisma.service';
import { ListQuotesQuery, SaveQuoteDto } from './dto/quotes.dto';
import { itemTotalCents, toUnits } from './packs';
import {
  defaultQuoteDay,
  isQuoteExpired,
  quoteDisplayStatus,
  quoteValidUntil,
} from './quote-rules';

const QUOTE_SELECT = {
  id: true,
  storeId: true,
  number: true,
  customerId: true,
  customer: { select: { id: true, name: true, phone: true } },
  contactName: true,
  contactPhone: true,
  user: { select: { id: true, name: true } },
  validUntil: true,
  discount: true,
  total: true,
  note: true,
  status: true,
  rejectedAt: true,
  rejectReason: true,
  createdAt: true,
  updatedAt: true,
  items: {
    where: { deletedAt: null },
    orderBy: { storeProduct: { product: { name: 'asc' } } },
    select: {
      id: true,
      storeProductId: true,
      quantity: true,
      packs: true,
      packSize: true,
      price: true,
      packPrice: true,
      // O produto como na loja hoje (preço atual, estoque, vasilhame), para a tela mostrar a
      // diferença do vencido e montar o carrinho ao virar venda ou editar. Nunca o custo.
      storeProduct: {
        select: {
          id: true,
          storeId: true,
          productId: true,
          price: true,
          packPrice: true,
          stock: true,
          isActive: true,
          minStock: true,
          deletedAt: true,
          product: {
            select: {
              code: true,
              name: true,
              packQuantity: true,
              packName: true,
              bottleTypeId: true,
              bottleType: { select: { id: true, name: true } },
              categoryId: true,
              category: { select: { id: true, name: true } },
              deletedAt: true,
            },
          },
        },
      },
    },
  },
  // Vendas que saíram dele (a cancelada devolve o orçamento a Aberto).
  sales: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, total: true, createdAt: true },
  },
} satisfies Prisma.QuoteSelect;

type QuoteRow = Prisma.QuoteGetPayload<{ select: typeof QUOTE_SELECT }>;

/**
 * Orçamentos (decisão do usuário, 2026-12-22): produtos, quantidades e preços prometidos, com
 * validade. Não reserva estoque. Vira venda pelo PDV (`CreateSaleDto.quoteId`): dentro da validade,
 * os produtos dele saem com o preço do orçamento (`SalesService.createInTx`).
 */
@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get tz() {
    return this.config.get('APP_TIMEZONE', { infer: true });
  }

  async create(
    storeId: string,
    companyId: string,
    userId: string,
    dto: SaveQuoteDto,
  ) {
    const id = await this.prisma.$transaction(async (tx) => {
      const built = await this.build(tx, storeId, companyId, dto);
      // Trava a loja para o número sair em sequência mesmo com dois orçamentos ao mesmo tempo.
      await tx.$queryRaw`SELECT id FROM tb_stores WHERE id = ${storeId} FOR UPDATE`;
      const last = await tx.quote.aggregate({
        where: { storeId },
        _max: { number: true },
      });
      const quote = await tx.quote.create({
        data: {
          storeId,
          number: (last._max.number ?? 0) + 1,
          userId,
          ...built.data,
        },
        select: { id: true },
      });
      await tx.quoteItem.createMany({
        data: built.items.map((item) => ({ ...item, quoteId: quote.id })),
      });
      return quote.id;
    });
    return this.get(storeId, id);
  }

  /** Troca tudo (produtos, cliente, validade...). Os preços passam a ser os de hoje. */
  async update(
    storeId: string,
    companyId: string,
    id: string,
    dto: SaveQuoteDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const quote = await this.lock(tx, storeId, id);
      if (quote.status === 'CONVERTED')
        throw new ConflictException(
          'Este orçamento já virou venda e não pode ser alterado.',
        );
      if (quote.status === 'REJECTED')
        throw new ConflictException(
          'Este orçamento foi recusado. Reabra antes de alterar.',
        );
      const built = await this.build(tx, storeId, companyId, dto);
      await tx.quoteItem.updateMany({
        where: { quoteId: id },
        data: { deletedAt: new Date() },
      });
      await tx.quoteItem.createMany({
        data: built.items.map((item) => ({ ...item, quoteId: id })),
      });
      await tx.quote.update({ where: { id }, data: built.data });
    });
    return this.get(storeId, id);
  }

  /** O cliente não quis. Vale também para o vencido. */
  async reject(storeId: string, id: string, reason?: string) {
    await this.prisma.$transaction(async (tx) => {
      const quote = await this.lock(tx, storeId, id);
      if (quote.status === 'CONVERTED')
        throw new ConflictException('Este orçamento já virou venda.');
      if (quote.status === 'REJECTED')
        throw new ConflictException('Este orçamento já está recusado.');
      await tx.quote.update({
        where: { id },
        data: {
          status: 'REJECTED',
          rejectedAt: new Date(),
          rejectReason: reason || null,
        },
      });
    });
    return this.get(storeId, id);
  }

  /** Recusado ou vencido volta a Aberto, com validade nova (sem ela, hoje + 7 dias). */
  async reopen(storeId: string, id: string, validUntil?: string) {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const quote = await this.lock(tx, storeId, id);
      if (quote.status === 'CONVERTED')
        throw new ConflictException('Este orçamento já virou venda.');
      if (quote.status === 'OPEN' && !isQuoteExpired(quote.validUntil, now))
        throw new ConflictException('Este orçamento já está aberto.');
      await tx.quote.update({
        where: { id },
        data: {
          status: 'OPEN',
          validUntil: this.validity(validUntil, now),
          rejectedAt: null,
          rejectReason: null,
        },
      });
    });
    return this.get(storeId, id);
  }

  async get(storeId: string, id: string) {
    const quote = await this.prisma.quote.findFirst({
      where: { id, storeId },
      select: QUOTE_SELECT,
    });
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');
    return this.view(quote, new Date());
  }

  async list(storeId: string, query: ListQuotesQuery) {
    const now = new Date();
    const dayStart = (day: string) =>
      startOfDayInTz(new Date(`${day}T12:00:00Z`), this.tz);
    const statusWhere: Prisma.QuoteWhereInput =
      query.status === 'OPEN'
        ? { status: 'OPEN', validUntil: { gte: now } }
        : query.status === 'EXPIRED'
          ? { status: 'OPEN', validUntil: { lt: now } }
          : query.status
            ? { status: query.status }
            : {};
    const where: Prisma.QuoteWhereInput = {
      storeId,
      ...statusWhere,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.number ? { number: query.number } : {}),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate ? { gte: dayStart(query.startDate) } : {}),
              ...(query.endDate
                ? { lt: addDays(dayStart(query.endDate), 1) }
                : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.quote.findMany({
        where,
        select: QUOTE_SELECT,
        orderBy: { number: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.quote.count({ where }),
    ]);
    return paginate(
      rows.map((q) => this.view(q, now)),
      total,
      query.page,
      query.limit,
    );
  }

  // ---- internos ---------------------------------------------------------------------------

  private async lock(tx: PrismaTx, storeId: string, id: string) {
    await tx.$queryRaw`SELECT id FROM tb_quotes WHERE id = ${id} AND "storeId" = ${storeId} FOR UPDATE`;
    const quote = await tx.quote.findFirst({
      where: { id, storeId },
      select: { status: true, validUntil: true },
    });
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');
    return quote;
  }

  private validity(day: string | undefined, now: Date): Date {
    const validUntil = quoteValidUntil(
      day ?? defaultQuoteDay(now, this.tz),
      this.tz,
    );
    if (isQuoteExpired(validUntil, now))
      throw new BadRequestException('A validade não pode ser antes de hoje.');
    return validUntil;
  }

  /** Confere cliente e produtos e calcula os preços (do banco) e o total. */
  private async build(
    tx: PrismaTx,
    storeId: string,
    companyId: string,
    dto: SaveQuoteDto,
  ) {
    const now = new Date();
    if (dto.customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: dto.customerId, companyId },
        select: { id: true },
      });
      if (!customer)
        throw new NotFoundException('Cliente não encontrado nesta empresa.');
    }

    // Produto repetido vira uma linha só (somando unidades avulsas e fardos).
    const merged = new Map<string, { quantity: number; packs: number }>();
    for (const item of dto.items) {
      const line = merged.get(item.storeProductId) ?? { quantity: 0, packs: 0 };
      line.quantity += item.quantity;
      line.packs += item.packs ?? 0;
      merged.set(item.storeProductId, line);
    }
    const products = await tx.storeProduct.findMany({
      where: {
        id: { in: [...merged.keys()] },
        storeId,
        isActive: true,
        product: { deletedAt: null },
      },
      select: {
        id: true,
        price: true,
        packPrice: true,
        product: { select: { name: true, packQuantity: true } },
      },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    if (byId.size !== merged.size)
      throw new NotFoundException(
        'Produto não encontrado, pausado ou de outra loja.',
      );

    let subtotalCents = 0;
    const items = [...merged].map(([storeProductId, line]) => {
      const p = byId.get(storeProductId)!;
      const { units, packs, packSize } = toUnits(
        p.product.name,
        line.quantity,
        line.packs,
        p.product.packQuantity,
      );
      const row = {
        storeProductId,
        quantity: units,
        packs,
        packSize,
        price: roundMoney(p.price),
        // A embalagem sempre, para valer se a venda levar fardos.
        packPrice: p.packPrice === null ? null : roundMoney(p.packPrice),
      };
      subtotalCents += itemTotalCents(row);
      return row;
    });
    const discountCents = toCents(dto.discount ?? 0);
    if (discountCents > subtotalCents)
      throw new BadRequestException(
        'O desconto não pode ser maior que o valor dos produtos.',
      );

    const phone = onlyPhoneDigits(dto.contactPhone);
    return {
      items,
      data: {
        customerId: dto.customerId ?? null,
        contactName: dto.contactName || null,
        contactPhone: typeof phone === 'string' && phone ? phone : null,
        validUntil: this.validity(dto.validUntil, now),
        discount: fromCents(discountCents),
        total: fromCents(subtotalCents - discountCents),
        note: dto.note || null,
      },
    };
  }

  private view(quote: QuoteRow, now: Date) {
    const items = quote.items.map((item) => ({
      ...item,
      total: fromCents(itemTotalCents(item)),
    }));
    return {
      ...quote,
      items,
      subtotal: fromCents(toCents(quote.total) + toCents(quote.discount)),
      displayStatus: quoteDisplayStatus(quote.status, quote.validUntil, now),
      expired: isQuoteExpired(quote.validUntil, now),
    };
  }
}
