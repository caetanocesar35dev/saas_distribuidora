import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExpenseKind, Prisma } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { roundMoney } from '../common/utils/money';
import { addMonths, monthInTz } from '../common/utils/month';
import { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaTx } from '../prisma/prisma.extension';
import {
  CreateBillDto,
  CreateEmployeeCostDto,
  SaveFixedCostsDto,
  SetExpenseValueDto,
} from './dto/expenses.dto';
import {
  PLACEMENT_SELECT,
  placementOf,
  saveValue,
  toValueRow,
  VALUE_SELECT,
} from './employee-costs';
import { effectiveValue, lineOf, plannedValues } from './expense-rules';

const EXPENSE_SELECT = {
  id: true,
  kind: true,
  name: true,
  storeId: true,
  employeeId: true,
  deletedAt: true,
  values: { where: { deletedAt: null }, select: VALUE_SELECT },
  employee: {
    select: {
      ...PLACEMENT_SELECT,
      deletedAt: true,
      membership: {
        select: {
          ...PLACEMENT_SELECT.membership.select,
          deletedAt: true,
        },
      },
    },
  },
} satisfies Prisma.ExpenseSelect;

type ExpenseDb = Prisma.ExpenseGetPayload<{ select: typeof EXPENSE_SELECT }>;

export const SALARY_NAME = 'Salário';
/** Até quantos meses à frente dá para deixar um valor programado. */
const MAX_MONTHS_AHEAD = 12;

/**
 * Despesas que se repetem por mês: contas da loja e custos de funcionário (só o dono). Um valor vale
 * a partir do mês informado até o próximo; "só neste mês" não muda os outros. Ver `expense-rules`.
 */
@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async createBill(companyId: string, storeId: string, dto: CreateBillDto) {
    if ((dto.percent ?? null) !== null)
      throw new BadRequestException(
        'A conta da loja é em reais: a porcentagem é só para custos de funcionário.',
      );
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, companyId },
      select: { id: true },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');
    return this.createOrResume(
      { companyId, kind: 'BILL', name: dto.name, storeId, employeeId: null },
      dto,
    );
  }

  async createEmployeeCost(
    companyId: string,
    employeeId: string,
    dto: CreateEmployeeCostDto,
  ) {
    await this.assertEmployee(companyId, employeeId);
    return this.createOrResume(
      {
        companyId,
        kind: dto.kind,
        name: dto.kind === 'SALARY' ? SALARY_NAME : dto.name!,
        storeId: null,
        employeeId,
      },
      dto,
    );
  }

  async setValue(companyId: string, id: string, dto: SetExpenseValueDto) {
    await this.prisma.$transaction(async (tx) => {
      const expense = await this.load(tx, companyId, id);
      await this.writeValue(tx, expense, dto);
    });
    return { message: 'Valor atualizado.' };
  }

  async rename(companyId: string, id: string, name: string) {
    const expense = await this.load(this.prisma, companyId, id);
    if (expense.kind === 'SALARY')
      throw new ConflictException('O salário não muda de nome.');
    await this.assertNameFree(this.prisma, companyId, expense, name);
    await this.prisma.expense.update({ where: { id }, data: { name } });
    return { message: 'Despesa atualizada.' };
  }

  /** Exclui a despesa de TODOS os meses (lançada por engano). Para parar de contar, valor 0 no mês. */
  async remove(companyId: string, id: string) {
    await this.load(this.prisma, companyId, id);
    await this.prisma.expense.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { message: 'Despesa excluída de todos os meses.' };
  }

  async restore(companyId: string, id: string) {
    const expense = await this.load(this.prisma, companyId, id, true);
    if (!expense.deletedAt)
      throw new ConflictException('A despesa não está excluída.');
    await this.assertNameFree(this.prisma, companyId, expense, expense.name);
    await this.audit.withDeleted(() =>
      this.prisma.expense.update({ where: { id }, data: { deletedAt: null } }),
    );
    return { message: 'Despesa reativada.' };
  }

  /** Contas da loja excluídas, para reativar. */
  async listDeletedBills(companyId: string, storeId: string) {
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, companyId },
      select: { id: true },
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');
    return this.listDeleted({ companyId, kind: 'BILL', storeId });
  }

  /** Custos excluídos de um funcionário, para reativar. */
  async listDeletedEmployeeCosts(companyId: string, employeeId: string) {
    await this.assertEmployee(companyId, employeeId);
    return this.listDeleted({ companyId, employeeId });
  }

  private async listDeleted(where: Prisma.ExpenseWhereInput) {
    const rows = await this.audit.withDeleted(() =>
      this.prisma.expense.findMany({
        where: { ...where, deletedAt: { not: null } },
        select: EXPENSE_SELECT,
        orderBy: { deletedAt: 'desc' },
      }),
    );
    return rows.map((row) => {
      const last = row.values
        .map(toValueRow)
        .sort((a, b) => b.month.localeCompare(a.month))[0];
      return {
        id: row.id,
        kind: row.kind,
        name: row.name,
        deletedAt: row.deletedAt!,
        /** Último valor informado. */
        amount: last?.amount ?? 0,
        percent: last?.percent ?? null,
      };
    });
  }

  /**
   * Cria a despesa, ou volta a usar a que tem o mesmo nome e não vale neste mês (ainda não começou
   * ou já tinha acabado). Se ela já vale neste mês, recusa: é só mudar o valor.
   */
  private async createOrResume(
    key: {
      companyId: string;
      kind: ExpenseKind;
      name: string;
      storeId: string | null;
      employeeId: string | null;
    },
    dto: SetExpenseValueDto,
  ) {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, key.employeeId ?? key.storeId!);
      return this.createOrResumeIn(tx, key, dto);
    });
    return { id, message: 'Despesa lançada.' };
  }

  /**
   * Salário e custos fixos de um funcionário de uma vez (tela única, pedido do usuário, 2026-12-09):
   * tudo do mês em diante, na mesma transação (ou grava tudo, ou nada).
   */
  async saveFixedCosts(
    companyId: string,
    employeeId: string,
    dto: SaveFixedCostsDto,
  ) {
    await this.assertEmployee(companyId, employeeId);
    await this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, employeeId);
      const key = { companyId, storeId: null, employeeId };
      const own = async (id: string) => {
        const expense = await this.load(tx, companyId, id);
        if (expense.employeeId !== employeeId || expense.kind === 'BILL')
          throw new NotFoundException('Despesa não encontrada.');
        return expense;
      };

      if (dto.salary !== undefined) {
        const current = await this.sameName(
          tx,
          companyId,
          { ...key, kind: 'SALARY' },
          SALARY_NAME,
        );
        const amount = dto.salary ?? 0;
        if (current)
          await this.writeValue(tx, await own(current.id), {
            month: dto.month,
            amount,
          });
        else if (amount > 0)
          await this.createOrResumeIn(
            tx,
            { ...key, kind: 'SALARY', name: SALARY_NAME },
            { month: dto.month, amount },
          );
      }
      for (const cost of dto.costs) {
        const value = {
          month: dto.month,
          amount: cost.amount,
          percent: cost.percent,
        };
        if (cost.id) {
          const expense = await own(cost.id);
          if (expense.kind === 'SALARY')
            throw new BadRequestException('O salário vai no campo Salário.');
          await this.writeValue(tx, expense, value);
        } else
          await this.createOrResumeIn(
            tx,
            { ...key, kind: 'EMPLOYEE_COST', name: cost.name! },
            value,
          );
      }
      for (const id of new Set(dto.ended))
        await this.writeValue(tx, await own(id), {
          month: dto.month,
          amount: 0,
        });
    });
    return { message: 'Custos salvos.' };
  }

  /** Dois lançamentos ao mesmo tempo não criam a mesma despesa duas vezes. */
  private async lockOwner(tx: PrismaTx, owner: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'expenses:' + owner}))`;
  }

  private async createOrResumeIn(
    tx: PrismaTx,
    key: {
      companyId: string;
      kind: ExpenseKind;
      name: string;
      storeId: string | null;
      employeeId: string | null;
    },
    dto: SetExpenseValueDto,
  ): Promise<string> {
    const same = await this.sameName(tx, key.companyId, key, key.name);
    if (same) {
      const expense = await this.load(tx, key.companyId, same.id);
      const line = lineOf(
        { ...expense, values: expense.values.map(toValueRow) },
        dto.month,
      );
      if (line && !line.ended)
        throw new ConflictException(
          key.kind === 'SALARY'
            ? 'Este funcionário já tem salário neste mês. Mude o valor dele.'
            : `Já existe "${expense.name}" neste mês. Mude o valor dela em vez de lançar de novo.`,
        );
      await this.writeValue(tx, expense, dto);
      return expense.id;
    }
    const created = await tx.expense.create({
      data: key,
      select: { id: true },
    });
    await this.writeValue(
      tx,
      await this.load(tx, key.companyId, created.id),
      dto,
    );
    return created.id;
  }

  private async writeValue(
    tx: PrismaTx,
    expense: ExpenseDb,
    dto: SetExpenseValueDto,
  ) {
    const { month } = dto;
    const current = this.monthOf(new Date());
    if (month > addMonths(current, MAX_MONTHS_AHEAD))
      throw new BadRequestException(
        `Dá para programar valores até ${MAX_MONTHS_AHEAD} meses à frente.`,
      );
    const percent = dto.percent ?? null;
    if (percent !== null && expense.kind !== 'EMPLOYEE_COST')
      throw new BadRequestException(
        'A porcentagem do salário é só para encargos e benefícios.',
      );
    const end = this.endMonth(expense);
    if (end !== null && month > end)
      throw new ConflictException(
        'Esta pessoa já saiu da equipe neste mês: os custos dela param no mês da saída.',
      );

    const values = expense.values.map(toValueRow);
    const planned = plannedValues(values, {
      month,
      amount: percent === null ? roundMoney(dto.amount!) : 0,
      percent,
      storeId: this.placementFor(expense, month),
      onlyThisMonth: dto.onlyThisMonth,
    });
    for (const value of planned) await saveValue(tx, expense.id, value);
  }

  /** Onde o valor pesa: o que já vale no mês; senão o mais antigo; senão os acessos de hoje. */
  private placementFor(expense: ExpenseDb, month: string): string | null {
    if (expense.kind === 'BILL') return expense.storeId;
    const values = expense.values.map(toValueRow);
    const known =
      effectiveValue(values, month) ??
      [...values].sort((a, b) => a.month.localeCompare(b.month))[0];
    if (known) return known.storeId;
    return placementOf(expense.employee!) ?? null;
  }

  /** Mês em que a pessoa saiu da equipe, ou null. */
  private endMonth(expense: ExpenseDb): string | null {
    const employee = expense.employee;
    const left = employee?.membershipId
      ? employee.membership?.deletedAt
      : employee?.deletedAt;
    return left ? this.monthOf(left) : null;
  }

  private async load(
    db: Pick<PrismaTx, 'expense'>,
    companyId: string,
    id: string,
    withDeleted = false,
  ): Promise<ExpenseDb> {
    const expense = await this.audit.withDeleted(() =>
      db.expense.findFirst({
        where: { id, companyId, ...(withDeleted ? {} : { deletedAt: null }) },
        select: EXPENSE_SELECT,
      }),
    );
    if (!expense) throw new NotFoundException('Despesa não encontrada.');
    return expense;
  }

  private sameName(
    db: Pick<PrismaTx, 'expense'>,
    companyId: string,
    owner: {
      kind: ExpenseKind;
      storeId: string | null;
      employeeId: string | null;
    },
    name: string,
    exceptId?: string,
  ) {
    return db.expense.findFirst({
      where: {
        companyId,
        storeId: owner.storeId,
        employeeId: owner.employeeId,
        name: { equals: name, mode: 'insensitive' },
        kind: owner.kind,
        deletedAt: null,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
  }

  private async assertNameFree(
    db: Pick<PrismaTx, 'expense'>,
    companyId: string,
    expense: ExpenseDb,
    name: string,
  ) {
    const same = await this.sameName(db, companyId, expense, name, expense.id);
    if (same) throw new ConflictException(`Já existe uma despesa "${name}".`);
  }

  /** O funcionário (inclusive o que já saiu) precisa ser da empresa. */
  private async assertEmployee(companyId: string, employeeId: string) {
    const employee = await this.audit.withDeleted(() =>
      this.prisma.employee.findFirst({
        where: { id: employeeId, companyId },
        select: { id: true },
      }),
    );
    if (!employee) throw new NotFoundException('Funcionário não encontrado.');
  }

  private monthOf(date: Date) {
    return monthInTz(date, this.config.get('APP_TIMEZONE', { infer: true }));
  }
}
