import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { World } from '../../test/helpers/factory';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { StoreProductsService } from '../catalog/store-products.service';
import type { StoreTenant } from '../common/decorators/access.decorators';
import { LowStockSettingsService } from './low-stock-settings.service';
import { LowStockService, receivesLowStockEmail } from './low-stock.service';

describe('quem recebe o e-mail de estoque baixo', () => {
  it('dono por padrão, gerente só se ligar, atendente nunca', () => {
    expect(receivesLowStockEmail(Role.OWNER, null)).toBe(true);
    expect(receivesLowStockEmail(Role.OWNER, false)).toBe(false);
    expect(receivesLowStockEmail(Role.MANAGER, null)).toBe(false);
    expect(receivesLowStockEmail(Role.MANAGER, true)).toBe(true);
    expect(receivesLowStockEmail(Role.EMPLOYEE, true)).toBe(false);
  });
});

describe('LowStockService (e-mail de estoque baixo)', () => {
  let ctx: ServiceTestContext;
  let lowStock: LowStockService;
  let settings: LowStockSettingsService;
  let storeProducts: StoreProductsService;
  let w: World;

  beforeAll(async () => {
    ctx = await createServiceTest([
      LowStockSettingsService,
      StoreProductsService,
    ]);
    lowStock = ctx.module.get(LowStockService);
    settings = ctx.module.get(LowStockSettingsService);
    storeProducts = ctx.module.get(StoreProductsService);
  });
  beforeEach(async () => {
    await ctx.reset();
    w = await ctx.factory.world();
  });
  afterAll(() => ctx.close());

  const as = <T>(fn: () => Promise<T>, userId: string | null = w.owner.id) =>
    ctx.asRequest(fn, { userId, endpoint: 'PATCH /api/teste' });
  const system = <T>(fn: () => Promise<T>) =>
    ctx.audit.runAsSystem('job:low-stock', fn);
  const adjust = (storeId: string, id: string, newStock: number) =>
    as(() =>
      storeProducts.stockAdjustment(storeId, id, {
        newStock,
        reason: 'contagem',
      }),
    );
  const lowMails = (to: string) =>
    ctx.mail.sentTo(to).filter((m) => m.subject.startsWith('Estoque baixo'));
  const tenantOf = async (
    userId: string,
    storeId = w.storeA.id,
  ): Promise<StoreTenant> => {
    const access = await ctx.prisma.membershipStore.findFirstOrThrow({
      where: { storeId, membership: { userId } },
      include: { membership: true },
    });
    return {
      storeId,
      companyId: w.company.id,
      membershipId: access.membershipId,
      role: access.role,
      isGeneralManager: access.membership.isGeneralManager,
    } as StoreTenant;
  };

  it('avisa uma vez quando fica baixo e de novo só depois de reposto acima do mínimo', async () => {
    const sp = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Skol lata',
      stock: 50,
    });

    await adjust(w.storeA.id, sp.id, 30); // acima de 20: nada
    expect(lowMails(w.owner.email)).toHaveLength(0);

    await adjust(w.storeA.id, sp.id, 20); // igual ao mínimo: baixo
    const [mail] = lowMails(w.owner.email);
    expect(mail.subject).toBe('Estoque baixo: Skol lata - Loja A');
    expect(mail.text).toContain('Skol lata | Em estoque: 20 | Mínimo: 20');
    expect(mail.text).toContain(`/loja/${w.storeA.id}/estoque`);
    expect(mail.text).not.toMatch(/custo/i);

    await adjust(w.storeA.id, sp.id, 5); // ainda baixo: não repete
    expect(lowMails(w.owner.email)).toHaveLength(1);

    // Reposto: o job libera o aviso, e a próxima baixa avisa de novo.
    await as(() => storeProducts.stockEntry(w.storeA.id, sp.id, 40));
    expect(await system(() => lowStock.sweep())).toEqual({
      released: 1,
      notified: 0,
    });
    await adjust(w.storeA.id, sp.id, 10);
    expect(lowMails(w.owner.email)).toHaveLength(2);
  });

  it('dono recebe por padrão; gerente e gerente geral só se ligarem; atendente e removido nunca', async () => {
    const manager = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
    ]);
    const general = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
      { storeId: w.storeB.id, role: 'MANAGER' },
    ]);
    await system(() =>
      ctx.prisma.membership.update({
        where: { id: general.membership.id },
        data: { isGeneralManager: true },
      }),
    );
    const employee = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'EMPLOYEE' },
    ]);
    await as(
      async () => settings.setEmail(await tenantOf(employee.user.id), true),
      employee.user.id,
    );
    const removed = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'OWNER' },
    ]);
    await system(() =>
      ctx.prisma.membership.update({
        where: { id: removed.membership.id },
        data: { deletedAt: new Date() },
      }),
    );

    const managerTenant = await tenantOf(manager.user.id);
    expect(await settings.get(managerTenant)).toEqual({
      threshold: 20,
      canEditThreshold: false,
      receiveEmail: false,
    });
    await as(() => settings.setEmail(managerTenant, true), manager.user.id);
    const ownerTenant = await tenantOf(w.owner.id);
    expect((await settings.get(ownerTenant)).receiveEmail).toBe(true);

    const sp = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 50,
    });
    await adjust(w.storeA.id, sp.id, 3);
    const to = ctx.mail.sent
      .filter((m) => m.subject.startsWith('Estoque baixo'))
      .map((m) => m.to)
      .sort();
    expect(to).toEqual([w.owner.email, manager.user.email].sort());

    // O dono desliga: a próxima loja baixa não chega para ele.
    await as(() => settings.setEmail(ownerTenant, false));
    expect((await settings.get(ownerTenant)).receiveEmail).toBe(false);
    ctx.mail.reset();
    const other = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 50,
    });
    await adjust(w.storeA.id, other.id, 0);
    expect(ctx.mail.sent.map((m) => m.to)).toEqual([manager.user.email]);
  });

  it('o job manda um e-mail por loja com todos os baixos, respeitando o mínimo do produto', async () => {
    const a1 = await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Whisky',
      stock: 3,
    });
    await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Água',
      stock: 8,
    });
    await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Inativo',
      stock: 1,
      isActive: false,
    });
    const b1 = await ctx.factory.storeProduct(w.storeB.id, w.company.id, {
      name: 'Gelo',
      stock: 40,
    });
    await system(() =>
      ctx.prisma.storeProduct.update({
        where: { id: a1.id },
        data: { minStock: 2 }, // whisky com mínimo próprio: 3 não é baixo
      }),
    );
    await system(() =>
      ctx.prisma.storeProduct.update({
        where: { id: b1.id },
        data: { minStock: 48 },
      }),
    );

    expect(await system(() => lowStock.sweep())).toEqual({
      released: 0,
      notified: 2,
    });
    const mails = lowMails(w.owner.email);
    expect(mails.map((m) => m.subject).sort()).toEqual([
      'Estoque baixo: Gelo - Loja B',
      'Estoque baixo: Água - Loja A',
    ]);
    expect(mails.find((m) => m.subject.includes('Gelo'))!.text).toContain(
      'Mínimo: 48',
    );

    // Rodar de novo não repete.
    expect((await system(() => lowStock.sweep())).notified).toBe(0);

    // Dois produtos baixos de uma vez vão num e-mail só.
    ctx.mail.reset();
    await ctx.factory.storeProduct(w.storeA.id, w.company.id, { stock: 1 });
    await ctx.factory.storeProduct(w.storeA.id, w.company.id, { stock: 2 });
    await system(() => lowStock.sweep());
    expect(lowMails(w.owner.email).map((m) => m.subject)).toEqual([
      'Estoque baixo: 2 produtos - Loja A',
    ]);
  });

  it('só o dono e o gerente geral mudam o mínimo da loja, e subir o mínimo já avisa', async () => {
    const manager = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
    ]);
    await expect(
      as(
        async () => settings.setThreshold(await tenantOf(manager.user.id), 50),
        manager.user.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    await ctx.factory.storeProduct(w.storeA.id, w.company.id, {
      name: 'Cerveja',
      stock: 30,
    });
    const ownerTenant = await tenantOf(w.owner.id);
    expect(await as(() => settings.setThreshold(ownerTenant, 30))).toEqual({
      threshold: 30,
      canEditThreshold: true,
      receiveEmail: true,
    });
    expect(lowMails(w.owner.email).map((m) => m.subject)).toEqual([
      'Estoque baixo: Cerveja - Loja A',
    ]);

    const general = await ctx.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
    ]);
    await system(() =>
      ctx.prisma.membership.update({
        where: { id: general.membership.id },
        data: { isGeneralManager: true },
      }),
    );
    const updated = await as(
      async () => settings.setThreshold(await tenantOf(general.user.id), 10),
      general.user.id,
    );
    expect(updated).toMatchObject({ threshold: 10, canEditThreshold: true });
  });
});
