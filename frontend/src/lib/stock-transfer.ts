import type { StockTransferBody, StoreProduct } from "@/lib/api/types";
import { formatInt } from "@/lib/format";

/** Produto na lista da transferência: unidades avulsas e embalagens (fardos), como no PDV. */
export interface TransferLine {
  item: StoreProduct;
  units: number;
  packs: number;
}

/** Cascos vazios mandados sozinhos, por tipo. */
export interface EmptyBottleLine {
  bottleTypeId: string;
  name: string;
  /** Estoque de cascos da loja de origem. */
  available: number;
  quantity: number;
}

/** Total em unidades da linha (o estoque é em unidades). */
export function lineUnits(line: TransferLine): number {
  return line.units + line.packs * line.item.product.packQuantity;
}

/** Soma um produto (unidade ou embalagem) à lista; se já está nela, soma na mesma linha. */
export function addToTransfer(
  lines: TransferLine[],
  item: StoreProduct,
  kind: "unit" | "pack",
): TransferLine[] {
  const existing = lines.find((l) => l.item.id === item.id);
  const add = (l: TransferLine) =>
    kind === "pack" ? { ...l, packs: l.packs + 1 } : { ...l, units: l.units + 1 };
  if (existing) return lines.map((l) => (l === existing ? add(l) : l));
  return [...lines, add({ item, units: 0, packs: 0 })];
}

/**
 * O que impede transferir, em texto para a tela (vazio = pode). O backend confere de novo: o estoque
 * pode mudar entre abrir a tela e confirmar.
 */
export function transferProblems(
  toStoreId: string | undefined,
  lines: TransferLine[],
  bottles: EmptyBottleLine[],
): string[] {
  const problems: string[] = [];
  if (!toStoreId) problems.push("Escolha a loja de destino.");
  const sending = bottles.filter((b) => b.quantity > 0);
  if (lines.length === 0 && sending.length === 0)
    problems.push("Adicione pelo menos um produto ou casco vazio.");
  for (const line of lines) {
    const units = lineUnits(line);
    if (units <= 0) problems.push(`Informe a quantidade de ${line.item.product.name}.`);
    else if (units > line.item.stock)
      problems.push(
        `${line.item.product.name}: a loja tem ${formatInt(line.item.stock)} e você pôs ${formatInt(units)}.`,
      );
  }
  for (const b of sending)
    if (b.quantity > b.available)
      problems.push(
        `Cascos vazios de ${b.name}: a loja tem ${formatInt(Math.max(b.available, 0))} e você pôs ${formatInt(b.quantity)}.`,
      );
  return problems;
}

/** Corpo da API: só os ids e as quantidades (nunca custo nem preço). */
export function toTransferBody(
  toStoreId: string,
  lines: TransferLine[],
  bottles: EmptyBottleLine[],
  note: string,
): StockTransferBody {
  const sending = bottles.filter((b) => b.quantity > 0);
  return {
    toStoreId,
    ...(lines.length > 0
      ? {
          items: lines.map((l) => ({
            storeProductId: l.item.id,
            quantity: l.units,
            ...(l.packs > 0 ? { packs: l.packs } : {}),
          })),
        }
      : {}),
    ...(sending.length > 0
      ? { bottles: sending.map((b) => ({ bottleTypeId: b.bottleTypeId, quantity: b.quantity })) }
      : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  };
}

/** Resumo para a confirmação: "3 produtos (40 unidades) e 12 cascos vazios". */
export function transferSummary(lines: TransferLine[], bottles: EmptyBottleLine[]): string {
  const units = lines.reduce((sum, l) => sum + lineUnits(l), 0);
  const empty = bottles.reduce((sum, b) => sum + b.quantity, 0);
  const parts: string[] = [];
  if (lines.length > 0)
    parts.push(
      `${lines.length} ${lines.length === 1 ? "produto" : "produtos"} (${formatInt(units)} ${units === 1 ? "unidade" : "unidades"})`,
    );
  if (empty > 0) parts.push(`${formatInt(empty)} ${empty === 1 ? "casco vazio" : "cascos vazios"}`);
  return parts.join(" e ");
}

/** Cascos que vão dentro dos produtos cheios, por tipo de vasilhame (só para mostrar). */
export function fullBottlesOf(lines: TransferLine[]): { name: string; quantity: number }[] {
  const byType = new Map<string, { name: string; quantity: number }>();
  for (const line of lines) {
    const type = line.item.product.bottleType;
    if (!type) continue;
    const current = byType.get(type.id) ?? { name: type.name, quantity: 0 };
    byType.set(type.id, { ...current, quantity: current.quantity + lineUnits(line) });
  }
  return [...byType.values()].filter((b) => b.quantity > 0);
}
