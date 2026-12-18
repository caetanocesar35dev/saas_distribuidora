/**
 * Comprar o sistema em vez de assinar (decidido pelo usuário, 2026-11-27). O plano comprado vale para
 * sempre; para subir depois, paga-se só a diferença pelos preços de HOJE: preço único do plano novo −
 * preço único do plano comprado. Não existe descer de plano nem reembolso.
 */

export interface PurchasablePlan {
  id: string;
  name: string;
  purchasePriceInCents: number | null;
}

/**
 * Quanto custa comprar `target` para quem já comprou `current` (null = nunca comprou). Devolve o valor
 * em centavos ou o motivo de não poder comprar. `paidInCents` (o total já pago) só entra quando o
 * plano comprado deixou de ser vendido e não tem mais preço de hoje.
 */
export function purchaseAmount(
  target: PurchasablePlan,
  current: PurchasablePlan | null,
  paidInCents = 0,
): { amountInCents: number } | { problem: string } {
  if (!target.purchasePriceInCents || target.purchasePriceInCents <= 0)
    return { problem: `O plano ${target.name} não está à venda para compra.` };
  if (!current) return { amountInCents: target.purchasePriceInCents };
  if (current.id === target.id)
    return { problem: `Você já comprou o plano ${target.name}.` };
  const base = current.purchasePriceInCents ?? paidInCents;
  const amountInCents = target.purchasePriceInCents - base;
  if (amountInCents <= 0)
    return {
      problem: `Você já comprou o plano ${current.name}. Para subir, escolha um plano maior (não existe descer de plano na compra).`,
    };
  return { amountInCents };
}

/** "R$ 3.564,00" (o texto do motivo da isenção mostra o valor pago). */
export function formatCents(cents: number): string {
  const [int, dec] = (cents / 100).toFixed(2).split('.');
  return `R$ ${int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec}`;
}
