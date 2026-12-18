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
import { roundMoney } from '../common/utils/money';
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
import {
  CreateDailyPaymentDto,
  ListDailyPaymentsQuery,
} from './dto/expenses.dto';
import { dailyWorkersOf } from './employees.service';

const SELECT = {
  id: true,
  employeeId: true,
  day: true,
  amount: true,
  note: true,
  cashMovementId: true,
  createdAt: true,
  deletedAt: true,
  employee: {
    select: {
      name: true,
      jobTitle: true,
      membership: { select: { user: { select: { name: true } } } },
    },
  },
} satisfies Prisma.DailyPaymentSelect;

type Row = Prisma.DailyPaymentGetPayload<{ select: typeof SELECT }>;

// Sem o nome da pessoa: o atendente vê os movimentos do caixa e não deve ver quanto cada um recebe.
const CASH_PAID = 'Pagamento de diária';
const CASH_CANCELED = 'Cancelamento de diária';

const employeeName = (employee: Row['employee']) =>
  employee.membership?.user.name ?? employee.name;

function view({ employee, cashMovementId, day, ...row }: Row) {
  return {
    ...row,
    day: dateToDay(day),
    employeeName: employeeName(employee),
    jobTitle: employee.jobTitle,
    paidFromCash: cashMovementId !== null,
  };
}

/**
 * Diárias pagas (decidido pelo usuário, 2026-12-02): o dono ou o gerente lança o que pagou e em que
 * dia. Pesam na loja em que a pessoa trabalhou. Pagas com o dinheiro da gaveta, lançam a sangria
 * junto; cancelar devolve o dinheiro ao caixa.
 */
@Injectable()
export class DailyPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Diárias da loja no mês (ou só as canceladas), da mais recente para a mais antiga. */
  async list(storeId: string, query: ListDailyPaymentsQuery = {}) {
    const month = query.month ?? monthInTz(new Date(), this.tz());
    const rows = await this.audit.withDeleted(() =>
      this.prisma.dailyPayment.findMany({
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

  async create(
    companyId: string,
    storeId: string,
    dto: CreateDailyPaymentDto,
    now = new Date(),
  ) {
    const day = dayToDate(dto.day);
    if (!day) throw new BadRequestException('O dia informado não existe.');
    if (dto.day > formatDayInTz(now, this.tz()))
      throw new BadRequestException('O dia da diária não pode ser no futuro.');

    const employee = await this.prisma.employee.findFirst({
      where: { ...dailyWorkersOf(companyId, storeId), id: dto.employeeId },
      select: { id: true },
    });
    if (!employee)
      throw new NotFoundException(
        'Funcionário por diária não encontrado nesta loja.',
      );

    const payment = await this.prisma.$transaction(async (tx) => {
      const movement = dto.paidFromCash
        ? await registerCashMovement(tx, storeId, {
            type: 'OUT',
            amount: dto.amount,
            description: CASH_PAID,
          })
        : null;
      return tx.dailyPayment.create({
        data: {
          employeeId: employee.id,
          storeId,
          day,
          amount: roundMoney(dto.amount),
          note: dto.note,
          cashMovementId: movement?.id,
        },
        select: SELECT,
      });
    });
    return view(payment);
  }

  /** Cancela a diária (soft delete). Se saiu da gaveta, o dinheiro volta ao caixa. */
  async remove(storeId: string, id: string) {
    const payment = await this.get(storeId, id);
    if (payment.deletedAt)
      throw new NotFoundException('Diária não encontrada.');
    await this.prisma.$transaction(async (tx) => {
      if (payment.cashMovementId)
        await registerCashMovement(tx, storeId, {
          type: 'IN',
          amount: payment.amount,
          description: CASH_CANCELED,
        });
      const canceled = await tx.dailyPayment.updateMany({
        where: { id, storeId },
        data: { deletedAt: new Date() },
      });
      if (canceled.count === 0)
        throw new ConflictException('A diária já foi cancelada.');
    });
    return { message: 'Diária cancelada.' };
  }

  /** Reativa a diária cancelada. Se saiu da gaveta, a sangria é lançada de novo. */
  async restore(storeId: string, id: string) {
    const payment = await this.get(storeId, id);
    if (!payment.deletedAt)
      throw new ConflictException('A diária não está cancelada.');
    await this.prisma.$transaction(async (tx) => {
      const movement = payment.cashMovementId
        ? await registerCashMovement(tx, storeId, {
            type: 'OUT',
            amount: payment.amount,
            description: CASH_PAID,
          })
        : null;
      const restored = await this.audit.withDeleted(() =>
        tx.dailyPayment.updateMany({
          where: { id, storeId, deletedAt: { not: null } },
          data: { deletedAt: null, cashMovementId: movement?.id ?? null },
        }),
      );
      if (restored.count === 0)
        throw new ConflictException('A diária já foi reativada.');
    });
    return { message: 'Diária reativada.' };
  }

  private async get(storeId: string, id: string) {
    const payment = await this.audit.withDeleted(() =>
      this.prisma.dailyPayment.findFirst({
        where: { id, storeId },
        select: SELECT,
      }),
    );
    if (!payment) throw new NotFoundException('Diária não encontrada.');
    return payment;
  }

  private tz() {
    return this.config.get('APP_TIMEZONE', { infer: true });
  }
}
