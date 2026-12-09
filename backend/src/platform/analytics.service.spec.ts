import { SubscriptionStatus } from '@prisma/client';
import { monthInTz } from '../common/utils/month';
import { addDays } from '../common/utils/time';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import {
  cityKey,
  conversion,
  groupPlaces,
  OrgFacts,
  percent,
  stateKey,
  usageBucket,
} from './analytics-rules';
import { AnalyticsService } from './analytics.service';

const NOW = new Date();

const org = (extra: Partial<OrgFacts> = {}): OrgFacts => ({
  id: 'o',
  name: 'Distribuidora',
  status: 'ACTIVE',
  trialEndsAt: null,
  exemptUntil: null,
  createdAt: NOW,
  plan: { id: 'p', name: 'Básico', priceInCents: 17900 },
  convertedAt: null,
  purchased: false,
  source: 'DIRECT',
  representativeId: null,
  discoverySource: null,
  discoveryDetail: null,
  stores: [],
  ...extra,
});

describe('regras da dashboard da plataforma', () => {
  it('cada distribuidora conta uma vez, no lugar da loja mais antiga; as % somam 100', () => {
    const { byState, byCity } = groupPlaces([
      org({
        stores: [
          { city: 'Recife', state: 'PE' },
          { city: 'SAO PAULO', state: 'SP' },
        ],
      }),
      org({ stores: [{ city: 'São Paulo', state: 'sp' }], status: 'TRIAL' }),
      org({ stores: [{ city: null, state: null }] }),
      org({ stores: [{ city: ' recife ', state: 'PE' }] }),
    ]);
    expect(byState).toEqual([
      { state: 'PE', organizations: 2, paying: 2, stores: 2, share: 50 },
      { state: 'SP', organizations: 1, paying: 0, stores: 2, share: 25 },
      { state: null, organizations: 1, paying: 1, stores: 1, share: 25 },
    ]);
    // "SAO PAULO" e "São Paulo" são a mesma cidade, com o nome acentuado
    expect(byCity.map((c) => [c.city, c.state, c.organizations])).toEqual([
      ['Recife', 'PE', 2],
      ['São Paulo', 'SP', 1],
    ]);
  });

  it('a 1ª loja sem endereço não esconde a 2ª', () => {
    const { byState } = groupPlaces([
      org({
        stores: [
          { city: null, state: null },
          { city: 'Natal', state: 'RN' },
        ],
      }),
    ]);
    expect(byState.find((s) => s.state === 'RN')!.organizations).toBe(1);
  });

  it('normaliza cidade e UF', () => {
    expect(cityKey('  São   Paulo ')).toBe('SAO PAULO');
    expect(stateKey(' pe ')).toBe('PE');
    expect(stateKey('XX')).toBeNull();
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(1, 0)).toBe(0);
  });

  it('conversão: quem ainda está no teste não derruba a taxa', () => {
    const future = addDays(NOW, 5);
    expect(
      conversion(
        [
          org({ convertedAt: NOW }),
          org({ status: 'TRIAL', trialEndsAt: future }),
          org({ status: 'TRIAL', trialEndsAt: addDays(NOW, -1) }),
          org({ status: 'EXEMPT' }),
        ],
        NOW,
      ),
    ).toEqual({ signups: 4, converted: 1, undecided: 2, rate: 50 });
    expect(
      conversion([org({ status: 'TRIAL', trialEndsAt: future })], NOW).rate,
    ).toBeNull();
  });

  it('há quanto tempo não vende', () => {
    expect(usageBucket(addDays(NOW, -2), NOW)).toBe('WEEK');
    expect(usageBucket(addDays(NOW, -20), NOW)).toBe('MONTH');
    expect(usageBucket(addDays(NOW, -40), NOW)).toBe('STOPPED');
    expect(usageBucket(null, NOW)).toBe('NEVER');
  });
});

describe('AnalyticsService', () => {
  let ctx: ServiceTestContext;
  let service: AnalyticsService;

  beforeAll(async () => {
    ctx = await createServiceTest([AnalyticsService]);
    service = ctx.module.get(AnalyticsService);
  });
  beforeEach(() => ctx.reset());
  afterAll(() => ctx.close());

  const seed = <T>(fn: () => Promise<T>) => ctx.audit.runAsSystem('seed', fn);
  const setStatus = (id: string, subscriptionStatus: SubscriptionStatus) =>
    seed(() =>
      ctx.prisma.organization.update({
        where: { id },
        data: { subscriptionStatus },
      }),
    );
  const representative = (name: string, code: string) =>
    seed(() =>
      ctx.prisma.salesRepresentative.create({
        data: { name, code, phone: '81999990000', pixKey: `${code}@pix.com` },
      }),
    );
  const referral = (
    organizationId: string,
    representativeId: string,
    confirmed: boolean,
    commissionInCents = 5000,
  ) =>
    seed(() =>
      ctx.prisma.referral.create({
        data: {
          code: 'X',
          referredOrganizationId: organizationId,
          representativeId,
          status: confirmed ? 'CONFIRMED' : 'PENDING',
          confirmedAt: confirmed ? new Date() : null,
          commissionInCents: confirmed ? commissionInCents : null,
        },
      }),
    );
  const trial = {
    subscriptionStatus: 'TRIAL' as const,
    trialEndsAt: addDays(NOW, 5),
  };

  it('situações, conversão, cancelamentos, receita e origem', async () => {
    const tz = process.env.APP_TIMEZONE ?? 'America/Sao_Paulo';
    const current = monthInTz(NOW, tz);
    const paying = await ctx.factory.world(trial);
    await setStatus(paying.organization.id, 'ACTIVE');
    const canceled = await ctx.factory.world(trial);
    await setStatus(canceled.organization.id, 'ACTIVE');
    await setStatus(canceled.organization.id, 'CANCELED');
    await ctx.factory.world(trial);
    await ctx.factory.world({
      subscriptionStatus: 'TRIAL',
      trialEndsAt: addDays(NOW, -1),
    });
    const bought = await ctx.factory.world({ subscriptionStatus: 'EXEMPT' });
    await seed(() =>
      ctx.prisma.planPurchase.create({
        data: {
          organizationId: bought.organization.id,
          planId: bought.plan.id,
          amountInCents: 644400,
          status: 'PAID',
          paidAt: new Date(),
          requestedById: bought.owner.id,
        },
      }),
    );

    const data = await service.overview({}, true);
    expect(data.totals).toMatchObject({
      organizations: 5,
      stores: 10,
      paying: 2,
      inTrial: 1,
      converted: 3,
      canceled: 1,
    });
    // pagaram: a ativa, a cancelada (pagou antes) e a que comprou; 1 ainda no teste
    expect(data.conversion).toEqual({
      signups: 5,
      converted: 3,
      undecided: 1,
      rate: 75,
    });
    expect(data.money).toEqual({
      monthlyInCents: 9900,
      purchasesInCents: 644400,
      purchases: 1,
    });
    expect(data.series.at(-1)).toEqual({
      bucket: current,
      signups: 5,
      converted: 3,
      canceled: 1,
      purchasesInCents: 644400,
    });
    expect(
      Object.fromEntries(data.byStatus.map((s) => [s.status, s.count])),
    ).toEqual({
      ACTIVE: 1,
      PAST_DUE: 0,
      EXEMPT: 1,
      TRIAL: 1,
      TRIAL_EXPIRED: 1,
      CANCELED: 1,
    });
    expect(data.bySource.find((s) => s.source === 'DIRECT')).toMatchObject({
      signups: 5,
      share: 100,
    });
  });

  it('ranking dos representantes por vendas, com comissão e receita', async () => {
    const ana = await representative('Ana', 'ANA-1');
    const bia = await representative('Bia', 'BIA-1');
    const w1 = await ctx.factory.world(trial);
    const w2 = await ctx.factory.world(trial);
    const w3 = await ctx.factory.world(trial);
    await setStatus(w2.organization.id, 'ACTIVE');
    await setStatus(w3.organization.id, 'ACTIVE');
    await referral(w1.organization.id, ana.id, false);
    await referral(w2.organization.id, bia.id, true);
    await referral(w3.organization.id, bia.id, true, 7000);

    const { representatives, bySource } = await service.overview({}, true);
    expect(representatives).toEqual([
      expect.objectContaining({
        name: 'Bia',
        sales: 2,
        signups: 2,
        rate: 100,
        bySubscription: 2,
        byPurchase: 0,
        monthlyInCents: 19800,
        commissionInCents: 12000,
      }),
      expect.objectContaining({
        name: 'Ana',
        sales: 0,
        signups: 1,
        rate: null,
      }),
    ]);
    expect(bySource.find((s) => s.source === 'REPRESENTATIVE')).toMatchObject({
      signups: 3,
      converted: 2,
      share: 100,
    });
  });

  it('uso: só a última venda e quantas em 30 dias, sem nenhum valor', async () => {
    const active = await ctx.factory.world();
    const stopped = await ctx.factory.world();
    const never = await ctx.factory.world();
    const sale = (storeId: string, createdAt: Date) =>
      seed(() =>
        ctx.prisma.sale.create({
          data: {
            storeId,
            total: 777.77,
            totalCost: 333.33,
            paymentMethod: 'PIX',
            createdAt,
          },
        }),
      );
    await sale(active.storeA.id, addDays(NOW, -1));
    await sale(active.storeB.id, addDays(NOW, -10));
    await sale(stopped.storeA.id, addDays(NOW, -45));

    const { usage } = await service.overview({}, true);
    expect(
      Object.fromEntries(usage.buckets.map((b) => [b.bucket, b.count])),
    ).toEqual({ WEEK: 1, MONTH: 0, STOPPED: 1, NEVER: 1 });
    expect(usage.inactive.map((r) => r.organizationId).sort()).toEqual(
      [stopped.organization.id, never.organization.id].sort(),
    );
    expect(JSON.stringify(usage)).not.toMatch(/777|333/);
  });

  it('suporte não recebe dinheiro nem comissões', async () => {
    const rep = await representative('Ana', 'ANA-1');
    const w = await ctx.factory.world();
    await referral(w.organization.id, rep.id, true);
    const data = await service.overview({}, false);
    expect(data.money).toBeNull();
    expect(JSON.stringify(data)).not.toMatch(/InCents/);
    expect(data.representatives[0].sales).toBe(1);
  });

  it('banco vazio não quebra', async () => {
    const data = await service.overview({}, true);
    expect(data.totals.organizations).toBe(0);
    expect(data.conversion.rate).toBeNull();
    expect(data.byState).toEqual([]);
  });

  describe('período (mês ou intervalo)', () => {
    /** Organização cadastrada numa data, com a resposta do cadastro. */
    const signedUpAt = async (
      createdAt: Date,
      discoverySource: string | null = null,
      discoveryDetail: string | null = null,
    ) => {
      const w = await ctx.factory.world(trial);
      await seed(() =>
        ctx.prisma.organization.update({
          where: { id: w.organization.id },
          data: { createdAt, discoverySource, discoveryDetail },
        }),
      );
      return w;
    };

    it('filtra pelo cadastro; pagamentos e cancelamentos contam pela data deles', async () => {
      const old = await signedUpAt(new Date('2026-01-10T15:00:00Z'));
      await signedUpAt(new Date('2026-03-01T02:30:00Z')); // 28/02 à noite em São Paulo
      await signedUpAt(new Date('2026-03-31T23:00:00Z'));
      await setStatus(old.organization.id, 'ACTIVE'); // pagou hoje

      const march = await service.overview(
        { from: '2026-03-01', to: '2026-03-31' },
        true,
      );
      expect(march.totals).toMatchObject({
        organizations: 1,
        allOrganizations: 3,
        paying: 0,
        converted: 0,
      });
      expect(march.period.granularity).toBe('DAY');
      expect(march.series).toHaveLength(31);
      expect(march.series.at(-1)).toMatchObject({
        bucket: '2026-03-31',
        signups: 1,
      });

      const year = await service.overview({ from: '2026-01-01' }, true);
      expect(year.totals.organizations).toBe(3);
      expect(year.period.granularity).toBe('MONTH');
      expect(year.series.slice(0, 3).map((s) => [s.bucket, s.signups])).toEqual(
        [
          ['2026-01', 1],
          ['2026-02', 1],
          ['2026-03', 1],
        ],
      );
      expect(year.totals).toMatchObject({ paying: 1, converted: 1 });
    });

    it('sem filtro conta tudo, do primeiro cadastro até agora', async () => {
      await signedUpAt(new Date('2026-06-15T12:00:00Z'));
      const all = await service.overview({}, true);
      expect(all.totals.organizations).toBe(1);
      expect(all.series[0]).toMatchObject({ bucket: '2026-06', signups: 1 });
      expect(all.period).toEqual({
        from: null,
        to: null,
        granularity: 'MONTH',
      });
    });

    it('só o começo, só o fim e período invertido', async () => {
      await signedUpAt(new Date('2026-05-10T12:00:00Z'));
      const total = async (query: object) =>
        (await service.overview(query, true)).totals.organizations;
      expect(await total({ from: '2026-05-10' })).toBe(1);
      expect(await total({ from: '2026-05-11' })).toBe(0);
      expect(await total({ to: '2026-05-10' })).toBe(1);
      expect(await total({ to: '2026-05-09' })).toBe(0);
      await expect(
        service.overview({ from: '2026-05-10', to: '2026-05-09' }, true),
      ).rejects.toThrow(/não pode ser depois do fim/);
      await expect(
        service.overview({ from: '2026-02-31' }, true),
      ).rejects.toThrow(/não existe/);
    });

    it('como conheceram: porcentagem, conversão e o que escreveram em Outro', async () => {
      const day = new Date('2026-05-10T12:00:00Z');
      const paid = await signedUpAt(day, 'GOOGLE');
      await setStatus(paid.organization.id, 'ACTIVE');
      await signedUpAt(day, 'GOOGLE');
      await signedUpAt(day, 'OTHER', 'Rádio da cidade');
      await signedUpAt(day, 'OTHER', 'radio da cidade ');
      await signedUpAt(day);

      const data = await service.overview({}, false);
      expect(
        data.byDiscovery.map((d) => [d.source, d.signups, d.share]),
      ).toEqual([
        ['GOOGLE', 2, 40],
        ['OTHER', 2, 40],
        [null, 1, 20],
      ]);
      expect(data.byDiscovery[0]).toMatchObject({ converted: 1, rate: 100 });
      expect(data.discoveryOthers).toEqual([
        { text: 'Rádio da cidade', count: 2 },
      ]);
    });
  });
});
