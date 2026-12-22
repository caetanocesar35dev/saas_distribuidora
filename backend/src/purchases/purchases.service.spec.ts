import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { World } from '../../test/helpers/factory';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { TERMS_VERSION } from '../auth/terms';
import { formatCents, purchaseAmount } from './purchase-rules';
import { PurchasesService } from './purchases.service';

describe('PurchasesService (comprar o plano, sem mensalidade)', () => {
  let ctx: ServiceTestContext;
  let service: PurchasesService;
  let w: World;
  let essencial: { id: string };
  let basico: { id: string };
  let avancado: { id: string };

  beforeAll(async () => {
    ctx = await createServiceTest([PurchasesService]);
    service = ctx.module.get(PurchasesService);
  });
  beforeEach(async () => {
    await ctx.reset();
    w = await ctx.factory.world(); // 2 lojas
    essencial = await ctx.factory.plan({
      name: 'Essencial',
      maxStores: 1,
      purchasePriceInCents: 356_400,
    });
    basico = await ctx.factory.plan({
      name: 'Básico',
      maxStores: 2,
      purchasePriceInCents: 644_400,
    });
    avancado = await ctx.factory.plan({
      name: 'Avançado',
      maxStores: 3,
      purchasePriceInCents: 896_400,
    });
  });
  afterAll(() => ctx.close());

  const as = <T>(fn: () => Promise<T>) =>
    ctx.asRequest(fn, {
      userId: w.owner.id,
      endpoint: 'POST /api/organizations/:organizationId/purchase',
    });
  const request = (planId: string) =>
    as(() => service.request(w.organization.id, w.owner.id, planId));
  const confirm = (id: string) => as(() => service.confirm(id));
  const org = () =>
    ctx.prisma.organization.findUniqueOrThrow({
      where: { id: w.organization.id },
    });

  it('primeiro pedido: preço único do plano, esperando pagamento', async () => {
    const p = await request(basico.id);
    expect(p).toMatchObject({
      status: 'PENDING',
      amountInCents: 644_400,
      plan: { id: basico.id },
      fromPlan: null,
      requestedBy: { id: w.owner.id },
      termsVersion: TERMS_VERSION,
    });
    // o aceite dos termos fica gravado no pedido (e no histórico, pelo trigger)
    expect(p.termsAcceptedAt).toBeInstanceOf(Date);
    const history = await ctx.prisma.planPurchaseHistory.findMany({
      where: { id: p.id },
    });
    expect(history).toEqual([
      expect.objectContaining({ termsVersion: TERMS_VERSION }),
    ]);
    const view = await service.forOrganization(w.organization.id);
    expect(view).toMatchObject({
      purchasedPlan: null,
      exemptWithoutPurchase: false,
      pending: { id: p.id },
      paid: [],
    });
    // pedir não muda nada na assinatura
    expect((await org()).subscriptionStatus).not.toBe('EXEMPT');
  });

  it('um pedido novo cancela o que estava esperando', async () => {
    const first = await request(basico.id);
    const second = await request(avancado.id);
    const old = await ctx.prisma.planPurchase.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(old.status).toBe('CANCELED');
    expect(old.canceledAt).toBeInstanceOf(Date);
    expect((await service.forOrganization(w.organization.id)).pending?.id).toBe(
      second.id,
    );
  });

  it('recusa plano que não está à venda e plano em que a empresa não cabe', async () => {
    const semPreco = await ctx.factory.plan({ name: 'Sem preço' });
    await expect(request(semPreco.id)).rejects.toThrow(/não está à venda/);
    await expect(request(essencial.id)).rejects.toThrow(
      /permite 1 loja\(s\) e você tem 2/,
    );
    await expect(
      request('00000000-0000-4000-8000-000000000000'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('confirmar o pagamento deixa a conta isenta para sempre com o plano comprado', async () => {
    const p = await request(basico.id);
    const paid = await confirm(p.id);
    expect(paid).toMatchObject({ status: 'PAID' });
    expect(paid.paidAt).toBeInstanceOf(Date);

    const o = await org();
    expect(o).toMatchObject({
      planId: basico.id,
      subscriptionStatus: 'EXEMPT',
      exemptUntil: null,
      pastDueSince: null,
    });
    expect(o.exemptReason).toMatch(/Comprou o plano Básico \(R\$ 6\.444,00/);
    expect(
      (await service.forOrganization(w.organization.id)).purchasedPlan,
    ).toMatchObject({ id: basico.id });

    await expect(confirm(p.id)).rejects.toBeInstanceOf(ConflictException);
  });

  it('quem comprou paga só a diferença para subir (preços de hoje); não desce', async () => {
    await confirm((await request(basico.id)).id);

    // o preço do Básico subiu depois da compra: a diferença usa os dois preços de hoje
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.plan.update({
        where: { id: basico.id },
        data: { purchasePriceInCents: 700_000 },
      }),
    );
    const up = await request(avancado.id);
    expect(up).toMatchObject({
      amountInCents: 896_400 - 700_000,
      fromPlan: { id: basico.id },
    });

    await expect(request(basico.id)).rejects.toThrow(
      /já comprou o plano Básico/,
    );
    await ctx.factory.store(w.company.id, 'Loja C'); // 3 lojas: o Essencial não cabe, mas a regra de não descer vem antes
    await expect(request(essencial.id)).rejects.toThrow(/não existe descer/);

    await confirm(up.id);
    expect((await org()).planId).toBe(avancado.id);
    expect(
      (await service.forOrganization(w.organization.id)).paid,
    ).toHaveLength(2);
  });

  it('confirmar manda o e-mail da compra com o valor e os 7 dias para desistir; a subida cita os dois planos', async () => {
    ctx.mail.reset();
    await confirm((await request(basico.id)).id);
    let [email] = ctx.mail.sentTo(w.owner.email);
    expect(email.subject).toBe(
      'Compra confirmada - Minha Distribuidora Online',
    );
    expect(email.text).toContain('a compra do plano Básico');
    expect(email.text).toContain('Valor pago: R$ 6.444,00, pagamento único.');
    expect(email.text).toContain('desistir em até 7 dias');

    ctx.mail.reset();
    await confirm((await request(avancado.id)).id);
    [email] = ctx.mail.sentTo(w.owner.email);
    expect(email.text).toContain(
      'a subida do plano Básico para o plano Avançado',
    );
    expect(email.text).toContain(
      `Valor pago: ${formatCents(896_400 - 644_400)}`,
    );
  });

  it('isenta sem compra (parceira) não compra sozinha', async () => {
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.organization.update({
        where: { id: w.organization.id },
        data: { subscriptionStatus: 'EXEMPT', exemptUntil: null },
      }),
    );
    expect(
      (await service.forOrganization(w.organization.id)).exemptWithoutPurchase,
    ).toBe(true);
    await expect(request(basico.id)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('o dono cancela o próprio pedido; pedido de outra organização é 404', async () => {
    const p = await request(basico.id);
    const other = await ctx.factory.world();
    await expect(
      as(() => service.cancelMine(other.organization.id, p.id)),
    ).rejects.toBeInstanceOf(NotFoundException);

    const canceled = await as(() =>
      service.cancelMine(w.organization.id, p.id),
    );
    expect(canceled.status).toBe('CANCELED');
    await expect(
      as(() => service.cancelMine(w.organization.id, p.id)),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(confirm(p.id)).rejects.toBeInstanceOf(ConflictException);
  });

  describe('a compra confirma a indicação (uma comissão só)', () => {
    const referredByRep = async () => {
      const rep = await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.salesRepresentative.create({
          data: {
            name: 'Rep',
            phone: '81988887777',
            pixKey: 'rep@pix.com',
            code: 'REP-COMPRA',
          },
        }),
      );
      return ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.referral.create({
          data: {
            code: rep.code,
            referredOrganizationId: w.organization.id,
            representativeId: rep.id,
          },
        }),
      );
    };
    const referralOf = (id: string) =>
      ctx.prisma.referral.findUniqueOrThrow({ where: { id } });

    beforeEach(async () => {
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.plan.update({
          where: { id: basico.id },
          data: {
            subscriptionCommissionInCents: 8950,
            purchaseCommissionInCents: 40000,
          },
        }),
      );
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.plan.update({
          where: { id: avancado.id },
          data: { purchaseCommissionInCents: 55000 },
        }),
      );
    });

    it('representante: ganha a comissão de compra do plano comprado; subir depois não paga de novo', async () => {
      const referral = await referredByRep();
      const p = await request(basico.id);
      // pedir ainda não é pagar
      expect((await referralOf(referral.id)).status).toBe('PENDING');

      await confirm(p.id);
      expect(await referralOf(referral.id)).toMatchObject({
        status: 'CONFIRMED',
        confirmedPlanId: basico.id,
        confirmedPurchaseId: p.id,
        commissionInCents: 40000,
      });

      await confirm((await request(avancado.id)).id);
      expect(await referralOf(referral.id)).toMatchObject({
        confirmedPurchaseId: p.id,
        commissionInCents: 40000,
      });
    });

    it('já confirmada pela 1ª mensalidade: a compra depois não gera outra comissão', async () => {
      const referral = await referredByRep();
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.referral.update({
          where: { id: referral.id },
          data: {
            status: 'CONFIRMED',
            confirmedAt: new Date(),
            commissionInCents: 8950,
          },
        }),
      );
      await confirm((await request(basico.id)).id);
      expect(await referralOf(referral.id)).toMatchObject({
        confirmedPurchaseId: null,
        commissionInCents: 8950,
      });
    });

    it('cliente que indicou: ganha os meses de desconto e o e-mail', async () => {
      const referrer = await ctx.factory.world();
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.referral.create({
          data: {
            code: 'CLIENTE-1',
            referredOrganizationId: w.organization.id,
            referrerOrganizationId: referrer.organization.id,
          },
        }),
      );
      await confirm((await request(basico.id)).id);

      const discounts = await ctx.prisma.subscriptionDiscount.findMany({
        where: { organizationId: referrer.organization.id },
      });
      expect(discounts).toEqual([
        expect.objectContaining({ reason: 'REFERRER', percent: 30, months: 1 }),
      ]);
      expect(
        ctx.mail
          .sentTo(referrer.owner.email)
          .filter((m) => m.subject.startsWith('Você ganhou')),
      ).toHaveLength(1);
    });
  });

  it('a plataforma lista os pedidos e filtra pela situação', async () => {
    const p = await request(basico.id);
    await request(avancado.id); // cancela o primeiro
    const all = await service.list({ page: 1, limit: 20 });
    expect(all.data).toHaveLength(2);
    expect(all.data[0]).toMatchObject({
      organization: { id: w.organization.id },
    });
    const canceled = await service.list({
      page: 1,
      limit: 20,
      status: 'CANCELED',
    });
    expect(canceled.data.map((x) => x.id)).toEqual([p.id]);
  });
});

describe('purchaseAmount', () => {
  const plan = (id: string, price: number | null) => ({
    id,
    name: id,
    purchasePriceInCents: price,
  });

  it('sem compra: preço cheio; com compra: a diferença', () => {
    expect(purchaseAmount(plan('B', 500), null)).toEqual({
      amountInCents: 500,
    });
    expect(purchaseAmount(plan('C', 800), plan('B', 500))).toEqual({
      amountInCents: 300,
    });
  });

  it('plano comprado que saiu de venda: desconta o que já foi pago', () => {
    expect(purchaseAmount(plan('C', 800), plan('B', null), 450)).toEqual({
      amountInCents: 350,
    });
  });

  it('formata o valor em reais', () => {
    expect(formatCents(356_400)).toBe('R$ 3.564,00');
    expect(formatCents(99)).toBe('R$ 0,99');
  });
});
