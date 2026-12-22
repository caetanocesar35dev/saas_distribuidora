import { Logger } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import type { PaymentConfirmedInfo, PlanChangedInfo } from '../mail/templates';
import { PrismaTx } from '../prisma/prisma.extension';
import { formatCents } from '../purchases/purchase-rules';

/**
 * E-mails da assinatura para o responsável por ela (`Organization.ownerUserId`): pagamento
 * confirmado, plano alterado e assinatura cancelada (item 21 do a_fazer). Enquanto a cobrança
 * automática não existe, quem dispara são as ações manuais da plataforma e a troca de plano pelo
 * dono; na Fase 10, o webhook do Asaas chama as mesmas funções.
 *
 * Sempre DEPOIS da transação: o e-mail não volta atrás se a gravação falhar. E um erro aqui nunca
 * derruba a operação (o `MailService` já não lança; isto cobre a consulta).
 */

const logger = new Logger('BillingNotices');

interface Recipient {
  email: string;
  name: string;
  organizationName: string;
  /** A empresa da organização (1 CNPJ por assinatura), para o link da tela Assinatura. */
  companyId: string | null;
}

async function recipientOf(
  db: PrismaTx,
  organizationId: string,
): Promise<Recipient | null> {
  const org = await db.organization.findFirst({
    where: { id: organizationId },
    select: {
      name: true,
      owner: { select: { name: true, email: true, isActive: true } },
      companies: {
        where: { deletedAt: null },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        take: 1,
      },
    },
  });
  if (!org || !org.owner.isActive) return null;
  return {
    email: org.owner.email,
    name: org.owner.name,
    organizationName: org.name,
    companyId: org.companies[0]?.id ?? null,
  };
}

async function safely(what: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (error) {
    logger.error(`Falha ao avisar ${what}: ${(error as Error).message}`);
  }
}

/** A mensalidade foi paga (hoje: a plataforma pôs a assinatura em Ativa). */
export function notifySubscriptionPaid(
  db: PrismaTx,
  mail: MailService,
  organizationId: string,
) {
  return safely('o pagamento da assinatura', async () => {
    const to = await recipientOf(db, organizationId);
    const org = await db.organization.findFirst({
      where: { id: organizationId },
      select: { plan: { select: { name: true, priceInCents: true } } },
    });
    if (!to || !org) return;
    await mail.sendPaymentConfirmed(
      to.email,
      to.name,
      {
        organizationName: to.organizationName,
        planName: org.plan.name,
        amount: formatCents(org.plan.priceInCents),
        kind: 'subscription',
      },
      to.companyId,
    );
  });
}

/** A compra do sistema (ou a subida do plano comprado) foi paga. */
export function notifyPurchasePaid(
  db: PrismaTx,
  mail: MailService,
  organizationId: string,
  purchase: Pick<PaymentConfirmedInfo, 'planName' | 'fromPlanName'> & {
    amountInCents: number;
    withdrawalDays: number;
  },
) {
  return safely('o pagamento da compra', async () => {
    const to = await recipientOf(db, organizationId);
    if (!to) return;
    await mail.sendPaymentConfirmed(
      to.email,
      to.name,
      {
        organizationName: to.organizationName,
        planName: purchase.planName,
        fromPlanName: purchase.fromPlanName,
        amount: formatCents(purchase.amountInCents),
        kind: purchase.fromPlanName ? 'upgrade' : 'purchase',
        withdrawalDays: purchase.withdrawalDays,
      },
      to.companyId,
    );
  });
}

/** O plano mudou (pelo dono ou pela plataforma). Sem mensalidade quando a conta é isenta. */
export function notifyPlanChanged(
  db: PrismaTx,
  mail: MailService,
  organizationId: string,
  fromPlanName: string,
  changedBy: PlanChangedInfo['changedBy'],
) {
  return safely('a troca de plano', async () => {
    const to = await recipientOf(db, organizationId);
    const org = await db.organization.findFirst({
      where: { id: organizationId },
      select: {
        subscriptionStatus: true,
        plan: {
          select: {
            name: true,
            priceInCents: true,
            maxStores: true,
            maxEmployees: true,
          },
        },
      },
    });
    if (!to || !org) return;
    await mail.sendPlanChanged(
      to.email,
      to.name,
      {
        organizationName: to.organizationName,
        fromPlanName,
        toPlanName: org.plan.name,
        maxStores: org.plan.maxStores,
        maxEmployees: org.plan.maxEmployees,
        monthlyPrice:
          org.subscriptionStatus === 'EXEMPT' || org.plan.priceInCents === 0
            ? null
            : formatCents(org.plan.priceInCents),
        changedBy,
      },
      to.companyId,
    );
  });
}

/** A assinatura foi cancelada (hoje: a plataforma pôs a situação Cancelada). */
export function notifySubscriptionCanceled(
  db: PrismaTx,
  mail: MailService,
  organizationId: string,
) {
  return safely('o cancelamento da assinatura', async () => {
    const to = await recipientOf(db, organizationId);
    if (!to) return;
    await mail.sendSubscriptionCanceled(
      to.email,
      to.name,
      to.organizationName,
      to.companyId,
    );
  });
}
