import type { PlatformPlan } from "@/lib/api/types";

/**
 * Plataforma › Comissões (decidido pelo usuário, 2026-11-27): a comissão do representante é um valor
 * fixo por plano, um para quando o indicado assina e outro para quando ele compra o sistema.
 */

/** Planos que entram na tela: os pagos (o gratuito, do teste, nunca é pago), do mais barato ao mais caro. */
export function commissionPlans(plans: PlatformPlan[]): PlatformPlan[] {
  return plans.filter((p) => p.priceInCents > 0).sort((a, b) => a.priceInCents - b.priceInCents);
}

/** Reais digitados (MoneyInput) para centavos; vazio vale 0 (não paga comissão). */
export function reaisToCents(value: number | undefined): number {
  return value === undefined ? 0 : Math.round(value * 100);
}

/**
 * Quanto a comissão representa do que o indicado paga, para ajudar a decidir o valor: "50%" da
 * mensalidade, "1,4%" da compra. null quando não há base (plano não vendido) ou a comissão é zero.
 */
export function commissionShare(commissionInCents: number, baseInCents: number | null): string | null {
  if (!baseInCents || baseInCents <= 0 || commissionInCents <= 0) return null;
  const percent = (commissionInCents / baseInCents) * 100;
  return `${percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/** O que mudou na linha do plano: só os campos alterados vão para a API (null = nada a salvar). */
export function commissionChanges(
  plan: Pick<PlatformPlan, "subscriptionCommissionInCents" | "purchaseCommissionInCents">,
  subscriptionInCents: number,
  purchaseInCents: number,
): { subscriptionCommissionInCents?: number; purchaseCommissionInCents?: number } | null {
  const body: { subscriptionCommissionInCents?: number; purchaseCommissionInCents?: number } = {};
  if (subscriptionInCents !== plan.subscriptionCommissionInCents)
    body.subscriptionCommissionInCents = subscriptionInCents;
  if (purchaseInCents !== plan.purchaseCommissionInCents)
    body.purchaseCommissionInCents = purchaseInCents;
  return Object.keys(body).length ? body : null;
}
