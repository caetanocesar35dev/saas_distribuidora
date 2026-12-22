import type { Plan } from "@/lib/api/types";
import { formatCents, formatDateTime, formatDayString } from "@/lib/format";

type PurchasablePlan = Pick<Plan, "id" | "name" | "purchasePriceInCents">;

/**
 * Comprar o plano (decidido pelo usuário, 2026-11-27): sem compra, paga o preço único; quem já
 * comprou paga só a diferença pelos preços de hoje para um plano mais caro. Mesma conta do backend
 * (que confere de novo). Devolve o valor, ou o motivo de não poder comprar.
 */
export function purchaseOffer(
  plan: PurchasablePlan,
  purchased: PurchasablePlan | null,
): { amountInCents: number; isUpgrade: boolean } | { problem: string } {
  if (!plan.purchasePriceInCents || plan.purchasePriceInCents <= 0) {
    return { problem: "Não está à venda para compra." };
  }
  if (!purchased) return { amountInCents: plan.purchasePriceInCents, isUpgrade: false };
  if (purchased.id === plan.id) return { problem: "É o plano que você comprou." };
  const amountInCents = plan.purchasePriceInCents - (purchased.purchasePriceInCents ?? 0);
  if (amountInCents <= 0) return { problem: "Na compra não existe descer de plano." };
  return { amountInCents, isUpgrade: true };
}

/** Planos à venda para compra, do mais barato ao mais caro. */
export function purchasablePlans<T extends PurchasablePlan>(plans: T[]): T[] {
  return plans
    .filter((p) => (p.purchasePriceInCents ?? 0) > 0)
    .sort((a, b) => (a.purchasePriceInCents ?? 0) - (b.purchasePriceInCents ?? 0));
}

/** Mensagem já escrita no WhatsApp para pagar o pedido. */
export function purchaseWhatsappMessage(
  organizationName: string,
  planName: string,
  amountInCents: number,
  isUpgrade: boolean,
): string {
  const what = isUpgrade
    ? `subir para o plano ${planName} pagando a diferença`
    : `comprar o plano ${planName}`;
  return `Olá! Fiz o pedido para ${what} (${formatCents(amountInCents)}) no Minha Distribuidora Online. Empresa: ${organizationName}. Como faço o pagamento?`;
}

/**
 * Aceite dos termos gravado no pedido de compra (decidido pelo usuário, 2026-12-18), para a
 * plataforma conferir. Pedido de antes da regra não tem aceite.
 */
export function purchaseTermsLabel(p: {
  termsAcceptedAt: string | null;
  termsVersion: string | null;
}): string {
  if (!p.termsAcceptedAt) return "Sem aceite dos termos (pedido de antes da regra)";
  const version = p.termsVersion ? ` (versão de ${formatDayString(p.termsVersion)})` : "";
  return `Aceitou os termos${version} em ${formatDateTime(p.termsAcceptedAt)}`;
}
