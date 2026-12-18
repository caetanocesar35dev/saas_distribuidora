import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { buildCnpj } from '../common/utils/document';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { AuthService } from '../auth/auth.service';
import { SignupDto } from '../auth/dto/auth.dto';
import { TokenService } from '../auth/token.service';
import { PlatformService } from '../platform/platform.service';
import {
  buildReferralCode,
  commissionFor,
  isValidReferralCode,
  normalizeReferralCode,
  REFERRAL_MAX_MONTHS,
  referrerMonthsToGrant,
  remainingMonths,
} from './referral-rules';
import { ReferralsService } from './referrals.service';

describe('regras de indicação', () => {
  it('normaliza e valida o código', () => {
    expect(normalizeReferralCode(' joão-rep ')).toBe('JOAO-REP');
    expect(isValidReferralCode('JOAO-REP')).toBe(true);
    expect(isValidReferralCode('AB')).toBe(false);
    expect(isValidReferralCode('A--B')).toBe(false);
    expect(isValidReferralCode('X'.repeat(21))).toBe(false);
  });

  it('cria o código com o começo do nome', () => {
    expect(buildReferralCode('Distribuidora Zé')).toMatch(
      /^DISTRI-[A-Z2-9]{3}$/,
    );
    expect(buildReferralCode('Zé')).toMatch(/^ZEXX-/);
    expect(buildReferralCode('!!')).toMatch(/^INDICA-/);
  });

  it('acumula meses até o limite e usa a comissão fixa do plano', () => {
    expect(
      remainingMonths([
        { months: 2, monthsUsed: 1 },
        { months: 2, monthsUsed: 0 },
      ]),
    ).toBe(3);
    expect(referrerMonthsToGrant(0)).toBe(1);
    expect(referrerMonthsToGrant(REFERRAL_MAX_MONTHS - 1)).toBe(1);
    expect(referrerMonthsToGrant(REFERRAL_MAX_MONTHS)).toBe(0);
    const plan = {
      subscriptionCommissionInCents: 8950,
      purchaseCommissionInCents: 30000,
    };
    expect(commissionFor(plan, 'SUBSCRIPTION')).toBe(8950);
    expect(commissionFor(plan, 'PURCHASE')).toBe(30000);
  });
});

describe('ReferralsService', () => {
  let ctx: ServiceTestContext;
  let referrals: ReferralsService;
  let platform: PlatformService;
  let auth: AuthService;
  let admin: { id: string };
  let n = 0;

  beforeAll(async () => {
    ctx = await createServiceTest([
      ReferralsService,
      PlatformService,
      AuthService,
      TokenService,
    ]);
    referrals = ctx.module.get(ReferralsService);
    platform = ctx.module.get(PlatformService);
    auth = ctx.module.get(AuthService);
  });
  beforeEach(async () => {
    await ctx.reset();
    admin = await ctx.factory.user({ platformRole: 'SUPERADMIN' });
    await ctx.factory.plan({ name: 'Trial', priceInCents: 0 });
  });
  afterAll(() => ctx.close());

  const as = <T>(fn: () => Promise<T>) =>
    ctx.asRequest(fn, { userId: admin.id, endpoint: 'POST /api/platform/x' });

  const signup = (over: Partial<SignupDto> = {}) => {
    n++;
    const dto: SignupDto = {
      name: 'Maria Dona',
      email: `dono${n}@dist.com`,
      password: 'Senha@123',
      cnpj: buildCnpj(String(500000000000 + n)),
      razaoSocial: `Distribuidora ${n} LTDA`,
      nomeFantasia: `Bebidas ${n}`,
      storeName: 'Matriz',
      acceptTerms: true,
      discoverySource: 'GOOGLE' as const,
      phone: '81999990000',
      ...over,
    };
    return ctx.asRequest(
      async () => {
        const result = await auth.signup(dto);
        return ctx.prisma.organization.findFirstOrThrow({
          where: { ownerUserId: result.user.id },
        });
      },
      { endpoint: 'POST /api/auth/signup' },
    );
  };

  /** A plataforma põe a assinatura em ACTIVE no plano informado: o "pagou a 1ª mensalidade". */
  const pay = (organizationId: string, planId?: string) =>
    as(() =>
      platform.updateOrganization(organizationId, {
        subscriptionStatus: 'ACTIVE',
        planId,
      }),
    );

  const codeOf = (organizationId: string) =>
    as(() => referrals.forOrganization(organizationId)).then((r) => r.code);

  const newRep = (over: { code?: string; notes?: string } = {}) =>
    as(() =>
      referrals.createRepresentative({
        name: 'João Representante',
        phone: '81988887777',
        pixKey: 'joao@pix.com',
        ...over,
      }),
    );

  describe('Indique e ganhe (responsável pela assinatura)', () => {
    it('cria o código na primeira vez e devolve sempre o mesmo', async () => {
      const org = await signup();
      const first = await as(() => referrals.forOrganization(org.id));
      expect(first.code).toMatch(/^BEBIDA-/);
      expect(await codeOf(org.id)).toBe(first.code);
      expect(first).toMatchObject({
        remainingMonths: 0,
        referrals: [],
        referredBy: null,
        rules: {
          referredPercent: 30,
          referredMonths: 1,
          referrerPercent: 30,
          referrerMonths: 1,
          maxMonths: 12,
        },
      });
    });

    it('organização inexistente → 404', async () => {
      await expect(
        as(() => referrals.forOrganization('nao-existe')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('cadastro com código', () => {
    it('código de cliente: indicação pendente e desconto já visível para o indicado', async () => {
      const referrer = await signup();
      const code = await codeOf(referrer.id);
      const referred = await signup({ referralCode: code.toLowerCase() });

      const referral = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      expect(referral).toMatchObject({
        code,
        status: 'PENDING',
        referrerOrganizationId: referrer.id,
        representativeId: null,
      });

      const view = await as(() => referrals.forOrganization(referred.id));
      expect(view.remainingMonths).toBe(1);
      expect(view.referredBy).toMatchObject({ code, status: 'PENDING' });
      expect(view.discounts).toEqual([
        expect.objectContaining({
          reason: 'REFERRED',
          percent: 30,
          months: 1,
          from: referrer.name,
        }),
      ]);

      // Quem indicou só ganha quando o indicado pagar.
      const referrerView = await as(() =>
        referrals.forOrganization(referrer.id),
      );
      expect(referrerView.remainingMonths).toBe(0);
      expect(referrerView.referrals).toEqual([
        expect.objectContaining({
          organizationName: referred.name,
          status: 'PENDING',
        }),
      ]);
    });

    it('código de representante também dá desconto ao indicado', async () => {
      const rep = await newRep({ code: 'JOAO-REP' });
      const referred = await signup({ referralCode: 'joao-rep' });
      const referral = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      expect(referral.representativeId).toBe(rep.id);
      const view = await as(() => referrals.forOrganization(referred.id));
      expect(view.remainingMonths).toBe(1);
      expect(view.discounts[0].from).toBe('João Representante');
    });

    it('código desconhecido ou de representante excluído → 400, sem criar a conta', async () => {
      await expect(signup({ referralCode: 'NAO-EXISTE' })).rejects.toThrow(
        BadRequestException,
      );
      const rep = await newRep({ code: 'SAIU-REP' });
      await as(() => referrals.removeRepresentative(rep.id));
      await expect(signup({ referralCode: 'SAIU-REP' })).rejects.toThrow(
        /não encontrado/,
      );
      expect(await ctx.prisma.organization.count()).toBe(0);
    });
  });

  describe('confirmação quando o indicado paga', () => {
    it('cliente que indicou ganha o desconto; confirmar de novo não duplica', async () => {
      const referrer = await signup();
      const referred = await signup({
        referralCode: await codeOf(referrer.id),
      });

      await pay(referred.id);
      await pay(referred.id);

      const referral = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      expect(referral.status).toBe('CONFIRMED');
      expect(referral.confirmedAt).toBeInstanceOf(Date);
      expect(referral.commissionInCents).toBeNull();

      const view = await as(() => referrals.forOrganization(referrer.id));
      expect(view.remainingMonths).toBe(1);
      expect(view.discounts).toEqual([
        expect.objectContaining({ reason: 'REFERRER', from: referred.name }),
      ]);

      // e-mail para quem indicou, uma vez só (a segunda confirmação não faz nada)
      const owner = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: referrer.ownerUserId },
      });
      const rewards = ctx.mail
        .sentTo(owner.email)
        .filter((m) => m.subject.startsWith('Você ganhou'));
      expect(rewards).toHaveLength(1);
      expect(rewards[0].subject).toContain('1 mês com 30% de desconto');
      expect(rewards[0].text).toContain(referred.name);
    });

    it('não confirma enquanto a assinatura não fica ativa', async () => {
      const referrer = await signup();
      const referred = await signup({
        referralCode: await codeOf(referrer.id),
      });
      await as(() =>
        platform.updateOrganization(referred.id, {
          subscriptionStatus: 'PAST_DUE',
        }),
      );
      const referral = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      expect(referral.status).toBe('PENDING');
    });

    it('os descontos de quem indica se acumulam até o limite', async () => {
      const referrer = await signup();
      const code = await codeOf(referrer.id);
      // 1 mês por indicação paga: a 13ª já não cabe no limite de 12.
      for (let i = 0; i < REFERRAL_MAX_MONTHS + 1; i++) {
        const referred = await signup({ referralCode: code });
        await pay(referred.id);
      }
      const view = await as(() => referrals.forOrganization(referrer.id));
      expect(view.remainingMonths).toBe(REFERRAL_MAX_MONTHS);
      expect(
        view.referrals.filter((r) => r.status === 'CONFIRMED'),
      ).toHaveLength(REFERRAL_MAX_MONTHS + 1);

      const last = await ctx.prisma.referral.findFirstOrThrow({
        where: { referrerOrganizationId: referrer.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(last.note).toMatch(/limite/);
    });

    it('representante: a comissão de assinatura fixa do plano do indicado na confirmação', async () => {
      await newRep({ code: 'ANA-REP' });
      const pro = await ctx.factory.plan({
        name: 'Profissional',
        priceInCents: 34900,
        subscriptionCommissionInCents: 15000,
        purchaseCommissionInCents: 50000,
      });
      const referred = await signup({ referralCode: 'ANA-REP' });
      await pay(referred.id, pro.id);

      const referral = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      expect(referral).toMatchObject({
        status: 'CONFIRMED',
        confirmedPlanId: pro.id,
        confirmedPlanPriceInCents: 34900,
        confirmedPurchaseId: null,
        commissionInCents: 15000,
        commissionPaidAt: null,
      });

      // mudar o valor do plano depois não mexe na comissão já confirmada
      await as(() =>
        platform.updatePlan(pro.id, { subscriptionCommissionInCents: 1 }),
      );
      const again = await ctx.prisma.referral.findUniqueOrThrow({
        where: { id: referral.id },
      });
      expect(again.commissionInCents).toBe(15000);
    });

    it('plano com comissão R$ 0: confirma, mas não entra em "a pagar" nem aceita "Pix enviado"', async () => {
      await newRep({ code: 'ZERO-REP' });
      const plan = await ctx.factory.plan({ priceInCents: 9900 });
      const referred = await signup({ referralCode: 'ZERO-REP' });
      await pay(referred.id, plan.id);

      const referral = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      expect(referral).toMatchObject({
        status: 'CONFIRMED',
        commissionInCents: 0,
      });
      const toPay = await referrals.listReferrals({
        page: 1,
        limit: 20,
        commission: 'TO_PAY',
      });
      expect(toPay.data).toHaveLength(0);
      await expect(
        as(() => referrals.markCommissionPaid(referral.id)),
      ).rejects.toThrow(/R\$ 0/);
    });
  });

  describe('plataforma', () => {
    it('representantes: código próprio ou gerado, único entre clientes e representantes', async () => {
      const generated = await newRep();
      expect(generated.code).toMatch(/^JOAORE-/);

      await newRep({ code: 'PEDRO-REP' });
      await expect(newRep({ code: 'pedro-rep' })).rejects.toBeInstanceOf(
        ConflictException,
      );

      const org = await signup();
      const orgCode = await codeOf(org.id);
      await expect(newRep({ code: orgCode })).rejects.toThrow(/em uso/);

      // O próprio código ao editar não conta como repetido.
      await expect(
        as(() =>
          referrals.updateRepresentative(generated.id, {
            code: generated.code,
            notes: 'Atende o interior',
          }),
        ),
      ).resolves.toMatchObject({ notes: 'Atende o interior' });
    });

    it('exclui, lista os excluídos e reativa o representante', async () => {
      const rep = await newRep({ code: 'BETO-REP' });
      await as(() => referrals.removeRepresentative(rep.id));
      expect(await referrals.listRepresentatives()).toHaveLength(0);
      const deleted = await referrals.listRepresentatives(true);
      expect(deleted.map((r) => r.id)).toEqual([rep.id]);
      // O código continua reservado.
      await expect(newRep({ code: 'BETO-REP' })).rejects.toThrow(/em uso/);
      await as(() => referrals.restoreRepresentative(rep.id));
      expect((await referrals.listRepresentatives()).map((r) => r.id)).toEqual([
        rep.id,
      ]);
    });

    it('marca a comissão como paga só depois da confirmação, e uma vez só', async () => {
      const rep = await newRep({ code: 'CAIO-REP' });
      const plan = await ctx.factory.plan({
        priceInCents: 9900,
        subscriptionCommissionInCents: 4950,
      });
      const referred = await signup({ referralCode: 'CAIO-REP' });
      const { id } = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });

      await expect(as(() => referrals.markCommissionPaid(id))).rejects.toThrow(
        /1ª vez/,
      );
      await pay(referred.id, plan.id);

      const paid = await as(() =>
        referrals.markCommissionPaid(id, 'Pix 30/10'),
      );
      expect(paid.commissionPaidAt).toBeInstanceOf(Date);
      expect(paid.commissionNote).toBe('Pix 30/10');
      await expect(as(() => referrals.markCommissionPaid(id))).rejects.toThrow(
        /já foi paga/,
      );

      const [listed] = await referrals.listRepresentatives();
      expect(listed).toMatchObject({
        id: rep.id,
        confirmed: 1,
        paidInCents: 4950,
        toPayInCents: 0,
      });
    });

    it('comissão de indicação de cliente não existe', async () => {
      const referrer = await signup();
      const referred = await signup({
        referralCode: await codeOf(referrer.id),
      });
      await pay(referred.id);
      const { id } = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });
      await expect(as(() => referrals.markCommissionPaid(id))).rejects.toThrow(
        /representante/,
      );
    });

    it('cancela a indicação: os descontos não usados deixam de valer', async () => {
      const referrer = await signup();
      const referred = await signup({
        referralCode: await codeOf(referrer.id),
      });
      await pay(referred.id);
      const { id } = await ctx.prisma.referral.findFirstOrThrow({
        where: { referredOrganizationId: referred.id },
      });

      const canceled = await as(() =>
        referrals.cancelReferral(id, 'Conta duplicada'),
      );
      expect(canceled).toMatchObject({
        status: 'CANCELED',
        note: 'Conta duplicada',
      });
      expect(
        (await as(() => referrals.forOrganization(referrer.id)))
          .remainingMonths,
      ).toBe(0);
      expect(
        (await as(() => referrals.forOrganization(referred.id)))
          .remainingMonths,
      ).toBe(0);
      await expect(
        as(() => referrals.cancelReferral(id, 'de novo')),
      ).rejects.toThrow(/já está cancelada/);
    });

    it('lista com filtros e monta o painel', async () => {
      const rep = await newRep({ code: 'LUIZ-REP' });
      const plan = await ctx.factory.plan({
        priceInCents: 17900,
        subscriptionCommissionInCents: 1790,
      });
      const referrer = await signup();
      const viaCustomer = await signup({
        referralCode: await codeOf(referrer.id),
      });
      const viaRep = await signup({ referralCode: 'LUIZ-REP' });
      await pay(viaRep.id, plan.id);

      const page = { page: 1, limit: 20 };
      const all = await referrals.listReferrals(page);
      expect(all.meta.totalItems).toBe(2);
      const fromRep = await referrals.listReferrals({
        ...page,
        source: 'REPRESENTATIVE',
      });
      expect(fromRep.data.map((r) => r.referredOrganization.id)).toEqual([
        viaRep.id,
      ]);
      const toPay = await referrals.listReferrals({
        ...page,
        commission: 'TO_PAY',
      });
      expect(toPay.data).toHaveLength(1);
      const search = await referrals.listReferrals({
        ...page,
        search: viaCustomer.name,
      });
      expect(search.data.map((r) => r.referredOrganization.id)).toEqual([
        viaCustomer.id,
      ]);

      const summary = await referrals.summary();
      expect(summary.totals).toMatchObject({
        all: 2,
        pending: 1,
        confirmed: 1,
        fromCustomers: 1,
        fromRepresentatives: 1,
      });
      expect(summary.commissions).toMatchObject({ toPayInCents: 1790 });
      expect(summary.representatives).toEqual([
        expect.objectContaining({
          id: rep.id,
          confirmed: 1,
          toPayInCents: 1790,
        }),
      ]);
      expect(summary.topCustomers).toEqual([
        expect.objectContaining({
          organizationId: referrer.id,
          referrals: 1,
          confirmed: 0,
        }),
      ]);
      // Os dois indicados têm 1 mês cada; quem indicou ainda não ganhou (indicado não pagou).
      expect(summary.discounts.map((d) => d.organizationId).sort()).toEqual(
        [viaCustomer.id, viaRep.id].sort(),
      );
    });

    it('o detalhe da organização mostra quem indicou e os meses de desconto', async () => {
      const rep = await newRep({ code: 'RITA-REP' });
      const referred = await signup({ referralCode: 'RITA-REP' });
      const detail = await platform.getOrganization(referred.id);
      expect(detail.referredBy).toMatchObject({
        code: 'RITA-REP',
        status: 'PENDING',
        representative: { id: rep.id },
      });
      expect(detail.discountRemainingMonths).toBe(1);
      expect(detail.referralsMade).toBe(0);
    });
  });

  describe('acesso ao portal do representante', () => {
    const invite = (id: string, email: string) =>
      as(() => referrals.invitePortal(id, email));

    it('e-mail novo: cria a conta sem senha e manda o link para criar a senha', async () => {
      const rep = await newRep({ code: 'JOAO-REP' });
      expect(rep.portal).toBeNull();

      const result = await invite(rep.id, 'joao@rep.com');
      expect(result).toMatchObject({
        email: 'joao@rep.com',
        portal: { email: 'joao@rep.com', status: 'INVITED' },
        passwordSetupSent: true,
      });
      expect(result).not.toHaveProperty('user');
      const user = await ctx.prisma.user.findUniqueOrThrow({
        where: { email: 'joao@rep.com' },
      });
      expect(user).toMatchObject({ name: 'João Representante' });

      const [mail] = ctx.mail.sentTo('joao@rep.com');
      expect(mail.subject).toContain('portal do representante');
      expect(mail.text).toContain('JOAO-REP');
      expect(ctx.mail.lastLinkTo('joao@rep.com')).toContain(
        '/redefinir-senha?token=',
      );

      // convidar de novo o mesmo e-mail reenvia o link (ainda não entrou)
      await invite(rep.id, 'joao@rep.com');
      expect(ctx.mail.sentTo('joao@rep.com')).toHaveLength(2);
    });

    it('quem já usa o sistema usa a mesma conta e recebe o login', async () => {
      const rep = await newRep();
      const org = await signup(); // o cadastro já abre uma sessão (refresh token)
      const owner = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: org.ownerUserId },
      });
      const result = await invite(rep.id, owner.email);
      expect(result).toMatchObject({
        portal: { email: owner.email, status: 'ACTIVE' },
        passwordSetupSent: false,
      });
      expect(ctx.mail.lastLinkTo(owner.email)).toMatch(/\/login$/);
      const linked = await ctx.prisma.salesRepresentative.findUniqueOrThrow({
        where: { id: rep.id },
      });
      expect(linked.userId).toBe(owner.id);
    });

    it('recusa e-mail de outro representante, de conta removida ou desativada, e trocar sem tirar o acesso', async () => {
      const a = await newRep({ code: 'REPA-REP' });
      const b = await newRep({ code: 'REPB-REP' });
      await invite(a.id, 'a@rep.com');
      await expect(invite(b.id, 'a@rep.com')).rejects.toThrow(
        'já é o acesso ao portal de outro representante',
      );
      await expect(invite(a.id, 'outro@rep.com')).rejects.toThrow(
        'Tire o acesso antes',
      );

      const inactive = await ctx.factory.user({ isActive: false });
      await expect(invite(b.id, inactive.email)).rejects.toThrow('desativada');
      const removed = await ctx.factory.user();
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.user.update({
          where: { id: removed.id },
          data: { deletedAt: new Date() },
        }),
      );
      await expect(invite(b.id, removed.email)).rejects.toBeInstanceOf(
        ConflictException,
      );

      // com o portal, o e-mail é o login: o PATCH não troca
      await expect(
        as(() => referrals.updateRepresentative(a.id, { email: 'x@rep.com' })),
      ).rejects.toThrow('tire o acesso ao portal');
      await as(() =>
        referrals.updateRepresentative(a.id, {
          email: 'a@rep.com',
          notes: 'ok',
        }),
      );
    });

    it('tirar o acesso desliga a conta do representante; a plataforma editar a chave apaga o aviso', async () => {
      const rep = await newRep();
      await invite(rep.id, 'r@rep.com');
      await ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.salesRepresentative.update({
          where: { id: rep.id },
          data: { pixKeyChangedAt: new Date() },
        }),
      );

      // editar outra coisa (com a mesma chave) mantém o aviso
      const same = await as(() =>
        referrals.updateRepresentative(rep.id, {
          pixKey: 'joao@pix.com',
          notes: 'conferido',
        }),
      );
      expect(same.pixKeyChangedAt).not.toBeNull();
      const edited = await as(() =>
        referrals.updateRepresentative(rep.id, { pixKey: 'nova@pix.com' }),
      );
      expect(edited.pixKeyChangedAt).toBeNull();

      const removed = await as(() => referrals.removePortal(rep.id));
      expect(removed.portal).toBeNull();
      // a conta continua existindo (pode ser usada em outro lugar)
      expect(
        await ctx.prisma.user.findUnique({ where: { email: 'r@rep.com' } }),
      ).not.toBeNull();
      await expect(
        as(() => referrals.removePortal(rep.id)),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
