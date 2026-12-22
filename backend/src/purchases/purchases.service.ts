import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockOrganizationLimits, planFitProblem } from '../account/plan-limits';
import { notifyPurchasePaid } from '../account/billing-notices';
import { PURCHASE_WITHDRAWAL_DAYS, TERMS_VERSION } from '../auth/terms';
import { paginate, pageArgs } from '../common/dto/pagination.dto';
import { MailService } from '../mail/mail.service';
import { PrismaTx } from '../prisma/prisma.extension';
import { PrismaService } from '../prisma/prisma.service';
import { confirmReferral, notifyReferrer } from '../referrals/referral-rewards';
import { formatCents, purchaseAmount } from './purchase-rules';
import { ListPurchasesQuery } from './purchases.dto';

const PLAN_REF = { select: { id: true, name: true } } as const;

const PURCHASE_SELECT = {
  id: true,
  organizationId: true,
  plan: PLAN_REF,
  fromPlan: PLAN_REF,
  amountInCents: true,
  status: true,
  requestedBy: { select: { id: true, name: true, email: true } },
  paidAt: true,
  canceledAt: true,
  termsAcceptedAt: true,
  termsVersion: true,
  createdAt: true,
} satisfies Prisma.PlanPurchaseSelect;

/**
 * Plano que a organização comprou: o da compra paga mais recente, enquanto ela continua isenta (se a
 * plataforma tirou a isenção, a compra não vale mais para calcular a diferença). Junto, quanto já pagou.
 */
async function purchasedPlanOf(tx: PrismaTx, organizationId: string) {
  const org = await tx.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { subscriptionStatus: true },
  });
  const paid = await tx.planPurchase.findMany({
    where: { organizationId, status: 'PAID' },
    select: {
      amountInCents: true,
      plan: { select: { id: true, name: true, purchasePriceInCents: true } },
    },
    orderBy: { paidAt: 'desc' },
  });
  if (org.subscriptionStatus !== 'EXEMPT' || paid.length === 0) {
    return { plan: null, paidInCents: 0, status: org.subscriptionStatus };
  }
  return {
    plan: paid[0].plan,
    paidInCents: paid.reduce((sum, p) => sum + p.amountInCents, 0),
    status: org.subscriptionStatus,
  };
}

/**
 * Compra do plano (decidido pelo usuário, 2026-11-27). Enquanto o Asaas não existe, o responsável
 * pela assinatura faz o pedido e paga pelo WhatsApp; a plataforma confirma o pagamento e a
 * organização vira isenta vitalícia com o plano comprado.
 */
@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Tela Assinatura: o plano comprado, o pedido esperando pagamento e as compras pagas. */
  async forOrganization(organizationId: string) {
    const purchased = await purchasedPlanOf(this.prisma, organizationId);
    const [pending, paid] = await Promise.all([
      this.prisma.planPurchase.findFirst({
        where: { organizationId, status: 'PENDING' },
        select: PURCHASE_SELECT,
      }),
      this.prisma.planPurchase.findMany({
        where: { organizationId, status: 'PAID' },
        select: PURCHASE_SELECT,
        orderBy: { paidAt: 'desc' },
      }),
    ]);
    return {
      /** null = não comprou (paga mensalidade, está em teste ou é isenta sem compra). */
      purchasedPlan: purchased.plan,
      /** Isenta sem compra (parceira): só o suporte muda o plano. */
      exemptWithoutPurchase: purchased.status === 'EXEMPT' && !purchased.plan,
      pending,
      paid,
    };
  }

  /**
   * Pede a compra do plano. O valor fica gravado no pedido: preço único do plano, ou a diferença
   * para o plano já comprado (preços de hoje). Um pedido novo cancela o que estava esperando.
   * Quem pede já aceitou os termos (o DTO exige `acceptTerms`): o pedido grava a data e a versão
   * em vigor, como prova do aceite das regras da compra (decidido pelo usuário, 2026-12-18).
   */
  async request(organizationId: string, userId: string, planId: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { id: planId },
      select: {
        id: true,
        name: true,
        purchasePriceInCents: true,
        maxStores: true,
        maxEmployees: true,
      },
    });
    if (!plan) throw new NotFoundException('Plano não encontrado.');

    const id = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'org-purchase:' + organizationId}))`;
      const purchased = await purchasedPlanOf(tx, organizationId);
      if (purchased.status === 'EXEMPT' && !purchased.plan) {
        throw new ForbiddenException(
          'Sua conta é isenta de mensalidade: para mudar de plano, fale com o suporte.',
        );
      }
      const result = purchaseAmount(
        plan,
        purchased.plan,
        purchased.paidInCents,
      );
      if ('problem' in result) throw new ConflictException(result.problem);

      // O plano comprado precisa caber no que a empresa já usa (lojas e funcionários).
      await lockOrganizationLimits(tx, organizationId);
      const problem = await planFitProblem(tx, organizationId, plan);
      if (problem) throw new ConflictException(problem);

      await tx.planPurchase.updateMany({
        where: { organizationId, status: 'PENDING' },
        data: { status: 'CANCELED', canceledAt: new Date() },
      });
      const created = await tx.planPurchase.create({
        data: {
          organizationId,
          planId: plan.id,
          fromPlanId: purchased.plan?.id ?? null,
          amountInCents: result.amountInCents,
          requestedById: userId,
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
        },
        select: { id: true },
      });
      return created.id;
    });
    return this.prisma.planPurchase.findUniqueOrThrow({
      where: { id },
      select: PURCHASE_SELECT,
    });
  }

  /** O próprio dono desiste do pedido que está esperando pagamento. */
  async cancelMine(organizationId: string, id: string) {
    const purchase = await this.prisma.planPurchase.findFirst({
      where: { id, organizationId },
      select: { status: true },
    });
    if (!purchase) throw new NotFoundException('Pedido não encontrado.');
    return this.cancel(id);
  }

  // ---- Plataforma -------------------------------------------------------------------------------

  async list(query: ListPurchasesQuery) {
    const where: Prisma.PlanPurchaseWhereInput = query.status
      ? { status: query.status }
      : {};
    const [data, total] = await Promise.all([
      this.prisma.planPurchase.findMany({
        where,
        select: {
          ...PURCHASE_SELECT,
          organization: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.planPurchase.count({ where }),
    ]);
    return paginate(data, total, query.page, query.limit);
  }

  /**
   * Pagamento confirmado: o pedido fica pago e a organização passa a ter o plano para sempre (isenta
   * vitalícia, sem mensalidade). Não confere os limites de novo: a plataforma decide.
   * É um pagamento, então confirma a indicação pendente (decidido pelo usuário, 2026-11-27): o
   * representante ganha a comissão de compra do plano. Uma só por indicação: se já foi confirmada
   * (assinou antes, ou é a compra da diferença), não faz nada.
   */
  async confirm(id: string) {
    const purchase = await this.prisma.planPurchase.findFirst({
      where: { id },
      select: {
        status: true,
        organizationId: true,
        amountInCents: true,
        plan: { select: { id: true, name: true } },
        fromPlan: { select: { name: true } },
      },
    });
    if (!purchase) throw new NotFoundException('Pedido não encontrado.');
    if (purchase.status !== 'PENDING')
      throw new ConflictException(
        'Só dá para confirmar um pedido que está esperando pagamento.',
      );

    const now = new Date();
    const confirmed = await this.prisma.$transaction(async (tx) => {
      // Só passa se ainda estiver esperando (dois cliques em "Pagamento recebido" ao mesmo tempo).
      const updated = await tx.planPurchase.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'PAID', paidAt: now },
      });
      if (updated.count === 0)
        throw new ConflictException(
          'Só dá para confirmar um pedido que está esperando pagamento.',
        );
      await tx.organization.update({
        where: { id: purchase.organizationId },
        data: {
          planId: purchase.plan.id,
          subscriptionStatus: 'EXEMPT',
          exemptUntil: null,
          exemptReason: `Comprou o plano ${purchase.plan.name} (${formatCents(purchase.amountInCents)} em ${now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })})`,
          pastDueSince: null,
        },
      });
      return confirmReferral(tx, purchase.organizationId, {
        id,
        planId: purchase.plan.id,
      });
    });
    if (confirmed)
      await notifyReferrer(
        this.prisma,
        this.mail,
        confirmed.referral.id,
        confirmed.grantedMonths,
      );
    await notifyPurchasePaid(this.prisma, this.mail, purchase.organizationId, {
      planName: purchase.plan.name,
      fromPlanName: purchase.fromPlan?.name ?? null,
      amountInCents: purchase.amountInCents,
      withdrawalDays: PURCHASE_WITHDRAWAL_DAYS,
    });
    return this.prisma.planPurchase.findUniqueOrThrow({
      where: { id },
      select: PURCHASE_SELECT,
    });
  }

  /** Cancela um pedido que ainda espera pagamento (pago não se cancela por aqui). */
  async cancel(id: string) {
    const purchase = await this.prisma.planPurchase.findFirst({
      where: { id },
      select: { status: true },
    });
    if (!purchase) throw new NotFoundException('Pedido não encontrado.');
    if (purchase.status !== 'PENDING')
      throw new ConflictException(
        'Só dá para cancelar um pedido que está esperando pagamento.',
      );
    return this.prisma.planPurchase.update({
      where: { id },
      data: { status: 'CANCELED', canceledAt: new Date() },
      select: PURCHASE_SELECT,
    });
  }
}
