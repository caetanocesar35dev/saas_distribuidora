import type { EmployeeAdvanceKind } from "@/lib/api/types";

/**
 * Vales e empréstimos ao funcionário (pedido do usuário, 2026-12-09). Não são despesa: o custo da
 * pessoa continua sendo o salário. Vale e empréstimo aumentam o que a pessoa deve; o desconto no
 * salário e a devolução em dinheiro baixam. A devolução é anotada à mão.
 */

export const ADVANCE_KIND_LABEL: Record<EmployeeAdvanceKind, string> = {
  ADVANCE: "Vale",
  LOAN: "Empréstimo",
  SALARY_DEDUCTION: "Descontado no salário",
  CASH_RETURN: "Devolveu em dinheiro",
};

export const ADVANCE_DONE: Record<EmployeeAdvanceKind, string> = {
  ADVANCE: "Vale lançado.",
  LOAN: "Empréstimo lançado.",
  SALARY_DEDUCTION: "Desconto lançado.",
  CASH_RETURN: "Devolução lançada.",
};

export const ADVANCE_KIND_OPTIONS: { value: EmployeeAdvanceKind; label: string }[] = (
  ["ADVANCE", "LOAN", "SALARY_DEDUCTION", "CASH_RETURN"] as const
).map((value) => ({ value, label: ADVANCE_KIND_LABEL[value] }));

/** Vale e empréstimo: a pessoa passa a dever. */
export function isDebt(kind: EmployeeAdvanceKind): boolean {
  return kind === "ADVANCE" || kind === "LOAN";
}

/** Texto da opção de caixa; o desconto no salário não passa pelo caixa (null). */
export function cashOptionLabel(kind: EmployeeAdvanceKind): string | null {
  if (kind === "SALARY_DEDUCTION") return null;
  return isDebt(kind) ? "Saiu do dinheiro do caixa" : "Entrou no caixa";
}

/** Valor com sinal, do ponto de vista da dívida: "+ R$ 100,00" (deve mais) ou "− R$ 50,00". */
export function signedAmount(kind: EmployeeAdvanceKind, formatted: string): string {
  return `${isDebt(kind) ? "+" : "−"} ${formatted}`;
}

/** O que impede de lançar, ou null. A baixa não pode passar do que a pessoa deve. */
export function advanceError(
  kind: EmployeeAdvanceKind,
  amount: number | undefined,
  balance: number,
): string | null {
  if (!amount || amount <= 0) return "Informe o valor.";
  if (isDebt(kind)) return null;
  if (balance <= 0) return "Esta pessoa não deve nada.";
  if (Math.round(amount * 100) > Math.round(balance * 100))
    return "O valor passa do que a pessoa deve.";
  return null;
}
