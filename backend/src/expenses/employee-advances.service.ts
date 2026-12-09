import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { registerCashMovement } from '../cash-register/cash-register.service';
import { roundMoney, toCents } from '../common/utils/money';
import {
  addMonths,
  dateToDay,
  dayToDate,
  monthInTz,
  monthToDate,
} from '../common/utils/month';
import { formatDayInTz } from '../common/utils/time';
import { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaTx } from '../prisma/prisma.extension';
import { advanceBalance, cashMovementFor, isDebt } from './advance-rules';
import {
  CreateEmployeeAdvanceDto,
  ListDailyPaymentsQuery,
} from './dto/expenses.dto';

const SELECT = {
  id: true,
  employeeId: true,
  storeId: true,
  kind: true,
  day: true,
  amount: true,
  note: true,
  cashMovementId: true,
  createdAt: true,
  deletedAt: true,
  store: { select: { name: true } },
  employee: {
    select: {
      name: true,
      jobTitle: true,
      membership: { select: { user: { select: { name: true } } } },
    },
  },
} satisfies Prisma.EmployeeAdvanceSelect;

type Row = Prisma.EmployeeAdvanceGetPayload<{ select: typeof SELECT }>;

const formatMoney = (value: number) =>
  `R$ ${value.toFixed(2).replace('.', ',')}`;

function view({ employee, store, cashMovementId, day, ...row }: Row) {
  return {
    ...row,
    day: dateToDay(day),
    storeName: store.name,
    employeeName: employee.membership?.user.name ?? employee.name,
    jobTitle: employee.jobTitle,
    cash: cashMovementId !== null,
  };
}

/** Quem trabalha na loja: com acesso a ela, ou sem acesso e dela (ou de mais de uma loja). */
function storeWorkersOf(
  companyId: string,
  storeId: string,
): Prisma.EmployeeWhereInput {
  return {
    companyId,
    deletedAt: null,
    OR: [
      { membershipId: null, OR: [{ storeId }, { storeId: null }] },
      {
        membership: {
          deletedAt: null,
          stores: { some: { storeId, deletedAt: null } },
        },
      },
    ],
  };
}

/**
 * Vales e empréstimos ao funcionário (pedido do usuário, 2026-12-09). O dono ou o gerente lança na
 * loja; a devolução é anotada à mão (descontado no salário ou devolveu em dinheiro). Não é despesa
 * (não entra no resultado do mês). Regras em `advance-rules.ts`.
 */
@Injectable()
export class EmployeeAdvancesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Quem trabalha na loja, com o saldo devedor de cada um (somado em todas as lojas). */
  async people(companyId: string, storeId: string) {
    const [members, others] = await Promise.all([
      this.prisma.membership.findMany({
        where: {
          companyId,
          deletedAt: null,
          stores: { some: { storeId, deletedAt: null } },
        },
        select: {
          id: true,
          user: { select: { name: true } },
          employee: { select: { id: true, jobTitle: true, deletedAt: true } },
        },
      }),
      this.prisma.employee.findMany({
        where: {
          companyId,
          membershipId: null,
          deletedAt: null,
          OR: [{ storeId }, { storeId: null }],
        },
        select: { id: true, name: true, jobTitle: true },
      }),
    ]);
    const list = [
      ...members.map((m) => ({
        employeeId: m.employee && !m.employee.deletedAt ? m.employee.id : null,
        membershipId: m.id,
        name: m.user.name,
        jobTitle: m.employee?.jobTitle ?? null,
      })),
      ...others.map((e) => ({
        employeeId: e.id,
        membershipId: null,
        name: e.name,
        jobTitle: e.jobTitle,
      })),
    ];
    const balances = await this.balances(
      this.prisma,
      list.flatMap((p) => (p.employeeId ? [p.employeeId] : [])),
    );
    return list
      .map((p) => ({
        ...p,
        balance: (p.employeeId && balances.get(p.employeeId)) || 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Lançamentos da loja no mês (ou só os cancelados), do mais recente para o mais antigo. */
  async list(storeId: string, query: ListDailyPaymentsQuery = {}) {
    const month = query.month ?? monthInTz(new Date(), this.tz());
    const rows = await this.audit.withDeleted(() =>
      this.prisma.employeeAdvance.findMany({
        where: {
          storeId,
          day: {
            gte: monthToDate(month),
            lt: monthToDate(addMonths(month, 1)),
          },
          deletedAt: query.deleted ? { not: null } : null,
        },
        select: SELECT,
        orderBy: [{ day: 'desc' }, { createdAt: 'desc' }],
      }),
    );
    return rows.map(view);
  }

  /** Tudo de uma pessoa, em todas as lojas, com o saldo (tela Salário e custos, só o dono). */
  async forEmployee(companyId: string, employeeId: string) {
    const employee = await this.audit.withDeleted(() =>
      this.prisma.employee.findFirst({
        where: { id: employeeId, companyId },
        select: { id: true },
      }),
    );
    if (!employee) throw new NotFoundException('Funcionário não encontrado.');
    const rows = await this.prisma.employeeAdvance.findMany({
      where: { employeeId },
      select: SELECT,
      orderBy: [{ day: 'desc' }, { createdAt: 'desc' }],
    });
    return { balance: advanceBalance(rows), entries: rows.map(view) };
  }

  async create(
    companyId: string,
    storeId: string,
    dto: CreateEmployeeAdvanceDto,
    now = new Date(),
  ) {
    const day = dayToDate(dto.day);
    if (!day) throw new BadRequestException('O dia informado não existe.');
    if (dto.day > formatDayInTz(now, this.tz()))
      throw new BadRequestException('O dia não pode ser no futuro.');
    if (dto.kind === 'SALARY_DEDUCTION' && dto.cash)
      throw new BadRequestException(
        'O desconto no salário não passa pelo caixa.',
      );
    const employeeId = await this.resolvePerson(companyId, storeId, dto);

    const row = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, employeeId);
      if (!isDebt(dto.kind)) await this.assertOwes(tx, employeeId, dto.amount);
      const movement = dto.cash
        ? await this.cash(tx, storeId, dto.kind, 'create', dto.amount)
        : null;
      return tx.employeeAdvance.create({
        data: {
          employeeId,
          storeId,
          kind: dto.kind,
          day,
          amount: roundMoney(dto.amount),
          note: dto.note,
          cashMovementId: movement?.id,
        },
        select: SELECT,
      });
    });
    return view(row);
  }

  /** Cancela (soft delete). O dinheiro que passou pela gaveta volta ao contrário. */
  async remove(storeId: string, id: string) {
    const row = await this.get(storeId, id);
    if (row.deletedAt)
      throw new NotFoundException('Lançamento não encontrado.');
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, row.employeeId);
      // Cancelar um vale não pode deixar mais descontos do que vales.
      if (isDebt(row.kind)) {
        const balance = await this.balanceOf(tx, row.employeeId);
        if (toCents(balance) < toCents(row.amount))
          throw new ConflictException(
            'Este vale já foi descontado ou devolvido. Cancele antes o desconto ou a devolução.',
          );
      }
      if (row.cashMovementId)
        await this.cash(tx, storeId, row.kind, 'cancel', row.amount);
      const canceled = await tx.employeeAdvance.updateMany({
        where: { id, storeId },
        data: { deletedAt: new Date() },
      });
      if (canceled.count === 0)
        throw new ConflictException('O lançamento já foi cancelado.');
    });
    return { message: 'Lançamento cancelado.' };
  }

  /** Reativa o lançamento cancelado, com o caixa de novo se tinha passado por ele. */
  async restore(storeId: string, id: string) {
    const row = await this.get(storeId, id);
    if (!row.deletedAt)
      throw new ConflictException('O lançamento não está cancelado.');
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, row.employeeId);
      if (!isDebt(row.kind))
        await this.assertOwes(tx, row.employeeId, row.amount);
      const movement = row.cashMovementId
        ? await this.cash(tx, storeId, row.kind, 'create', row.amount)
        : null;
      const restored = await this.audit.withDeleted(() =>
        tx.employeeAdvance.updateMany({
          where: { id, storeId, deletedAt: { not: null } },
          data: { deletedAt: null, cashMovementId: movement?.id ?? null },
        }),
      );
      if (restored.count === 0)
        throw new ConflictException('O lançamento já foi reativado.');
    });
    return { message: 'Lançamento reativado.' };
  }

  /**
   * O funcionário do lançamento: precisa trabalhar na loja. Quem tem acesso e nada anotado ganha o
   * cadastro de funcionário agora (como ao anotar o salário).
   */
  private async resolvePerson(
    companyId: string,
    storeId: string,
    dto: CreateEmployeeAdvanceDto,
  ): Promise<string> {
    if (dto.employeeId) {
      const employee = await this.prisma.employee.findFirst({
        where: { ...storeWorkersOf(companyId, storeId), id: dto.employeeId },
        select: { id: true },
      });
      if (!employee)
        throw new NotFoundException('Funcionário não encontrado nesta loja.');
      return employee.id;
    }
    const membership = await this.prisma.membership.findFirst({
      where: {
        id: dto.membershipId,
        companyId,
        deletedAt: null,
        stores: { some: { storeId, deletedAt: null } },
      },
      select: { id: true, user: { select: { name: true } } },
    });
    if (!membership)
      throw new NotFoundException('Funcionário não encontrado nesta loja.');
    const employee = await this.prisma.employee.upsert({
      where: { membershipId: membership.id },
      create: {
        companyId,
        membershipId: membership.id,
        name: membership.user.name,
      },
      update: {},
      select: { id: true },
    });
    return employee.id;
  }

  private async assertOwes(tx: PrismaTx, employeeId: string, amount: number) {
    const balance = await this.balanceOf(tx, employeeId);
    if (toCents(amount) > toCents(balance))
      throw new ConflictException(
        balance > 0
          ? `O valor passa do que a pessoa deve (${formatMoney(balance)}).`
          : 'Esta pessoa não tem vale nem empréstimo para descontar.',
      );
  }

  private cash(
    tx: PrismaTx,
    storeId: string,
    kind: Row['kind'],
    action: 'create' | 'cancel',
    amount: number,
  ) {
    const movement = cashMovementFor(kind, action);
    if (!movement) return null;
    return registerCashMovement(tx, storeId, { ...movement, amount });
  }

  private async balanceOf(tx: PrismaTx, employeeId: string) {
    return (await this.balances(tx, [employeeId])).get(employeeId) ?? 0;
  }

  private async balances(
    db: Pick<PrismaTx, 'employeeAdvance'>,
    employeeIds: string[],
  ): Promise<Map<string, number>> {
    if (employeeIds.length === 0) return new Map();
    const rows = await db.employeeAdvance.findMany({
      where: { employeeId: { in: employeeIds }, deletedAt: null },
      select: { employeeId: true, kind: true, amount: true },
    });
    const byEmployee = new Map<string, typeof rows>();
    for (const row of rows)
      byEmployee.set(row.employeeId, [
        ...(byEmployee.get(row.employeeId) ?? []),
        row,
      ]);
    return new Map(
      [...byEmployee].map(([id, list]) => [id, advanceBalance(list)]),
    );
  }

  /** Dois lançamentos ao mesmo tempo não passam do saldo. */
  private async lock(tx: PrismaTx, employeeId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'advances:' + employeeId}))`;
  }

  private async get(storeId: string, id: string) {
    const row = await this.audit.withDeleted(() =>
      this.prisma.employeeAdvance.findFirst({
        where: { id, storeId },
        select: SELECT,
      }),
    );
    if (!row) throw new NotFoundException('Lançamento não encontrado.');
    return row;
  }

  private tz() {
    return this.config.get('APP_TIMEZONE', { infer: true });
  }
}
