import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmployeePayType } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { fromCents, toCents } from '../common/utils/money';
import {
  addMonths,
  monthInTz,
  monthRangeInTz,
  monthToDate,
} from '../common/utils/month';
import { Env } from '../config/env';
import { CompanyResultQuery } from '../dashboard/dashboard.dto';
import {
  DashboardService,
  EMPTY,
  PeriodStats,
} from '../dashboard/dashboard.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  PLACEMENT_SELECT,
  placementOf,
  toValueRow,
  VALUE_SELECT,
} from './employee-costs';
import {
  employeeCosts,
  EmployeeCosts,
  EmployeeRow,
  ExpenseLine,
  ExpenseRow,
  lineOf,
  sumMoney,
} from './expense-rules';

/** Vendas do mês menos as despesas do mês inteiro. */
export interface MonthSummary {
  sales: {
    revenue: number;
    /** Lucro das vendas: o recebido, como no painel (o fiado entra quando o cliente paga). */
    profit: number;
    count: number;
    /** Vendido no fiado no mês. */
    fiadoRevenue: number;
  };
  expenses: {
    /** Contas da loja (aluguel, luz...). */
    bills: number;
    /** Custo mensal dos funcionários. */
    employees: number;
    /** Diárias pagas. */
    daily: number;
    total: number;
  };
  /** Lucro depois das despesas. */
  netProfit: number;
}

export interface DailyTotal {
  employeeId: string;
  name: string;
  jobTitle: string | null;
  payType: EmployeePayType;
  /** Dias pagos. */
  days: number;
  total: number;
}

export interface StoreResult extends MonthSummary {
  month: string;
  currentMonth: string;
  storeId: string;
  storeName: string;
  billLines: ExpenseLine[];
  employeeCosts: EmployeeCosts[];
  dailyTotals: DailyTotal[];
}

/** No máximo quantos meses o resultado da empresa soma de uma vez. */
export const MAX_RESULT_MONTHS = 24;

/** Custo mensal de quem trabalha em mais de uma loja, somado nos meses do resultado. */
export interface CompanyEmployeeCost {
  employeeId: string;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  removed: boolean;
  total: number;
}

/**
 * Lucro bruto (das vendas) e líquido (depois das despesas) da empresa, de um mês ou de um intervalo
 * de meses (decidido pelo usuário, 2026-12-22), de todas as lojas ou só das escolhidas.
 */
export interface CompanyResult extends MonthSummary {
  /** Primeiro e último mês somados ("AAAA-MM"; iguais quando é um mês só). */
  from: string;
  to: string;
  currentMonth: string;
  /**
   * true = só algumas lojas: os custos da empresa (quem trabalha em mais de uma loja) ficam de
   * fora, porque não pesam em nenhuma loja.
   */
  storesFiltered: boolean;
  /** Funcionários de mais de uma loja: não pesam em nenhuma loja, só aqui. */
  companyCosts: { total: number; employeeCosts: CompanyEmployeeCost[] };
  byStore: (MonthSummary & { storeId: string; storeName: string })[];
}

interface StoreRef {
  id: string;
  name: string;
}

/**
 * Resultado do mês (decidido pelo usuário, 2026-12-02): o lucro das vendas e o lucro depois das
 * despesas. Desconta as despesas do mês INTEIRO, inclusive no mês em andamento. Só o dono vê.
 */
@Injectable()
export class ResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly dashboard: DashboardService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async forStore(
    companyId: string,
    storeId: string,
    month?: string,
    now = new Date(),
  ): Promise<StoreResult> {
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, companyId },
      select: { id: true, name: true },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');
    const currentMonth = this.monthOf(now);
    const data = await this.load(companyId, [store], [month ?? currentMonth]);
    return {
      month: month ?? currentMonth,
      currentMonth,
      storeId,
      storeName: store.name,
      ...data.summaryOf(storeId),
      billLines: data.billsOf(storeId),
      employeeCosts: data.employeesOf(storeId),
      dailyTotals: data.dailyOf(storeId),
    };
  }

  /**
   * Resultado da empresa: um mês (`month`) ou de `from` a `to` (meses, inclusive, até
   * `MAX_RESULT_MONTHS`), de todas as lojas ou só de `storeIds`. Com lojas escolhidas (não todas),
   * os custos da empresa ficam de fora.
   */
  async forCompany(
    companyId: string,
    query: CompanyResultQuery = {},
    now = new Date(),
  ): Promise<CompanyResult> {
    const currentMonth = this.monthOf(now);
    const ranged = !!(query.from || query.to);
    const from = ranged
      ? (query.from ?? query.to)!
      : (query.month ?? currentMonth);
    const to = ranged ? (query.to ?? query.from)! : from;
    const months = monthsBetween(from, to);

    const [stores, activeStores] = await Promise.all([
      this.dashboard.companyStores(companyId, query.storeIds),
      this.prisma.store.count({ where: { companyId } }),
    ]);
    const storesFiltered = stores.length < activeStores;
    const data = await this.load(companyId, stores, months);
    const byStore = stores.map((s) => ({
      storeId: s.id,
      storeName: s.name,
      ...data.summaryOf(s.id),
    }));
    const company = storesFiltered ? [] : data.employeeTotalsOf(null);
    const companyTotal = sumMoney(company.map((e) => e.total));
    const sum = (pick: (s: MonthSummary) => number) =>
      sumMoney(byStore.map(pick));
    return {
      from,
      to,
      currentMonth,
      storesFiltered,
      ...summary(data.totalSales, {
        bills: sum((s) => s.expenses.bills),
        employees: sumMoney([sum((s) => s.expenses.employees), companyTotal]),
        daily: sum((s) => s.expenses.daily),
      }),
      companyCosts: { total: companyTotal, employeeCosts: company },
      byStore,
    };
  }

  /** Custos mensais de um funcionário no mês, com os dados dele (tela Equipe). */
  async forEmployee(companyId: string, employeeId: string, month?: string) {
    const currentMonth = this.monthOf(new Date());
    const target = month ?? currentMonth;
    const [employee] = await this.employees(companyId, employeeId);
    if (!employee) throw new NotFoundException('Funcionário não encontrado.');
    const costs = employeeCosts(employee.row, target);
    return {
      month: target,
      currentMonth,
      employee: {
        id: employee.row.id,
        membershipId: employee.row.membershipId,
        name: employee.row.name,
        jobTitle: employee.row.jobTitle,
        payType: employee.row.payType,
        dailyRate: employee.dailyRate,
        endMonth: employee.row.endMonth,
      },
      /** Loja em que os custos pesam; null = empresa (mais de uma loja). */
      store: costs
        ? this.storeName(employee.storeNames, costs.storeId)
        : employee.placement,
      lines: costs?.lines ?? [],
      total: costs?.total ?? 0,
    };
  }

  // ---- Montagem --------------------------------------------------------------------------------

  /** Vendas e despesas das lojas nos meses (em ordem). As funções de lista são do último mês. */
  private async load(companyId: string, stores: StoreRef[], months: string[]) {
    const tz = this.config.get('APP_TIMEZONE', { infer: true });
    const storeIds = stores.map((s) => s.id);
    const first = months[0];
    const last = months[months.length - 1];
    const { start } = monthRangeInTz(first, tz);
    const { end } = monthRangeInTz(last, tz);
    const [sales, employees, bills, payments] = await Promise.all([
      this.dashboard.monthSales(storeIds, start, end),
      this.employees(companyId),
      this.prisma.expense.findMany({
        where: { companyId, kind: 'BILL', storeId: { in: storeIds } },
        select: {
          id: true,
          kind: true,
          name: true,
          storeId: true,
          values: { where: { deletedAt: null }, select: VALUE_SELECT },
        },
      }),
      this.prisma.dailyPayment.findMany({
        where: {
          storeId: { in: storeIds },
          day: {
            gte: monthToDate(first),
            lt: monthToDate(addMonths(last, 1)),
          },
        },
        select: { storeId: true, employeeId: true, day: true, amount: true },
      }),
    ]);

    const byId = new Map(employees.map((e) => [e.row.id, e.row]));
    const byName = <T extends { name: string }>(a: T, b: T) =>
      a.name.localeCompare(b.name);

    const perMonth = months.map((month) => {
      const costs = employees
        .map((e) => employeeCosts(e.row, month))
        .filter((c) => c !== null)
        .sort(byName);
      return {
        billsOf: (storeId: string) =>
          bills
            .filter((b) => b.storeId === storeId)
            .map((b) =>
              lineOf({ ...b, values: b.values.map(toValueRow) }, month),
            )
            .filter((line) => line !== null)
            .sort(byName),
        employeesOf: (storeId: string | null) =>
          costs.filter((c) => c.storeId === storeId),
      };
    });
    const { billsOf, employeesOf } = perMonth[perMonth.length - 1];

    /** Custo mensal somado nos meses, por funcionário (a loja de cada mês é a daquele mês). */
    const employeeTotalsOf = (
      storeId: string | null,
    ): CompanyEmployeeCost[] => {
      const acc = new Map<string, { cost: EmployeeCosts; cents: number }>();
      for (const m of perMonth)
        for (const cost of m.employeesOf(storeId)) {
          const prev = acc.get(cost.employeeId);
          acc.set(cost.employeeId, {
            cost,
            cents: (prev?.cents ?? 0) + toCents(cost.total),
          });
        }
      return [...acc.values()]
        .map(({ cost, cents }) => ({
          employeeId: cost.employeeId,
          membershipId: cost.membershipId,
          name: cost.name,
          jobTitle: cost.jobTitle,
          removed: cost.removed,
          total: fromCents(cents),
        }))
        .sort(byName);
    };
    const dailyOf = (storeId: string): DailyTotal[] => {
      const groups = new Map<string, { cents: number; days: Set<number> }>();
      for (const p of payments) {
        if (p.storeId !== storeId) continue;
        const group = groups.get(p.employeeId) ?? { cents: 0, days: new Set() };
        group.cents += toCents(p.amount);
        group.days.add(p.day.getTime());
        groups.set(p.employeeId, group);
      }
      return [...groups]
        .map(([employeeId, group]) => {
          const row = byId.get(employeeId);
          return {
            employeeId,
            name: row?.name ?? '',
            jobTitle: row?.jobTitle ?? null,
            payType: row?.payType ?? EmployeePayType.DAILY,
            days: group.days.size,
            total: fromCents(group.cents),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    };
    const summaryOf = (storeId: string) =>
      summary(sales.byStore.get(storeId) ?? EMPTY, {
        bills: sumMoney(
          perMonth.flatMap((m) => m.billsOf(storeId).map((l) => l.amount)),
        ),
        employees: sumMoney(
          perMonth.flatMap((m) => m.employeesOf(storeId).map((e) => e.total)),
        ),
        daily: sumMoney(dailyOf(storeId).map((d) => d.total)),
      });

    return {
      totalSales: sales.total,
      billsOf,
      employeesOf,
      employeeTotalsOf,
      dailyOf,
      summaryOf,
    };
  }

  /** Funcionários da empresa, inclusive os que já saíram (contam até o mês da saída). */
  private async employees(companyId: string, id?: string) {
    const rows = await this.audit.withDeleted(() =>
      this.prisma.employee.findMany({
        where: { companyId, ...(id ? { id } : {}) },
        select: {
          ...PLACEMENT_SELECT,
          id: true,
          name: true,
          jobTitle: true,
          payType: true,
          dailyRate: true,
          deletedAt: true,
          store: { select: { id: true, name: true } },
          membership: {
            select: {
              deletedAt: true,
              user: { select: { name: true } },
              stores: {
                where: { deletedAt: null, store: { deletedAt: null } },
                select: { storeId: true, store: { select: { name: true } } },
              },
            },
          },
          expenses: {
            where: { deletedAt: null },
            select: {
              id: true,
              kind: true,
              name: true,
              values: {
                where: { deletedAt: null },
                select: { ...VALUE_SELECT, store: { select: { name: true } } },
              },
            },
          },
        },
      }),
    );
    return rows.map((e) => {
      const left = e.membershipId ? e.membership?.deletedAt : e.deletedAt;
      const storeNames = new Map<string, string>();
      if (e.store) storeNames.set(e.store.id, e.store.name);
      for (const s of e.membership?.stores ?? [])
        storeNames.set(s.storeId, s.store.name);
      for (const value of e.expenses.flatMap((x) => x.values))
        if (value.storeId && value.store)
          storeNames.set(value.storeId, value.store.name);
      const row: EmployeeRow = {
        id: e.id,
        membershipId: e.membershipId,
        name: e.membership?.user.name ?? e.name,
        jobTitle: e.jobTitle,
        payType: e.payType,
        endMonth: left ? this.monthOf(left) : null,
        expenses: e.expenses.map((x): ExpenseRow => ({
          id: x.id,
          kind: x.kind,
          name: x.name,
          values: x.values.map(toValueRow),
        })),
      };
      return {
        row,
        dailyRate: e.dailyRate,
        storeNames,
        placement: this.storeName(storeNames, placementOf(e) ?? null),
      };
    });
  }

  private storeName(names: Map<string, string>, storeId: string | null) {
    return storeId ? { id: storeId, name: names.get(storeId) ?? '' } : null;
  }

  private monthOf(date: Date) {
    return monthInTz(date, this.config.get('APP_TIMEZONE', { infer: true }));
  }
}

/** Meses de `from` a `to` (inclusive), no máximo `MAX_RESULT_MONTHS`. */
export function monthsBetween(from: string, to: string): string[] {
  if (from > to)
    throw new BadRequestException(
      'O mês inicial não pode ser depois do mês final.',
    );
  const months: string[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) {
    months.push(m);
    if (months.length > MAX_RESULT_MONTHS)
      throw new BadRequestException(
        `Escolha no máximo ${MAX_RESULT_MONTHS} meses.`,
      );
  }
  return months;
}

function summary(
  sales: PeriodStats,
  expenses: { bills: number; employees: number; daily: number },
): MonthSummary {
  const total = sumMoney([expenses.bills, expenses.employees, expenses.daily]);
  return {
    sales: {
      revenue: sales.revenue,
      profit: sales.profit,
      count: sales.count,
      fiadoRevenue: sales.fiado.revenue,
    },
    expenses: { ...expenses, total },
    netProfit: fromCents(toCents(sales.profit) - toCents(total)),
  };
}
