import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { World } from '../../test/helpers/factory';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { StoreProductsService } from '../catalog/store-products.service';
import type { StoreTenant } from '../common/decorators/access.decorators';
import { CreateStockTransferDto } from './stock.dto';
import { weightedCost } from './stock-rules';
import { StockTransfersService } from './stock-transfers.service';

describe('custo médio da transferência', () => {
  it('10 a R$ 5 + 10 a R$ 4 = R$ 4,50; sem estoque no destino vale o da origem', () => {
    expect(weightedCost(10, 5, 10, 4)).toBe(4.5);
    expect(weightedCost(0, 9, 12, 3.25)).toBe(3.25);
    expect(weightedCost(-3, 9, 12, 3.25)).toBe(3.25);
    // até 4 casas, como o custo da unidade
    expect(weightedCost(1, 1, 2, 2)).toBe(1.6667);
  });
});

describe('StockTransfersService (transferência entre lojas)', () => {
  let ctx: ServiceTestContext;
  let service: StockTransfersService;
  let storeProducts: StoreProductsService;
  let w: World;

  beforeAll(async () => {
    ctx = await createServiceTest([
      StockTransfersService,
      StoreProductsService,
    ]);
    service = ctx.module.get(StockTransfersService);
    storeProducts = ctx.module.get(StoreProductsService);
  });
  beforeEach(async () => {
    await ctx.reset();
    w = await ctx.factory.world();
  });
  afterAll(() => ctx.close());

  /** O que o TenantGuard montaria para o usuário na loja (só os campos que o service usa). */
  const tenantOf = async (userId: string, storeId: string) => {
    const access = await ctx.prisma.membershipStore.findFirstOrThrow({
      where: { storeId, membership: { userId } },
    });
    return {
      storeId,
      companyId: w.company.id,
      membershipId: access.membershipId,
      role: access.role,
    } as StoreTenant;
  };
  const transfer = async (
    dto: Omit<CreateStockTransferDto, 'toStoreId'> & { toStoreId?: string },
    userId = w.owner.id,
    storeId = w.storeA.id,
  ) => {
    const tenant = await tenantOf(userId, storeId);
    return ctx.asRequest(
      () => service.create(tenant, { toStoreId: w.storeB.id, ...dto }),
      { userId, endpoint: 'POST /api/stores/:storeId/stock-transfers' },
    );
  };
  const stockOf = (storeId: string, productId: string) =>
    ctx.prisma.storeProduct.findUniqueOrThrow({
      where: { storeId_productId: { storeId, productId } },
    });
  const bottleStockOf = async (storeId: string, bottleTypeId: string) =>
    (
      await ctx.prisma.storeBottleType.findUnique({
        where: { storeId_bottleTypeId: { storeId, bottleTypeId } },
      })
    )?.stock ?? 0;

  it('tira da origem, soma no destino com o custo médio e mantém o preço do destino', async () => {
    const origin = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 30,
      costPrice: 4,
      price: 7,
      packQuantity: 12,
    });
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.storeProduct.create({
        data: {
          storeId: w.storeB.id,
          productId: origin.productId,
          price: 8,
          costPrice: 5,
          stock: 10,
        },
      }),
    );

    // 1 fardo (12) + 8 avulsas = 20 unidades
    const t = await transfer({
      items: [{ storeProductId: origin.id, quantity: 8, packs: 1 }],
      note: 'Reposição do fim de semana',
    });
    expect(t).toMatchObject({
      fromStore: { id: w.storeA.id },
      toStore: { id: w.storeB.id },
      note: 'Reposição do fim de semana',
      items: [{ storeProductId: origin.id, quantity: 20, costPrice: 4 }],
      bottles: [],
    });
    expect(t.author).toBe(
      (await ctx.prisma.user.findUniqueOrThrow({ where: { id: w.owner.id } }))
        .name,
    );

    expect((await stockOf(w.storeA.id, origin.productId)).stock).toBe(10);
    const dest = await stockOf(w.storeB.id, origin.productId);
    // 10 a R$ 5 + 20 a R$ 4 = 30 a R$ 4,3333
    expect(dest).toMatchObject({ stock: 30, costPrice: 4.3333, price: 8 });

    // aparece nas duas lojas, e cada uma vê a movimentação dela
    expect(
      (await service.list(w.storeA.id, { page: 1, limit: 20 })).data,
    ).toHaveLength(1);
    expect(
      (await service.list(w.storeB.id, { page: 1, limit: 20 })).data,
    ).toHaveLength(1);
    const outA = await service.movements(w.storeA.id, { page: 1, limit: 20 });
    expect(outA.data[0]).toMatchObject({
      type: 'TRANSFER_OUT',
      quantity: -20,
      stockAfter: 10,
      otherStore: { id: w.storeB.id },
      transferId: t.id,
    });
    const inB = await service.movements(w.storeB.id, { page: 1, limit: 20 });
    expect(inB.data[0]).toMatchObject({
      type: 'TRANSFER_IN',
      quantity: 20,
      stockAfter: 30,
      costPrice: 4,
      otherStore: { id: w.storeA.id },
    });
  });

  it('produto que o destino não vende entra com o preço e o custo da origem; excluído volta com o preço que tinha', async () => {
    const a = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 10,
      price: 9,
      costPrice: 6,
    });
    await transfer({ items: [{ storeProductId: a.id, quantity: 4 }] });
    expect(await stockOf(w.storeB.id, a.productId)).toMatchObject({
      stock: 4,
      price: 9,
      costPrice: 6,
      isActive: true,
      deletedAt: null,
    });

    const b = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 10,
      costPrice: 2,
    });
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.storeProduct.create({
        data: {
          storeId: w.storeB.id,
          productId: b.productId,
          price: 15,
          costPrice: 3,
          stock: 0,
          isActive: false,
          deletedAt: new Date(),
        },
      }),
    );
    await transfer({ items: [{ storeProductId: b.id, quantity: 5 }] });
    expect(await stockOf(w.storeB.id, b.productId)).toMatchObject({
      stock: 5,
      price: 15,
      costPrice: 2,
      isActive: true,
      deletedAt: null,
    });
  });

  it('não manda mais do que a origem tem, e um item recusado desfaz todos', async () => {
    const ok = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 50,
    });
    const few = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Whisky',
      stock: 2,
    });
    await expect(
      transfer({
        items: [
          { storeProductId: ok.id, quantity: 10 },
          { storeProductId: few.id, quantity: 3 },
        ],
      }),
    ).rejects.toThrow(/Estoque insuficiente para o produto "Whisky"/);
    expect((await stockOf(w.storeA.id, ok.productId)).stock).toBe(50);
    expect(await ctx.prisma.stockTransfer.count()).toBe(0);
    expect(await ctx.prisma.stockMovement.count()).toBe(0);
  });

  it('o casco vai junto no produto com vasilhame (pode ficar negativo); cascos vazios exigem estoque', async () => {
    const litrao = await ctx.factory.bottleType(w.company.id, 'Litrão');
    const beer = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 24,
      bottleTypeId: litrao.id,
    });
    await ctx.factory.bottleStock(w.storeA.id, litrao.id, 5);

    const t = await transfer({
      items: [{ storeProductId: beer.id, quantity: 12 }],
      bottles: [{ bottleTypeId: litrao.id, quantity: 3 }],
    });
    // 12 cheios (estoque de vasilhame pode ficar negativo, como na venda) + 3 vazios
    expect(await bottleStockOf(w.storeA.id, litrao.id)).toBe(5 - 12 - 3);
    expect(await bottleStockOf(w.storeB.id, litrao.id)).toBe(15);
    expect(t.bottles).toEqual(
      expect.arrayContaining([
        {
          bottleType: { id: litrao.id, name: 'Litrão' },
          quantity: 12,
          empty: false,
        },
        {
          bottleType: { id: litrao.id, name: 'Litrão' },
          quantity: 3,
          empty: true,
        },
      ]),
    );
    expect(
      await ctx.prisma.bottleMovement.count({ where: { transferId: t.id } }),
    ).toBe(4);

    // só cascos vazios, sem estoque na origem: recusado
    await expect(
      transfer({ bottles: [{ bottleTypeId: litrao.id, quantity: 1 }] }),
    ).rejects.toThrow(/Estoque de vasilhame insuficiente/);
  });

  it('quem pode: gerente nas duas lojas transfere; só na origem, não; lista só as lojas em que é gerente', async () => {
    const p = await ctx.factory.storeProduct(w.storeA.id, w.company.id);
    const onlyA = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
      { storeId: w.storeB.id, role: 'EMPLOYEE' },
    ]);
    const both = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
      { storeId: w.storeB.id, role: 'MANAGER' },
    ]);

    await expect(
      transfer(
        { items: [{ storeProductId: p.id, quantity: 1 }] },
        onlyA.user.id,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(
      await service.destinations(await tenantOf(onlyA.user.id, w.storeA.id)),
    ).toEqual([]);

    await transfer(
      { items: [{ storeProductId: p.id, quantity: 1 }] },
      both.user.id,
    );
    expect(
      await service.destinations(await tenantOf(both.user.id, w.storeA.id)),
    ).toEqual([{ id: w.storeB.id, name: 'Loja B' }]);
  });

  it('recusa a mesma loja, loja de outra empresa, pedido vazio e produto repetido', async () => {
    const p = await ctx.factory.storeProduct(w.storeA.id, w.company.id);
    const other = await ctx.factory.world();
    await expect(
      transfer({
        toStoreId: w.storeA.id,
        items: [{ storeProductId: p.id, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      transfer({
        toStoreId: other.storeA.id,
        items: [{ storeProductId: p.id, quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(transfer({})).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      transfer({
        items: [
          { storeProductId: p.id, quantity: 1 },
          { storeProductId: p.id, quantity: 2 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    // produto de outra loja
    const fromB = await ctx.factory.storeProduct(w.storeB.id, w.company.id);
    await expect(
      transfer({ items: [{ storeProductId: fromB.id, quantity: 1 }] }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      transfer({ items: [{ storeProductId: p.id, quantity: 0, packs: 0 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('entrada, ajuste (com o motivo) e estoque inicial ficam nas movimentações', async () => {
    const as = <T>(fn: () => Promise<T>) =>
      ctx.asRequest(fn, { userId: w.owner.id, endpoint: 'POST /api/teste' });
    const p = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 10,
      costPrice: 3,
    });
    await as(() => storeProducts.stockEntry(w.storeA.id, p.id, 5));
    await as(() =>
      storeProducts.stockAdjustment(w.storeA.id, p.id, {
        newStock: 12,
        reason: 'Quebra de 3 garrafas',
      }),
    );
    const list = await service.movements(w.storeA.id, {
      page: 1,
      limit: 20,
      storeProductId: p.id,
    });
    expect(
      list.data.map((m) => [m.type, m.quantity, m.stockAfter, m.reason]),
    ).toEqual([
      ['ADJUSTMENT', -3, 12, 'Quebra de 3 garrafas'],
      ['ENTRY', 5, 15, null],
    ]);
    expect(list.data[0].author).toBeTruthy();

    // pôr um produto do catálogo na loja B já com estoque
    const added = await as(() =>
      storeProducts.add(w.storeB.id, w.company.id, {
        productId: p.productId,
        price: 10,
        stock: 7,
      }),
    );
    const inB = await service.movements(w.storeB.id, {
      page: 1,
      limit: 20,
      storeProductId: added.id,
    });
    expect(inB.data[0]).toMatchObject({
      type: 'ENTRY',
      quantity: 7,
      reason: 'Estoque inicial',
    });
  });
});
