import { EmployeeAdvanceKind } from '@prisma/client';
import { fromCents, toCents } from '../common/utils/money';

/**
 * Vales e empréstimos ao funcionário (pedido do usuário, 2026-12-09), sem banco. Não são despesa: o
 * custo da pessoa continua sendo o salário. O saldo devedor é o que saiu (vale e empréstimo) menos o
 * que voltou (desconto no salário e devolução em dinheiro), e nunca fica negativo.
 */

/** Tipos que aumentam a dívida da pessoa. */
export const DEBT_KINDS: EmployeeAdvanceKind[] = ['ADVANCE', 'LOAN'];

export const isDebt = (kind: EmployeeAdvanceKind) => DEBT_KINDS.includes(kind);

/** Saldo devedor: positivo = a pessoa deve. */
export function advanceBalance(
  rows: { kind: EmployeeAdvanceKind; amount: number }[],
): number {
  const cents = rows.reduce(
    (sum, row) => sum + (isDebt(row.kind) ? 1 : -1) * toCents(row.amount),
    0,
  );
  return fromCents(cents);
}

/** Texto no caixa: sem o nome da pessoa, porque o atendente vê os movimentos do caixa. */
export const CASH_TEXT = {
  out: 'Vale de funcionário',
  outCanceled: 'Cancelamento de vale',
  in: 'Devolução de vale',
  inCanceled: 'Cancelamento de devolução de vale',
};

/**
 * Movimento de caixa ao lançar (ou reativar) e ao cancelar: o vale sai da gaveta e a devolução
 * entra. Desconto no salário nunca passa pelo caixa.
 */
export function cashMovementFor(
  kind: EmployeeAdvanceKind,
  action: 'create' | 'cancel',
): { type: 'IN' | 'OUT'; description: string } | null {
  if (kind === 'SALARY_DEDUCTION') return null;
  const debt = isDebt(kind);
  if (action === 'create')
    return debt
      ? { type: 'OUT', description: CASH_TEXT.out }
      : { type: 'IN', description: CASH_TEXT.in };
  return debt
    ? { type: 'IN', description: CASH_TEXT.outCanceled }
    : { type: 'OUT', description: CASH_TEXT.inCanceled };
}
