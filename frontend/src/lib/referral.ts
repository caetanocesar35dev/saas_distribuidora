import type { DiscountReason, ReferralRules, ReferralStatus } from "@/lib/api/types";

/** Programa de indicação (decisão do usuário, 2026-10-30). Regras no backend: `referral-rules.ts`. */

export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = {
  PENDING: "Aguardando o 1º pagamento",
  CONFIRMED: "Confirmada",
  CANCELED: "Cancelada",
};

export const DISCOUNT_REASON_LABEL: Record<DiscountReason, string> = {
  REFERRED: "Você foi indicado",
  REFERRER: "Você indicou",
};

/** Maiúsculas, sem espaços nem acentos (o mesmo que o backend faz). */
export function normalizeReferralCode(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, "")
    .toUpperCase();
}

/** Link de cadastro que já preenche o código. `via` marca a resposta de como conheceu o sistema. */
export function referralLink(origin: string, code: string, via?: string): string {
  const link = `${origin.replace(/\/$/, "")}/cadastro?ref=${encodeURIComponent(code)}`;
  return via ? `${link}&via=${encodeURIComponent(via)}` : link;
}

/** "na primeira mensalidade" ou "nas 2 primeiras mensalidades". */
export function firstPaymentsText(months: number): string {
  return months === 1 ? "na primeira mensalidade" : `nas ${months} primeiras mensalidades`;
}

/** O que ganha quem se cadastra com código: "30% de desconto na primeira mensalidade". */
export function referredDiscountText(rules: ReferralRules): string {
  return `${rules.referredPercent}% de desconto ${firstPaymentsText(rules.referredMonths)}`;
}

/** O que ganha quem indicou, por indicação paga: "30% de desconto em 1 mensalidade". */
export function referrerDiscountText(rules: ReferralRules): string {
  const n = rules.referrerMonths;
  return `${rules.referrerPercent}% de desconto em ${n} ${n === 1 ? "mensalidade" : "mensalidades"}`;
}

/** Mensagem pronta para mandar no WhatsApp. */
export function referralMessage(link: string, code: string, rules: ReferralRules): string {
  return (
    `Uso este sistema na minha distribuidora para controlar vendas, caixa, estoque, fiado e vasilhames. ` +
    `Cadastre-se pelo link e ganhe ${referredDiscountText(rules)} depois do teste grátis: ` +
    `${link} (código ${code}).`
  );
}

export const whatsappShareUrl = (message: string) =>
  `https://wa.me/?text=${encodeURIComponent(message)}`;

/**
 * Meses a usar, na ordem em que vêm, juntando os do mesmo percentual: "2 meses com 20% de desconto"
 * ou "1 mês com 30% e 2 meses com 20% de desconto" (null quando não há meses a usar).
 */
export function discountText(discounts: { remaining: number; percent: number }[]): string | null {
  const groups: { percent: number; months: number }[] = [];
  for (const d of discounts) {
    if (d.remaining <= 0) continue;
    const group = groups.find((g) => g.percent === d.percent);
    if (group) group.months += d.remaining;
    else groups.push({ percent: d.percent, months: d.remaining });
  }
  if (groups.length === 0) return null;
  const parts = groups.map(
    (g) => `${g.months} ${g.months === 1 ? "mês" : "meses"} com ${g.percent}%`,
  );
  const last = parts.pop()!;
  return `${parts.length ? `${parts.join(", ")} e ${last}` : last} de desconto`;
}
