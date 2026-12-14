import { BadRequestException } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { PrismaTx } from '../prisma/prisma.extension';
import {
  commissionFor,
  isValidReferralCode,
  normalizeReferralCode,
  REFERRAL_MAX_MONTHS,
  REFERRED_DISCOUNT_MONTHS,
  REFERRED_DISCOUNT_PERCENT,
  REFERRER_DISCOUNT_PERCENT,
  referrerMonthsToGrant,
  remainingMonths,
} from './referral-rules';

export type ReferralSource =
  | { kind: 'ORGANIZATION'; code: string; organizationId: string }
  | { kind: 'REPRESENTATIVE'; code: string; representativeId: string };

const NOT_FOUND = 'Código de indicação não encontrado.';

/** Acha quem é dono do código (cliente ou representante ativo). Código desconhecido → 400. */
export async function resolveReferralCode(
  db: PrismaTx,
  raw: string,
): Promise<ReferralSource> {
  const code = normalizeReferralCode(raw);
  if (!isValidReferralCode(code)) throw new BadRequestException(NOT_FOUND);
  const org = await db.organization.findFirst({
    where: { referralCode: code },
    select: { id: true },
  });
  if (org) return { kind: 'ORGANIZATION', code, organizationId: org.id };
  const rep = await db.salesRepresentative.findFirst({
    where: { code },
    select: { id: true },
  });
  if (rep) return { kind: 'REPRESENTATIVE', code, representativeId: rep.id };
  throw new BadRequestException(NOT_FOUND);
}

/**
 * O código já é de alguém (cliente ou representante, inclusive excluídos: o índice único vale para
 * todos). SQL direto porque a extensão esconderia os excluídos.
 */
export async function isReferralCodeTaken(
  db: PrismaTx,
  code: string,
  exceptRepresentativeId?: string,
): Promise<boolean> {
  const rows = await db.$queryRaw<{ found: number }[]>`
    SELECT 1 AS found FROM "tb_organizations" WHERE "referralCode" = ${code}
    UNION ALL
    SELECT 1 AS found FROM "tb_sales_representatives"
      WHERE "code" = ${code} AND "id" <> ${exceptRepresentativeId ?? ''}
    LIMIT 1`;
  return rows.length > 0;
}

/**
 * Cadastro com código: grava a indicação (pendente) e o desconto de quem se cadastrou, que já
 * aparece para ele e vale nas mensalidades depois do trial.
 */
export async function registerSignupReferral(
  tx: PrismaTx,
  referredOrganizationId: string,
  source: ReferralSource,
) {
  const referral = await tx.referral.create({
    data: {
      code: source.code,
      referredOrganizationId,
      ...(source.kind === 'ORGANIZATION'
        ? { referrerOrganizationId: source.organizationId }
        : { representativeId: source.representativeId }),
    },
  });
  await tx.subscriptionDiscount.create({
    data: {
      organizationId: referredOrganizationId,
      referralId: referral.id,
      reason: 'REFERRED',
      percent: REFERRED_DISCOUNT_PERCENT,
      months: REFERRED_DISCOUNT_MONTHS,
    },
  });
  return referral;
}

const COMMISSION_PLAN_SELECT = {
  id: true,
  priceInCents: true,
  subscriptionCommissionInCents: true,
  purchaseCommissionInCents: true,
} as const;

/**
 * O indicado pagou pela 1ª vez (a 1ª mensalidade ou a compra do sistema): a indicação pendente vira
 * confirmada e libera a recompensa de quem indicou. Cliente: desconto, até o limite acumulado.
 * Representante: a comissão fixa do plano (de assinatura, ou de compra quando vem `purchase`), a
 * pagar por Pix. Uma só por indicação: sem indicação pendente, não faz nada (chamar de novo é seguro).
 *
 * Hoje é chamado quando a plataforma muda a assinatura para ACTIVE ou confirma uma compra; na Fase
 * 10, pelo webhook do pagamento confirmado.
 */
export async function confirmReferral(
  tx: PrismaTx,
  referredOrganizationId: string,
  purchase?: { id: string; planId: string },
) {
  const referral = await tx.referral.findFirst({
    where: { referredOrganizationId, status: 'PENDING' },
    select: {
      id: true,
      referrerOrganizationId: true,
      representativeId: true,
      referredOrganization: {
        select: { plan: { select: COMMISSION_PLAN_SELECT } },
      },
    },
  });
  if (!referral) return null;

  // Na compra, a base é o plano comprado (pode não ser o plano atual da organização ainda).
  const plan = purchase
    ? await tx.plan.findUniqueOrThrow({
        where: { id: purchase.planId },
        select: COMMISSION_PLAN_SELECT,
      })
    : referral.referredOrganization.plan;
  let note: string | undefined;
  let grantedMonths = 0;

  if (referral.referrerOrganizationId) {
    const referrerId = referral.referrerOrganizationId;
    // Duas confirmações ao mesmo tempo não passam juntas do limite acumulado.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'referral-discounts:' + referrerId}))`;
    const current = await tx.subscriptionDiscount.findMany({
      where: { organizationId: referrerId },
      select: { months: true, monthsUsed: true },
    });
    const months = referrerMonthsToGrant(remainingMonths(current));
    grantedMonths = months;
    if (months > 0) {
      await tx.subscriptionDiscount.create({
        data: {
          organizationId: referrerId,
          referralId: referral.id,
          reason: 'REFERRER',
          percent: REFERRER_DISCOUNT_PERCENT,
          months,
        },
      });
    } else {
      note = `Quem indicou já tinha ${REFERRAL_MAX_MONTHS} meses de desconto acumulados (o limite).`;
    }
  }

  const confirmed = await tx.referral.update({
    where: { id: referral.id },
    data: {
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      confirmedPlanId: plan.id,
      confirmedPlanPriceInCents: plan.priceInCents,
      confirmedPurchaseId: purchase?.id ?? null,
      ...(referral.representativeId
        ? {
            commissionInCents: commissionFor(
              plan,
              purchase ? 'PURCHASE' : 'SUBSCRIPTION',
            ),
          }
        : {}),
      ...(note ? { note } : {}),
    },
  });
  // Meses dados ao cliente que indicou (0 = representante ou limite atingido): base do e-mail.
  return { referral: confirmed, grantedMonths };
}

/**
 * Depois da transação de `confirmReferral`: e-mail para o responsável pela assinatura de quem
 * indicou, quando ganhou meses de desconto (representante não tem e-mail aqui).
 */
export async function notifyReferrer(
  db: PrismaTx,
  mail: MailService,
  referralId: string,
  grantedMonths: number,
) {
  if (grantedMonths <= 0) return;
  const referral = await db.referral.findFirst({
    where: { id: referralId },
    select: {
      referredOrganization: { select: { name: true } },
      referrerOrganization: {
        select: { owner: { select: { name: true, email: true } } },
      },
    },
  });
  const owner = referral?.referrerOrganization?.owner;
  if (!referral || !owner) return;
  await mail.sendReferralReward(
    owner.email,
    owner.name,
    referral.referredOrganization.name,
    grantedMonths,
    REFERRER_DISCOUNT_PERCENT,
  );
}
