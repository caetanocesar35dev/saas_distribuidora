/**
 * Estoque baixo (decisão do usuário, 2026-12-18): o produto está baixo quando o estoque é igual ou
 * menor que o mínimo dele ou, sem mínimo próprio, o da loja. A mesma regra do backend
 * (`backend/src/stock/low-stock.service.ts`).
 */

/** O mínimo que vale para o produto. */
export function effectiveMinStock(minStock: number | null, storeThreshold: number): number {
  return minStock ?? storeThreshold;
}

export function isLowStock(stock: number, minStock: number | null, storeThreshold: number) {
  return stock <= effectiveMinStock(minStock, storeThreshold);
}

/** De onde vem o mínimo, para a tela explicar. */
export function minStockSource(minStock: number | null, storeThreshold: number | undefined) {
  if (minStock !== null) return `Mínimo deste produto: ${minStock.toLocaleString("pt-BR")}`;
  if (storeThreshold === undefined) return "Vale o mínimo da loja";
  return `Vale o mínimo da loja: ${storeThreshold.toLocaleString("pt-BR")}`;
}

/** Campo vazio = volta a valer o mínimo da loja (`null` na API). */
export function minStockBody(value: number | undefined): number | null {
  return value ?? null;
}
