import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { World } from '../../test/helpers/factory';
import { addDays, formatDayInTz } from '../common/utils/time';
import { SaveQuoteDto } from './dto/quotes.dto';
import { QuotesService } from './quotes.service';
import { quoteDisplayStatus, quoteValidUntil } from './quote-rules';
import { SalesService } from './sales.service';

const TZ = process.env.APP_TIMEZONE ?? 'America/Sao_Paulo';

describe('quote-rules', () => {
  it('a validade vai até o fim do dia escolhido', () => {
    const end = quoteValidUntil('2026-12-31', 'America/Sao_Paulo');
    // 23:59:59.999 em São Paulo (UTC-3) = 02:59:59.999 do dia seguinte em UTC.
    expect(end.toISOString()).toBe('2027-01-01T02:59:59.999Z');
  });

  it('aberto e vencido aparece como Vencido; os outros, como estão', () => {
    const past = new Date('2026-01-01T00:00:00Z');
    const now = new Date('2026-02-01T00:00:00Z');
    expect(quoteDisplayStatus('OPEN', past, now)).toBe('EXPIRED');
    expect(quoteDisplayStatus('OPEN', now, past)).toBe('OPEN');
    expect(quoteDisplayStatus('REJECTED', past, now)).toBe('REJECTED');
    expect(quoteDisplayStatus('CONVERTED', past, now)).toBe('CONVERTED');
  });
});

describe('QuotesService', () => {
  let ctx: ServiceTestContext;
  let quotes: QuotesService;
  let sales: SalesService;
  let w: World;
  let beer: { id: string }; // R$ 10, fardo de 12 por R$ 100
  let water: { id: string }; // R$ 3

  beforeAll(async () => {
    ctx = await createServiceTest([QuotesService, SalesService]);
    quotes = ctx.module.get(QuotesService);
    sales = ctx.module.get(SalesService);
  });
  beforeEach(async () => {
    await ctx.reset();
    w = await ctx.factory.world();
    beer = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Cerveja',
      price: 10,
      packQuantity: 12,
      packPrice: 100,
      stock: 100,
    });
    water = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Água',
      price: 3,
      stock: 50,
    });
    await ctx.factory.openCash(w.storeA.id, 0);
  });
  afterAll(() => ctx.close());

  const as = <T>(fn: () => Promise<T>) =>
    ctx.asRequest(fn, {
      userId: w.owner.id,
      endpoint: 'POST /api/stores/:storeId/quotes',
    });
  const create = (dto: Partial<SaveQuoteDto> = {}, storeId = w.storeA.id) =>
    as(() =>
      quotes.create(storeId, w.company.id, w.owner.id, {
        items: [
          { storeProductId: beer.id, quantity: 2, packs: 1 },
          { storeProductId: water.id, quantity: 5 },
        ],
        ...dto,
      }),
    );
  const setPrice = (id: string, price: number) =>
    ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.storeProduct.update({ where: { id }, data: { price } }),
    );
  const expire = (id: string) =>
    ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.quote.update({
        where: { id },
        data: { validUntil: new Date(Date.now() - 60_000) },
      }),
    );
  const sell = (
    quoteId: string,
    items: { storeProductId: string; quantity: number; packs?: number }[] = [
      { storeProductId: beer.id, quantity: 2, packs: 1 },
    ],
  ) =>
    as(() =>
      sales.create(
        w.storeA.id,
        w.company.id,
        w.owner.id,
        { paymentMethod: 'MONEY', items, quoteId },
        'OWNER',
      ),
    );
  const day = (days: number) => formatDayInTz(addDays(new Date(), days), TZ);

  describe('criar', () => {
    it('lê os preços do banco, soma o total com desconto e numera por loja', async () => {
      const q = await create({ discount: 4, note: 'Festa de sábado' });
      // 2 × 10 + 1 fardo × 100 + 5 × 3 = 135, menos 4 de desconto.
      expect(q).toMatchObject({
        number: 1,
        status: 'OPEN',
        displayStatus: 'OPEN',
        subtotal: 135,
        discount: 4,
        total: 131,
        note: 'Festa de sábado',
        user: { id: w.owner.id },
      });
      const beerItem = q.items.find((i) => i.storeProductId === beer.id)!;
      expect(beerItem).toMatchObject({
        quantity: 14,
        packs: 1,
        packSize: 12,
        price: 10,
        packPrice: 100,
        total: 120,
      });
      // O preço da embalagem fica gravado mesmo sem fardo no orçamento.
      const waterItem = q.items.find((i) => i.storeProductId === water.id)!;
      expect(waterItem).toMatchObject({ quantity: 5, packs: 0, total: 15 });

      expect((await create()).number).toBe(2);
      // Outra loja começa do 1.
      const other = await ctx.factory.storeProduct(w.storeB.id, w.company.id);
      const inB = await create(
        { items: [{ storeProductId: other.id, quantity: 1 }] },
        w.storeB.id,
      );
      expect(inB.number).toBe(1);
    });

    it('vale por 7 dias quando a validade não é informada', async () => {
      const q = await create();
      expect(q.validUntil.getTime()).toBe(
        quoteValidUntil(day(7), TZ).getTime(),
      );
    });

    it('junta o mesmo produto repetido numa linha só', async () => {
      const q = await create({
        items: [
          { storeProductId: water.id, quantity: 2 },
          { storeProductId: water.id, quantity: 3 },
        ],
      });
      expect(q.items).toHaveLength(1);
      expect(q.items[0].quantity).toBe(5);
    });

    it('aceita cliente cadastrado ou só nome e telefone', async () => {
      const customer = await ctx.factory.customer(w.company.id, 'Maria');
      const withCustomer = await create({ customerId: customer.id });
      expect(withCustomer.customer).toMatchObject({ name: 'Maria' });

      const walkIn = await create({
        contactName: 'João',
        contactPhone: '(81) 99999-0000',
      });
      expect(walkIn).toMatchObject({
        customerId: null,
        contactName: 'João',
        contactPhone: '81999990000',
      });
    });

    it('recusa desconto maior que os produtos, validade no passado, cliente ou produto de fora', async () => {
      await expect(create({ discount: 500 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(create({ validUntil: day(-1) })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      const otherWorld = await ctx.factory.world();
      const stranger = await ctx.factory.customer(otherWorld.company.id);
      await expect(create({ customerId: stranger.id })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      const inB = await ctx.factory.storeProduct(w.storeB.id, w.company.id);
      await expect(
        create({ items: [{ storeProductId: inB.id, quantity: 1 }] }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('vale hoje como validade', async () => {
      const q = await create({ validUntil: day(0) });
      expect(q.displayStatus).toBe('OPEN');
    });
  });

  describe('alterar, recusar e reabrir', () => {
    it('alterar troca os produtos e usa os preços de hoje', async () => {
      const q = await create();
      await setPrice(water.id, 4);
      const updated = await as(() =>
        quotes.update(w.storeA.id, w.company.id, q.id, {
          items: [{ storeProductId: water.id, quantity: 10 }],
        }),
      );
      expect(updated.items).toHaveLength(1);
      expect(updated).toMatchObject({ number: 1, total: 40 });
      // Os itens antigos ficam excluídos (soft delete), não apagados.
      expect(
        await ctx.audit.withDeleted(() =>
          ctx.prisma.quoteItem.count({ where: { quoteId: q.id } }),
        ),
      ).toBe(3);
    });

    it('recusado precisa ser reaberto antes de alterar ou vender', async () => {
      const q = await create();
      const rejected = await as(() =>
        quotes.reject(w.storeA.id, q.id, 'Achou mais barato'),
      );
      expect(rejected).toMatchObject({
        status: 'REJECTED',
        rejectReason: 'Achou mais barato',
      });
      expect(rejected.rejectedAt).not.toBeNull();
      await expect(
        as(() =>
          quotes.update(w.storeA.id, w.company.id, q.id, {
            items: [{ storeProductId: water.id, quantity: 1 }],
          }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(sell(q.id)).rejects.toBeInstanceOf(ConflictException);

      const reopened = await as(() => quotes.reopen(w.storeA.id, q.id, day(3)));
      expect(reopened).toMatchObject({
        status: 'OPEN',
        rejectReason: null,
        rejectedAt: null,
      });
      expect(reopened.validUntil.getTime()).toBe(
        quoteValidUntil(day(3), TZ).getTime(),
      );
    });

    it('só reabre o recusado ou o vencido', async () => {
      const q = await create();
      await expect(
        as(() => quotes.reopen(w.storeA.id, q.id)),
      ).rejects.toBeInstanceOf(ConflictException);
      await expire(q.id);
      expect((await quotes.get(w.storeA.id, q.id)).displayStatus).toBe(
        'EXPIRED',
      );
      const reopened = await as(() => quotes.reopen(w.storeA.id, q.id));
      expect(reopened.displayStatus).toBe('OPEN');
    });

    it('não acha orçamento de outra loja', async () => {
      const q = await create();
      await expect(quotes.get(w.storeB.id, q.id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        as(() => quotes.reject(w.storeB.id, q.id)),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('lista', () => {
    it('filtra por situação (Vencido = aberto fora da validade), número e cliente', async () => {
      const customer = await ctx.factory.customer(w.company.id);
      const open = await create({ customerId: customer.id });
      const expired = await create();
      await expire(expired.id);
      const rejected = await create();
      await as(() => quotes.reject(w.storeA.id, rejected.id));

      const ids = async (query: Parameters<QuotesService['list']>[1]) =>
        (await quotes.list(w.storeA.id, query)).data.map((q) => q.id);
      const page = { page: 1, limit: 20 };

      expect(await ids(page)).toEqual([rejected.id, expired.id, open.id]);
      expect(await ids({ ...page, status: 'OPEN' })).toEqual([open.id]);
      expect(await ids({ ...page, status: 'EXPIRED' })).toEqual([expired.id]);
      expect(await ids({ ...page, status: 'REJECTED' })).toEqual([rejected.id]);
      expect(await ids({ ...page, number: 2 })).toEqual([expired.id]);
      expect(await ids({ ...page, customerId: customer.id })).toEqual([
        open.id,
      ]);
      expect(
        await ids({ ...page, startDate: day(0), endDate: day(0) }),
      ).toHaveLength(3);
      expect(await ids({ ...page, startDate: day(1) })).toEqual([]);
    });
  });

  describe('virar venda', () => {
    it('dentro da validade, vende com o preço do orçamento e marca "Virou venda"', async () => {
      const q = await create();
      await setPrice(beer.id, 12);
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.storeProduct.update({
          where: { id: beer.id },
          data: { packPrice: 130 },
        }),
      );
      const sale = await sell(q.id, [
        { storeProductId: beer.id, quantity: 2, packs: 1 },
        // Produto que não estava no orçamento: preço de hoje.
        { storeProductId: water.id, quantity: 1 },
      ]);
      const beerItem = sale.items.find((i) => i.storeProductId === beer.id)!;
      expect(beerItem).toMatchObject({ price: 10, packPrice: 100 });
      expect(sale.total).toBe(123);
      expect(sale.quote).toMatchObject({ id: q.id, number: 1 });

      const after = await quotes.get(w.storeA.id, q.id);
      expect(after.status).toBe('CONVERTED');
      expect(after.sales.map((s) => s.id)).toEqual([sale.id]);

      // Não vira venda duas vezes nem muda depois.
      await expect(sell(q.id)).rejects.toBeInstanceOf(ConflictException);
      await expect(
        as(() =>
          quotes.update(w.storeA.id, w.company.id, q.id, {
            items: [{ storeProductId: water.id, quantity: 1 }],
          }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(
        as(() => quotes.reject(w.storeA.id, q.id)),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('vencido vende com o preço de hoje', async () => {
      const q = await create();
      await expire(q.id);
      await setPrice(water.id, 5);
      const sale = await sell(q.id, [
        { storeProductId: water.id, quantity: 2 },
      ]);
      expect(sale.items[0].price).toBe(5);
      expect((await quotes.get(w.storeA.id, q.id)).status).toBe('CONVERTED');
    });

    it('cancelar a venda devolve o orçamento a Aberto, e ele pode virar venda de novo', async () => {
      const q = await create();
      const sale = await sell(q.id);
      await as(() => sales.cancel(w.storeA.id, sale.id));
      expect((await quotes.get(w.storeA.id, q.id)).status).toBe('OPEN');
      const again = await sell(q.id);
      expect(again.quote?.number).toBe(1);
      expect((await quotes.get(w.storeA.id, q.id)).sales).toHaveLength(2);
    });

    it('orçamento de outra loja não serve', async () => {
      const other = await ctx.factory.storeProduct(w.storeB.id, w.company.id);
      const q = await create(
        { items: [{ storeProductId: other.id, quantity: 1 }] },
        w.storeB.id,
      );
      await expect(sell(q.id)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
