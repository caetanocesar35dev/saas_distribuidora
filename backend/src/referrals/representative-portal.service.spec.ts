import { BadRequestException } from '@nestjs/common';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { DEFAULT_PASSWORD } from '../../test/helpers/factory';
import { pixKeyEnding } from './referral-rules';
import { RepresentativePortalService } from './representative-portal.service';

describe('RepresentativePortalService', () => {
  let ctx: ServiceTestContext;
  let portal: RepresentativePortalService;

  beforeAll(async () => {
    ctx = await createServiceTest([RepresentativePortalService]);
    portal = ctx.module.get(RepresentativePortalService);
  });
  beforeEach(() => ctx.reset());
  afterAll(() => ctx.close());

  const seed = <T>(fn: () => Promise<T>) => ctx.audit.runAsSystem('seed', fn);

  async function representative() {
    const user = await ctx.factory.user({ email: 'rep@teste.com' });
    const rep = await seed(() =>
      ctx.prisma.salesRepresentative.create({
        data: {
          name: 'Rafael Rep',
          phone: '81977776666',
          pixKey: 'rafael@pix.com',
          code: 'RAFA-REP',
          userId: user.id,
        },
      }),
    );
    return { user, rep };
  }

  /** Organização indicada pelo representante, na situação informada. */
  async function referred(
    repId: string,
    data: {
      name: string;
      subscriptionStatus?: 'TRIAL' | 'ACTIVE' | 'CANCELED';
      trialEndsAt?: Date;
      referral?: Record<string, unknown>;
    },
  ) {
    const plan = await ctx.factory.plan({ name: `Plano ${data.name}` });
    const owner = await ctx.factory.user();
    const org = await ctx.factory.organization(owner.id, plan.id, {
      subscriptionStatus: data.subscriptionStatus ?? 'TRIAL',
      trialEndsAt: data.trialEndsAt,
    });
    await seed(() =>
      ctx.prisma.organization.update({
        where: { id: org.id },
        data: { name: data.name, billingDocument: '12345678000199' },
      }),
    );
    await seed(() =>
      ctx.prisma.referral.create({
        data: {
          code: 'RAFA-REP',
          referredOrganizationId: org.id,
          representativeId: repId,
          ...data.referral,
        },
      }),
    );
    return { org, plan };
  }

  it('mostra as indicações com a situação, a comissão e os totais, sem dados do cliente', async () => {
    const { rep } = await representative();
    const trialEndsAt = new Date('2026-12-10T12:00:00Z');
    await referred(rep.id, { name: 'Em Teste', trialEndsAt });
    await referred(rep.id, {
      name: 'Desistiu',
      subscriptionStatus: 'CANCELED',
      trialEndsAt,
    });
    const assinou = await referred(rep.id, {
      name: 'Assinou',
      subscriptionStatus: 'ACTIVE',
    });
    await seed(() =>
      ctx.prisma.referral.updateMany({
        where: { referredOrganizationId: assinou.org.id },
        data: {
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          confirmedPlanId: assinou.plan.id,
          commissionInCents: 8950,
          commissionPaidAt: new Date(),
        },
      }),
    );
    await referred(rep.id, {
      name: 'Cancelada',
      referral: {
        status: 'CANCELED',
        canceledAt: new Date(),
        note: 'conta duplicada (só a plataforma vê)',
      },
    });

    const view = await portal.overview(rep.id);
    expect(view).toMatchObject({
      name: 'Rafael Rep',
      code: 'RAFA-REP',
      pixKey: 'rafael@pix.com',
      pixKeyChangedAt: null,
      totals: {
        referrals: 3,
        confirmed: 1,
        toPayInCents: 0,
        paidInCents: 8950,
      },
    });
    const byName = Object.fromEntries(
      view.referrals.map((r) => [r.organizationName, r]),
    );
    expect(byName['Em Teste']).toMatchObject({
      status: 'PENDING',
      trialEndsAt,
      via: null,
      commissionInCents: null,
    });
    // saiu do teste sem pagar: não mostra mais a data do teste
    expect(byName['Desistiu']).toMatchObject({
      status: 'PENDING',
      trialEndsAt: null,
    });
    expect(byName['Assinou']).toMatchObject({
      status: 'CONFIRMED',
      via: 'SUBSCRIPTION',
      planName: 'Plano Assinou',
      commissionInCents: 8950,
    });
    expect(byName['Assinou'].commissionPaidAt).not.toBeNull();
    expect(byName['Cancelada']).toMatchObject({ status: 'CANCELED' });

    // LGPD: nada do cliente além do nome e da situação; o motivo do cancelamento é da plataforma
    const json = JSON.stringify(view);
    expect(json).not.toContain('12345678000199');
    expect(json).not.toContain('conta duplicada');
    expect(Object.keys(view.referrals[0]).sort()).toEqual(
      [
        'id',
        'organizationName',
        'createdAt',
        'status',
        'confirmedAt',
        'canceledAt',
        'via',
        'planName',
        'commissionInCents',
        'commissionPaidAt',
        'trialEndsAt',
      ].sort(),
    );
  });

  it('a compra do sistema aparece como compra', async () => {
    const { rep } = await representative();
    const comprou = await referred(rep.id, {
      name: 'Comprou',
      subscriptionStatus: 'ACTIVE',
    });
    const purchase = await seed(() =>
      ctx.prisma.planPurchase.create({
        data: {
          organizationId: comprou.org.id,
          planId: comprou.plan.id,
          requestedById: comprou.org.ownerUserId,
          amountInCents: 900000,
          status: 'PAID',
        },
      }),
    );
    await seed(() =>
      ctx.prisma.referral.updateMany({
        where: { referredOrganizationId: comprou.org.id },
        data: {
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          confirmedPlanId: comprou.plan.id,
          confirmedPurchaseId: purchase.id,
          commissionInCents: 40000,
        },
      }),
    );

    const view = await portal.overview(rep.id);
    expect(view.referrals[0]).toMatchObject({
      via: 'PURCHASE',
      commissionInCents: 40000,
      commissionPaidAt: null,
    });
    expect(view.totals.toPayInCents).toBe(40000);
  });

  describe('troca da chave Pix', () => {
    const change = (
      repId: string,
      userId: string,
      pixKey: string,
      password: string,
    ) =>
      ctx.asRequest(
        () => portal.updatePixKey(repId, userId, { pixKey, password }),
        {
          userId,
          endpoint: 'PUT /api/representative/pix-key',
        },
      );

    it('senha errada: 400 e nada muda', async () => {
      const { user, rep } = await representative();
      await expect(
        change(rep.id, user.id, 'nova@pix.com', 'errada'),
      ).rejects.toBeInstanceOf(BadRequestException);
      const saved = await ctx.prisma.salesRepresentative.findUniqueOrThrow({
        where: { id: rep.id },
      });
      expect(saved).toMatchObject({
        pixKey: 'rafael@pix.com',
        pixKeyChangedAt: null,
      });
      expect(ctx.mail.sent).toEqual([]);
    });

    it('com a senha: grava, marca a troca e avisa por e-mail só com o fim da chave', async () => {
      const { user, rep } = await representative();
      const view = await change(
        rep.id,
        user.id,
        '81999998888',
        DEFAULT_PASSWORD,
      );
      expect(view.pixKey).toBe('81999998888');
      expect(view.pixKeyChangedAt).not.toBeNull();

      const [mail] = ctx.mail.sentTo('rep@teste.com');
      expect(mail.subject).toContain('chave Pix foi alterada');
      expect(mail.text).toContain(`termina em ${pixKeyEnding('81999998888')}`);
      expect(mail.text).not.toContain('81999998888');

      // quem trocou fica no histórico (gravado pelo trigger)
      const history =
        await ctx.prisma.salesRepresentativeHistory.findFirstOrThrow({
          where: { id: rep.id, historyEnd: null },
        });
      expect(history).toMatchObject({
        pixKey: '81999998888',
        modifierId: user.id,
        modifiedEndpoint: 'PUT /api/representative/pix-key',
      });
    });

    it('a mesma chave não grava nem manda e-mail', async () => {
      const { user, rep } = await representative();
      const view = await change(
        rep.id,
        user.id,
        'rafael@pix.com',
        DEFAULT_PASSWORD,
      );
      expect(view.pixKeyChangedAt).toBeNull();
      expect(ctx.mail.sent).toEqual([]);
    });
  });
});
