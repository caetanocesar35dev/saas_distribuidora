import type { CartLine } from "@/app/loja/[storeId]/pdv/cart";
import type { Quote, QuoteDisplayStatus } from "@/lib/api/types";
import { todayString } from "@/lib/format";

/**
 * Orçamentos (decisão do usuário, 2026-12-22): Aberto, Vencido (o aberto que passou da validade,
 * não é gravado), Recusado e Virou venda. Validade padrão de 7 dias.
 */
export const QUOTE_STATUS_LABEL: Record<QuoteDisplayStatus, string> = {
  OPEN: "Aberto",
  EXPIRED: "Vencido",
  REJECTED: "Recusado",
  CONVERTED: "Virou venda",
};

export const QUOTE_STATUS_VARIANT: Record<
  QuoteDisplayStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  OPEN: "default",
  EXPIRED: "outline",
  REJECTED: "destructive",
  CONVERTED: "secondary",
};

export const DEFAULT_QUOTE_DAYS = 7;

/** "AAAA-MM-DD" daqui a `days` dias, no fuso da loja. */
export function dayFromToday(days: number, now = new Date()): string {
  return todayString(new Date(now.getTime() + days * 86_400_000));
}

/** O dia (AAAA-MM-DD) da validade gravada (o fim do dia no fuso da loja). */
export function quoteDay(validUntil: string): string {
  return todayString(new Date(validUntil));
}

/** Data da validade digitada: vazia ou antes de hoje não vale. */
export function quoteDayError(day: string, now = new Date()): string | null {
  if (!day) return "Informe até quando o orçamento vale.";
  if (day < todayString(now)) return "A validade não pode ser antes de hoje.";
  return null;
}

/** Quem pediu: o cliente cadastrado ou o nome digitado. */
export function quoteClientName(quote: Pick<Quote, "customer" | "contactName">): string | null {
  return quote.customer?.name ?? quote.contactName ?? null;
}

/** Telefone para o WhatsApp: o do cliente cadastrado ou o digitado. */
export function quoteClientPhone(quote: Pick<Quote, "customer" | "contactPhone">): string | null {
  return quote.customer?.phone ?? quote.contactPhone ?? null;
}

/** O orçamento ainda pode virar venda, ser alterado ou recusado. */
export const quoteIsOpen = (quote: Pick<Quote, "status">) => quote.status === "OPEN";

/** Produto que não está mais à venda na loja (pausado ou excluído). */
function unavailable(item: Quote["items"][number]): boolean {
  const sp = item.storeProduct;
  return !sp.isActive || !!sp.deletedAt || !!sp.product.deletedAt;
}

/**
 * Carrinho montado a partir do orçamento (para virar venda ou para editar). `promisedPrices`:
 * dentro da validade, o carrinho mostra o preço do orçamento, que é o que o backend cobra. Produto
 * que saiu de venda fica de fora (`missing`). A embalagem só continua se o produto ainda tiver o
 * mesmo tamanho de embalagem; senão, tudo vira unidades.
 */
export function quoteCart(
  quote: Quote,
  { promisedPrices }: { promisedPrices: boolean },
): { lines: CartLine[]; missing: string[] } {
  const lines: CartLine[] = [];
  const missing: string[] = [];
  for (const item of quote.items) {
    if (unavailable(item)) {
      missing.push(item.storeProduct.product.name);
      continue;
    }
    const storeProduct = {
      ...item.storeProduct,
      ...(promisedPrices ? { price: item.price, packPrice: item.packPrice } : {}),
    };
    const samePack =
      item.packs > 0 &&
      item.packSize !== null &&
      item.packSize === item.storeProduct.product.packQuantity;
    lines.push({
      item: storeProduct,
      quantity: samePack ? item.quantity - item.packs * item.packSize! : item.quantity,
      packs: samePack ? item.packs : 0,
    });
  }
  return { lines, missing };
}

/** Vencido: produtos cujo preço de hoje é diferente do prometido (a venda sai com o de hoje). */
export function quotePriceChanges(
  quote: Quote,
): { name: string; promised: number; current: number }[] {
  return quote.items
    .filter((i) => !unavailable(i) && i.storeProduct.price !== i.price)
    .map((i) => ({
      name: i.storeProduct.product.name,
      promised: i.price,
      current: i.storeProduct.price,
    }));
}
