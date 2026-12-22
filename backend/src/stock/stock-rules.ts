import { StockMovementType } from '@prisma/client';
import { roundUnitCost } from '../common/utils/money';
import { PrismaTx } from '../prisma/prisma.extension';

/**
 * Custo no destino de uma transferência (decidido pelo usuário, 2026-12-18): a loja guarda um custo
 * só por produto, então ele vira a **média ponderada** do que já tinha com o que chegou. Cada unidade
 * mantém o custo que teve de verdade: 10 a R$ 5 + 10 a R$ 4 = 20 a R$ 4,50 (vendidas as 20, o custo
 * total dá os R$ 90 certos). Sem estoque no destino, vale o custo da origem.
 */
export function weightedCost(
  currentStock: number,
  currentCost: number,
  incoming: number,
  incomingCost: number,
): number {
  const stock = Math.max(currentStock, 0);
  if (stock + incoming <= 0) return roundUnitCost(incomingCost);
  return roundUnitCost(
    (stock * currentCost + incoming * incomingCost) / (stock + incoming),
  );
}

export interface StockMovementInput {
  storeId: string;
  storeProductId: string;
  type: StockMovementType;
  /** Com sinal: positivo entra na loja, negativo sai. */
  quantity: number;
  stockAfter: number;
  costPrice: number;
  reason?: string | null;
  transferId?: string | null;
}

/**
 * Grava a movimentação de estoque do produto. Chame na MESMA transação que mudou o estoque: é o
 * registro de quem mexeu, quanto e por quê (entrada, ajuste com motivo, transferência).
 */
export function recordStockMovement(tx: PrismaTx, input: StockMovementInput) {
  return tx.stockMovement.create({
    data: {
      storeId: input.storeId,
      storeProductId: input.storeProductId,
      type: input.type,
      quantity: input.quantity,
      stockAfter: input.stockAfter,
      costPrice: roundUnitCost(input.costPrice),
      reason: input.reason ?? null,
      transferId: input.transferId ?? null,
    },
  });
}
