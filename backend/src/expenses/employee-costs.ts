import { Prisma } from '@prisma/client';
import { addMonths, dateToMonth, monthToDate } from '../common/utils/month';
import { PrismaTx } from '../prisma/prisma.extension';
import { effectiveValue, ValueRow } from './expense-rules';

/**
 * Onde pesa o custo mensal de um funcionário (decidido pelo usuário, 2026-12-02): quem trabalha em
 * uma loja só pesa nela; quem trabalha em mais de uma é custo da EMPRESA. A loja fica gravada em
 * cada `ExpenseValue`, então mudar os acessos de alguém vale do mês atual em diante e não altera os
 * meses passados. Estes helpers mantêm isso verdade: chame `syncEmployeePlacements` na mesma
 * transação de toda mudança de acesso (equipe, gerente geral, loja criada, excluída ou reativada).
 *
 * Os filtros de `deletedAt` são explícitos: os helpers também rodam dentro de `withDeleted`.
 */

export const VALUE_SELECT = {
  id: true,
  month: true,
  amount: true,
  percent: true,
  storeId: true,
} satisfies Prisma.ExpenseValueSelect;

type DbValue = Prisma.ExpenseValueGetPayload<{ select: typeof VALUE_SELECT }>;

export function toValueRow(value: DbValue): ValueRow {
  const { id, month, amount, percent, storeId } = value;
  return { id, month: dateToMonth(month), amount, percent, storeId };
}

/** Grava (ou reativa) o valor da despesa a partir do mês. */
export async function saveValue(
  tx: PrismaTx,
  expenseId: string,
  value: Omit<ValueRow, 'id'>,
) {
  const { amount, percent, storeId } = value;
  const month = monthToDate(value.month);
  await tx.expenseValue.upsert({
    where: { expenseId_month: { expenseId, month } },
    create: { expenseId, month, amount, percent, storeId },
    update: { amount, percent, storeId, deletedAt: null },
  });
}

export const PLACEMENT_SELECT = {
  membershipId: true,
  storeId: true,
  membership: {
    select: {
      stores: {
        where: { deletedAt: null, store: { deletedAt: null } },
        select: { storeId: true },
      },
    },
  },
} satisfies Prisma.EmployeeSelect;

/**
 * Loja do custo: a única em que a pessoa trabalha, ou null (empresa). `undefined` = a pessoa ficou
 * sem nenhuma loja ativa (a dela foi excluída): o custo continua onde estava.
 */
export function placementOf(
  employee: Prisma.EmployeeGetPayload<{ select: typeof PLACEMENT_SELECT }>,
): string | null | undefined {
  if (!employee.membershipId) return employee.storeId;
  const stores = employee.membership?.stores ?? [];
  if (stores.length === 0) return undefined;
  return stores.length === 1 ? stores[0].storeId : null;
}

/** Acerta, do mês atual em diante, a loja em que pesam os custos dos funcionários da empresa. */
export async function syncEmployeePlacements(
  tx: PrismaTx,
  companyId: string,
  month: string,
) {
  const employees = await tx.employee.findMany({
    where: {
      companyId,
      deletedAt: null,
      OR: [{ membershipId: null }, { membership: { deletedAt: null } }],
      expenses: { some: { deletedAt: null } },
    },
    select: {
      ...PLACEMENT_SELECT,
      expenses: {
        where: { deletedAt: null },
        select: {
          id: true,
          values: { where: { deletedAt: null }, select: VALUE_SELECT },
        },
      },
    },
  });

  for (const employee of employees) {
    const placement = placementOf(employee);
    if (placement === undefined) continue;
    for (const expense of employee.expenses) {
      const values = expense.values.map(toValueRow);
      const current = effectiveValue(values, month);
      const affected = values.filter((v) => v.month > month);
      if (current) affected.push({ ...current, month });
      for (const value of affected) {
        if (value.storeId === placement) continue;
        await saveValue(tx, expense.id, { ...value, storeId: placement });
      }
    }
  }
}

/**
 * Quem volta à equipe volta com os custos que tinha, do mês atual em diante. Os meses inteiros em
 * que esteve fora (a saída conta até o mês dela) ficam com valor 0. Chame ANTES de
 * `syncEmployeePlacements` e só para quem estava removido.
 */
export async function resumeEmployeeCosts(
  tx: PrismaTx,
  employeeId: string,
  removedMonth: string,
  currentMonth: string,
) {
  const gapStart = addMonths(removedMonth, 1);
  if (gapStart >= currentMonth) return; // voltou sem passar um mês inteiro fora

  const expenses = await tx.expense.findMany({
    where: { employeeId, deletedAt: null },
    select: {
      id: true,
      values: { where: { deletedAt: null }, select: VALUE_SELECT },
    },
  });
  for (const expense of expenses) {
    const values = expense.values.map(toValueRow);
    const before = effectiveValue(values, removedMonth);
    if (!before) continue;
    await tx.expenseValue.updateMany({
      where: {
        expenseId: expense.id,
        deletedAt: null,
        month: { gt: monthToDate(gapStart), lt: monthToDate(currentMonth) },
      },
      data: { deletedAt: new Date() },
    });
    await saveValue(tx, expense.id, {
      month: gapStart,
      amount: 0,
      percent: null,
      storeId: before.storeId,
    });
    await saveValue(tx, expense.id, {
      month: currentMonth,
      amount: before.amount,
      percent: before.percent,
      storeId: before.storeId,
    });
  }
}

/** O mesmo, pelo vínculo com a empresa: quem tem acesso e voltou à equipe. */
export async function resumeMemberCosts(
  tx: PrismaTx,
  membershipId: string,
  removedMonth: string,
  currentMonth: string,
) {
  const employee = await tx.employee.findFirst({
    where: { membershipId, deletedAt: null },
    select: { id: true },
  });
  if (employee)
    await resumeEmployeeCosts(tx, employee.id, removedMonth, currentMonth);
}
