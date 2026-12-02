import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import {
  assertEmployeeSlot,
  lockOrganizationLimits,
} from '../account/plan-limits';
import { AuditContext } from '../audit/audit-context';
import { monthInTz } from '../common/utils/month';
import { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateDailyWorkerDto,
  CreateEmployeeDto,
  MemberEmployeeDto,
  UpdateEmployeeDto,
} from './dto/expenses.dto';
import { resumeEmployeeCosts, syncEmployeePlacements } from './employee-costs';

const SELECT = {
  id: true,
  name: true,
  jobTitle: true,
  payType: true,
  dailyRate: true,
  membershipId: true,
  storeId: true,
  deletedAt: true,
  store: { select: { name: true } },
  membership: { select: { user: { select: { name: true } } } },
} satisfies Prisma.EmployeeSelect;

type Row = Prisma.EmployeeGetPayload<{ select: typeof SELECT }>;

function view({ store, membership, ...row }: Row) {
  return {
    ...row,
    name: membership?.user.name ?? row.name,
    storeName: store?.name ?? null,
  };
}

/** Diaristas que podem receber diária na loja: os dela, os de várias lojas e quem tem acesso a ela. */
export function dailyWorkersOf(
  companyId: string,
  storeId: string,
): Prisma.EmployeeWhereInput {
  return {
    companyId,
    payType: 'DAILY',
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

interface CompanyKeys {
  companyId: string;
  organizationId: string;
}

/**
 * Cadastro de funcionários (decidido pelo usuário, 2026-12-02). Quem não tem acesso ao sistema
 * (faxineira, entregador) é cadastrado aqui e conta no limite do plano; dono e gerente geral mexem em
 * todos, e o gerente só nos diaristas da loja dele (`onlyStoreId`). De quem tem acesso, aqui ficam só
 * a função e a forma de pagamento, que só o dono muda.
 */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Funcionários sem acesso ao sistema. */
  async list(companyId: string, deleted = false) {
    const rows = await this.audit.withDeleted(() =>
      this.prisma.employee.findMany({
        where: {
          companyId,
          membershipId: null,
          deletedAt: deleted ? { not: null } : null,
        },
        select: SELECT,
        orderBy: { name: 'asc' },
      }),
    );
    return rows.map(view);
  }

  /** Diaristas da loja, para o gerente lançar os pagamentos. */
  async listDailyWorkers(companyId: string, storeId: string, deleted = false) {
    const rows = await this.audit.withDeleted(() =>
      this.prisma.employee.findMany({
        where: deleted
          ? {
              companyId,
              storeId,
              payType: 'DAILY',
              membershipId: null,
              deletedAt: { not: null },
            }
          : { ...dailyWorkersOf(companyId, storeId), deletedAt: null },
        select: SELECT,
      }),
    );
    return rows
      .map((row) => ({
        ...view(row),
        /** O gerente só altera quem é sem acesso e só desta loja. */
        canEdit: row.membershipId === null && row.storeId === storeId,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(keys: CompanyKeys, dto: CreateEmployeeDto) {
    await this.assertStore(keys.companyId, dto.storeId);
    const employee = await this.prisma.$transaction(async (tx) => {
      await lockOrganizationLimits(tx, keys.organizationId);
      await assertEmployeeSlot(tx, keys.organizationId, null);
      return tx.employee.create({
        data: {
          companyId: keys.companyId,
          name: dto.name,
          jobTitle: dto.jobTitle,
          payType: dto.payType,
          dailyRate: dto.dailyRate,
          storeId: dto.storeId,
        },
        select: SELECT,
      });
    });
    return view(employee);
  }

  createDailyWorker(
    keys: CompanyKeys,
    storeId: string,
    dto: CreateDailyWorkerDto,
  ) {
    return this.create(keys, {
      name: dto.name,
      jobTitle: dto.jobTitle,
      dailyRate: dto.dailyRate,
      payType: 'DAILY',
      storeId,
    });
  }

  async update(
    companyId: string,
    id: string,
    dto: UpdateEmployeeDto,
    onlyStoreId?: string,
  ) {
    const before = await this.managed(companyId, id, onlyStoreId);
    if (dto.storeId !== undefined && dto.storeId !== before.storeId)
      await this.assertStore(companyId, dto.storeId);
    const employee = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.employee.update({
        where: { id },
        data: {
          name: dto.name,
          jobTitle: dto.jobTitle,
          payType: dto.payType,
          dailyRate: dto.dailyRate,
          storeId: dto.storeId,
        },
        select: SELECT,
      });
      if (updated.storeId !== before.storeId)
        await syncEmployeePlacements(tx, companyId, this.currentMonth());
      return updated;
    });
    return view(employee);
  }

  /** Exclusão (soft delete): os custos mensais contam até o mês da saída. */
  async remove(companyId: string, id: string, onlyStoreId?: string) {
    await this.managed(companyId, id, onlyStoreId);
    await this.prisma.employee.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { message: 'Funcionário removido.' };
  }

  async restore(keys: CompanyKeys, id: string, onlyStoreId?: string) {
    const employee = await this.managed(keys.companyId, id, onlyStoreId, true);
    if (!employee.deletedAt)
      throw new ConflictException('O funcionário já faz parte da equipe.');
    const removedMonth = this.monthOf(employee.deletedAt);
    const month = this.currentMonth();

    await this.audit.withDeleted(() =>
      this.prisma.$transaction(async (tx) => {
        await lockOrganizationLimits(tx, keys.organizationId);
        await assertEmployeeSlot(tx, keys.organizationId, null);
        await tx.employee.update({ where: { id }, data: { deletedAt: null } });
        await resumeEmployeeCosts(tx, id, removedMonth, month);
        await syncEmployeePlacements(tx, keys.companyId, month);
      }),
    );
    return view(await this.managed(keys.companyId, id));
  }

  /** Função e forma de pagamento de quem tem acesso ao sistema (cria o cadastro se faltar). */
  async saveMember(
    companyId: string,
    membershipId: string,
    dto: MemberEmployeeDto,
  ) {
    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, companyId },
      select: { id: true, user: { select: { name: true } } },
    });
    if (!membership) throw new NotFoundException('Membro não encontrado.');
    const data = {
      jobTitle: dto.jobTitle,
      payType: dto.payType,
      dailyRate: dto.dailyRate,
    };
    const employee = await this.prisma.employee.upsert({
      where: { membershipId },
      create: { ...data, companyId, membershipId, name: membership.user.name },
      update: data,
      select: SELECT,
    });
    return view(employee);
  }

  /** Funcionário sem acesso ao sistema que quem pede pode alterar. */
  private async managed(
    companyId: string,
    id: string,
    onlyStoreId?: string,
    withDeleted = false,
  ) {
    const employee = await this.audit.withDeleted(() =>
      this.prisma.employee.findFirst({
        where: {
          id,
          companyId,
          membershipId: null,
          ...(withDeleted ? {} : { deletedAt: null }),
        },
        select: SELECT,
      }),
    );
    if (!employee) throw new NotFoundException('Funcionário não encontrado.');
    if (onlyStoreId) {
      const isDaily = employee.payType === 'DAILY';
      if (isDaily && employee.storeId === null) {
        throw new ForbiddenException(
          'Esta pessoa trabalha em mais de uma loja: só o dono ou o gerente geral altera o cadastro dela.',
        );
      }
      if (!isDaily || employee.storeId !== onlyStoreId)
        throw new NotFoundException('Funcionário não encontrado.');
    }
    return employee;
  }

  private async assertStore(
    companyId: string,
    storeId: string | null | undefined,
  ) {
    if (!storeId) return;
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, companyId },
      select: { id: true },
    });
    if (!store) throw new BadRequestException('A loja não é desta empresa.');
  }

  private monthOf(date: Date) {
    return monthInTz(date, this.config.get('APP_TIMEZONE', { infer: true }));
  }

  private currentMonth() {
    return this.monthOf(new Date());
  }
}
