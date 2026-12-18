import { EmployeePayType, ExpenseKind } from '@prisma/client';
import { fromCents, toCents } from '../common/utils/money';
import { addMonths } from '../common/utils/month';

/**
 * Contas das despesas do mês (decidido pelo usuário, 2026-12-02), sem banco:
 *  - um valor vale A PARTIR do mês dele até o próximo valor (repete até mudar); 0 = deixou de existir;
 *  - custo de funcionário pode ser R$ ou % do salário dele naquele mês;
 *  - cada valor pesa numa loja ou na empresa (`storeId` null: funcionário de mais de uma loja);
 *  - quem saiu da equipe conta até o mês da saída, inclusive.
 * Meses como "YYYY-MM" (comparam como texto).
 */

export interface ValueRow {
  id: string;
  month: string;
  amount: number;
  percent: number | null;
  storeId: string | null;
}

export interface ExpenseRow {
  id: string;
  kind: ExpenseKind;
  name: string;
  values: ValueRow[];
}

/** Uma despesa como aparece num mês. */
export interface ExpenseLine {
  id: string;
  kind: ExpenseKind;
  name: string;
  /** Registro do valor que vale neste mês (para o histórico de alterações). */
  valueId: string;
  /** Mês em que esse valor foi informado: menor que o mês visto = repetido. */
  since: string;
  /** Valor em reais neste mês. */
  amount: number;
  /** % do salário, quando o custo é informado assim. */
  percent: number | null;
  /** Próximo mês com outro valor já informado (null = vale até mudar). */
  nextChange: string | null;
  /** Encerrada neste mês (valor 0 informado no próprio mês). */
  ended: boolean;
  /**
   * Pagamento só deste mês (13º pago, bônus): não valia no mês anterior e volta a 0 no seguinte. Os
   * outros são custos fixos, que repetem até mudar.
   */
  oneOff: boolean;
}

const byMonth = (a: ValueRow, b: ValueRow) => a.month.localeCompare(b.month);

/** O valor que vale no mês: o mais recente informado até ele. */
export function effectiveValue(
  values: ValueRow[],
  month: string,
): ValueRow | null {
  return (
    [...values]
      .sort(byMonth)
      .reverse()
      .find((v) => v.month <= month) ?? null
  );
}

/** Valor em reais: direto, ou a porcentagem do salário. */
export function valueInReais(
  value: Pick<ValueRow, 'amount' | 'percent'>,
  salary: number,
): number {
  if (value.percent === null) return value.amount;
  return fromCents(Math.round((toCents(salary) * value.percent) / 100));
}

const isZero = (value: Pick<ValueRow, 'amount' | 'percent'>) =>
  value.percent === null ? toCents(value.amount) === 0 : value.percent === 0;

/**
 * A despesa no mês, ou null quando não aparece: ainda não começou, ou já tinha acabado em um mês
 * anterior. A que acaba neste mês aparece (para dar para desfazer).
 */
export function lineOf(
  expense: ExpenseRow,
  month: string,
  salary = 0,
): ExpenseLine | null {
  const value = effectiveValue(expense.values, month);
  if (!value) return null;
  const zero = isZero(value);
  if (zero && value.month < month) return null;
  const sorted = [...expense.values].sort(byMonth);
  const next = sorted.find((v) => v.month > month);
  const before = effectiveValue(sorted, addMonths(month, -1));
  return {
    id: expense.id,
    kind: expense.kind,
    name: expense.name,
    valueId: value.id,
    since: value.month,
    amount: valueInReais(value, salary),
    percent: value.percent,
    nextChange: next?.month ?? null,
    ended: zero,
    oneOff:
      !zero &&
      value.month === month &&
      (before === null || isZero(before)) &&
      next?.month === addMonths(month, 1) &&
      isZero(next),
  };
}

export interface EmployeeRow {
  id: string;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  payType: EmployeePayType;
  /** Mês em que saiu da equipe ("YYYY-MM"); null = faz parte dela. */
  endMonth: string | null;
  expenses: ExpenseRow[];
}

export interface EmployeeCosts {
  employeeId: string;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  payType: EmployeePayType;
  removed: boolean;
  /** Loja em que os custos pesam neste mês; null = empresa. */
  storeId: string | null;
  lines: ExpenseLine[];
  total: number;
}

/** Salário do funcionário no mês (base das porcentagens). */
export function salaryOf(expenses: ExpenseRow[], month: string): number {
  const salary = expenses.find((e) => e.kind === 'SALARY');
  return salary ? (effectiveValue(salary.values, month)?.amount ?? 0) : 0;
}

export function sumMoney(values: number[]): number {
  return fromCents(values.reduce((sum, v) => sum + toCents(v), 0));
}

/**
 * Custos mensais de um funcionário no mês, ou null se não há nenhum (ou se ele já tinha saído). O
 * salário vem primeiro e o resto por nome.
 */
export function employeeCosts(
  employee: EmployeeRow,
  month: string,
): EmployeeCosts | null {
  if (employee.endMonth !== null && month > employee.endMonth) return null;
  const salary = salaryOf(employee.expenses, month);
  const found = employee.expenses
    .map((e) => ({
      line: lineOf(e, month, salary),
      value: effectiveValue(e.values, month),
    }))
    .filter((x) => x.line !== null);
  if (found.length === 0) return null;
  const lines = found
    .map((x) => x.line!)
    .sort(
      (a, b) =>
        Number(b.kind === 'SALARY') - Number(a.kind === 'SALARY') ||
        a.name.localeCompare(b.name),
    );
  return {
    employeeId: employee.id,
    membershipId: employee.membershipId,
    name: employee.name,
    jobTitle: employee.jobTitle,
    payType: employee.payType,
    removed: employee.endMonth !== null,
    storeId: found[0].value!.storeId,
    lines,
    total: sumMoney(lines.map((l) => l.amount)),
  };
}

/**
 * O que gravar ao mudar o valor de uma despesa: no mês informado e, com `onlyThisMonth`, também o
 * mês seguinte com o que ele já valia (os outros meses não mudam), se ainda não tem valor próprio.
 */
export function plannedValues(
  values: ValueRow[],
  change: {
    month: string;
    amount: number;
    percent: number | null;
    storeId: string | null;
    onlyThisMonth?: boolean;
  },
): Omit<ValueRow, 'id'>[] {
  const { month, amount, percent, storeId } = change;
  const planned: Omit<ValueRow, 'id'>[] = [{ month, amount, percent, storeId }];
  const following = addMonths(month, 1);
  if (change.onlyThisMonth && !values.some((v) => v.month === following)) {
    const previous = effectiveValue(values, following);
    planned.push({
      month: following,
      amount: previous?.amount ?? 0,
      percent: previous?.percent ?? null,
      storeId,
    });
  }
  return planned;
}
