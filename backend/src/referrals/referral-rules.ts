import { randomInt } from 'node:crypto';

/**
 * Regras do programa de indicação (decisão do usuário, 2026-10-30):
 *  - quem se cadastra com um código ganha REFERRAL_DISCOUNT_PERCENT de desconto por
 *    REFERRAL_DISCOUNT_MONTHS meses depois do trial;
 *  - o cliente que indicou ganha o mesmo desconto, mas só quando o indicado paga pela 1ª vez (a 1ª
 *    mensalidade ou a compra do sistema); os descontos se acumulam (um período depois do outro) até
 *    REFERRAL_MAX_MONTHS meses a usar;
 *  - o representante (não usa o sistema) ganha uma comissão em dinheiro, uma vez, também só quando o
 *    indicado paga: o valor fixo do plano (decidido pelo usuário, 2026-11-27), um para assinatura e
 *    outro para compra (`commissionFor`), editados em Plataforma › Comissões. Ele acompanha as
 *    indicações e mantém a chave Pix no portal do representante (`representative-portal.service.ts`).
 */
export const REFERRAL_DISCOUNT_PERCENT = 20;
export const REFERRAL_DISCOUNT_MONTHS = 2;
export const REFERRAL_MAX_MONTHS = 12;

/** Letras e números sem os que se confundem (0/O, 1/I/L). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const REFERRAL_CODE_REGEX = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
export const REFERRAL_CODE_MESSAGE =
  'O código deve ter de 4 a 20 letras ou números (pode ter hífen, ex.: JOAO-REP).';

/** Maiúsculas, sem espaços nem acentos. */
export function normalizeReferralCode(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function isValidReferralCode(code: string): boolean {
  return (
    code.length >= 4 && code.length <= 20 && REFERRAL_CODE_REGEX.test(code)
  );
}

/** Código no formato PREFIXO-XXX, com o começo do nome (ex.: "Distribuidora Zé" → "DISTRI-7K2"). */
export function buildReferralCode(name: string): string {
  const letters = normalizeReferralCode(name).replace(/[^A-Z0-9]/g, '');
  const prefix = (letters.slice(0, 6) || 'INDICA').padEnd(4, 'X');
  let suffix = '';
  for (let i = 0; i < 3; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${suffix}`;
}

/** Meses de desconto que ainda faltam usar. */
export function remainingMonths(
  discounts: { months: number; monthsUsed: number }[],
): number {
  return discounts.reduce(
    (sum, d) => sum + Math.max(0, d.months - d.monthsUsed),
    0,
  );
}

/** Quantos meses o cliente que indicou ganha agora, sem passar do limite acumulado. */
export function referrerMonthsToGrant(currentRemaining: number): number {
  return Math.max(
    0,
    Math.min(REFERRAL_DISCOUNT_MONTHS, REFERRAL_MAX_MONTHS - currentRemaining),
  );
}

/**
 * Totais das indicações de um representante: cadastradas (sem as canceladas), confirmadas, comissão
 * a pagar e já paga. Usado na plataforma e no portal do representante.
 */
export function referralTotals(
  referrals: {
    status: string;
    commissionInCents: number | null;
    commissionPaidAt: Date | null;
  }[],
) {
  let toPayInCents = 0;
  let paidInCents = 0;
  for (const r of referrals) {
    if (r.status !== 'CONFIRMED' || r.commissionInCents === null) continue;
    if (r.commissionPaidAt) paidInCents += r.commissionInCents;
    else toPayInCents += r.commissionInCents;
  }
  return {
    referrals: referrals.filter((r) => r.status !== 'CANCELED').length,
    confirmed: referrals.filter((r) => r.status === 'CONFIRMED').length,
    toPayInCents,
    paidInCents,
  };
}

/** Fim da chave Pix (4 últimos caracteres), para avisar da troca sem mostrar a chave inteira. */
export function pixKeyEnding(pixKey: string): string {
  return pixKey.trim().slice(-4);
}

/** Comissão do representante em centavos: o valor fixo do plano, conforme o indicado assinou ou comprou. */
export function commissionFor(
  plan: {
    subscriptionCommissionInCents: number;
    purchaseCommissionInCents: number;
  },
  via: 'SUBSCRIPTION' | 'PURCHASE',
): number {
  return via === 'PURCHASE'
    ? plan.purchaseCommissionInCents
    : plan.subscriptionCommissionInCents;
}
