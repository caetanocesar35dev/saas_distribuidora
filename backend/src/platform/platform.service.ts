import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { paginate, pageArgs } from '../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import {
  notifyPlanChanged,
  notifySubscriptionCanceled,
  notifySubscriptionPaid,
} from '../account/billing-notices';
import { confirmReferral, notifyReferrer } from '../referrals/referral-rewards';
import { remainingMonths } from '../referrals/referral-rules';
import {
  CreatePlanDto,
  ListOrganizationsQuery,
  ListUsersQuery,
  UpdateOrganizationDto,
  UpdatePlanDto,
} from './dto/platform.dto';

const PLAN_SELECT = {
  id: true,
  name: true,
  priceInCents: true,
  maxStores: true,
  maxEmployees: true,
  purchasePriceInCents: true,
  // só a plataforma vê (a lista pública de planos não traz)
  subscriptionCommissionInCents: true,
  purchaseCommissionInCents: true,
  createdAt: true,
} satisfies Prisma.PlanSelect;

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  isActive: true,
  platformRole: true,
  mustChangePassword: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

/** Operação da plataforma (SUPERADMIN escreve, SUPPORT só lê): planos, organizações e usuários. */
@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly mail: MailService,
  ) {}

  // ---- Planos ----------------------------------------------------------------------------------

  async listPlans() {
    const plans = await this.prisma.plan.findMany({
      select: {
        ...PLAN_SELECT,
        _count: { select: { organizations: { where: { deletedAt: null } } } },
      },
      orderBy: { priceInCents: 'asc' },
    });
    return plans.map(({ _count, ...plan }) => ({
      ...plan,
      organizations: _count.organizations,
    }));
  }

  async createPlan(dto: CreatePlanDto) {
    await this.assertPlanNameFree(dto.name);
    return this.prisma.plan.create({
      data: {
        name: dto.name,
        priceInCents: dto.priceInCents,
        maxStores: dto.maxStores ?? null,
        maxEmployees: dto.maxEmployees ?? null,
        purchasePriceInCents: dto.purchasePriceInCents ?? null,
        subscriptionCommissionInCents: dto.subscriptionCommissionInCents ?? 0,
        purchaseCommissionInCents: dto.purchaseCommissionInCents ?? 0,
      },
      select: PLAN_SELECT,
    });
  }

  async updatePlan(id: string, dto: UpdatePlanDto) {
    await this.getPlan(id);
    if (dto.name) await this.assertPlanNameFree(dto.name, id);
    return this.prisma.plan.update({
      where: { id },
      data: dto,
      select: PLAN_SELECT,
    });
  }

  /** Bloqueado enquanto alguma organização ativa usar o plano. */
  async removePlan(id: string) {
    await this.getPlan(id);
    const inUse = await this.prisma.organization.count({
      where: { planId: id },
    });
    if (inUse > 0)
      throw new ConflictException(
        `O plano está em uso por ${inUse} organização(ões).`,
      );
    await this.prisma.plan.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { message: 'Plano excluído.' };
  }

  /** Planos excluídos (soft delete), para o SUPERADMIN ver e reativar. */
  listDeletedPlans() {
    return this.audit.withDeleted(() =>
      this.prisma.plan.findMany({
        where: { deletedAt: { not: null } },
        select: { ...PLAN_SELECT, deletedAt: true },
        orderBy: { deletedAt: 'desc' },
      }),
    );
  }

  async restorePlan(id: string) {
    const plan = await this.audit.withDeleted(() =>
      this.prisma.plan.findFirst({
        where: { id },
        select: { deletedAt: true },
      }),
    );
    if (!plan) throw new NotFoundException('Plano não encontrado.');
    if (!plan.deletedAt)
      throw new ConflictException('O plano não está excluído.');
    await this.audit.withDeleted(() =>
      this.prisma.plan.update({ where: { id }, data: { deletedAt: null } }),
    );
    return this.getPlan(id);
  }

  private async getPlan(id: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { id },
      select: PLAN_SELECT,
    });
    if (!plan) throw new NotFoundException('Plano não encontrado.');
    return plan;
  }

  private async assertPlanNameFree(name: string, exceptId?: string) {
    const existing = await this.audit.withDeleted(() =>
      this.prisma.plan.findUnique({
        where: { name },
        select: { id: true, deletedAt: true },
      }),
    );
    if (!existing || existing.id === exceptId) return;
    throw new ConflictException(
      existing.deletedAt
        ? `O plano "${name}" existe, mas está excluído.`
        : `Já existe um plano chamado "${name}".`,
    );
  }

  // ---- Organizações -----------------------------------------------------------------------------

  async listOrganizations(query: ListOrganizationsQuery) {
    const where: Prisma.OrganizationWhereInput = {
      ...(query.status ? { subscriptionStatus: query.status } : {}),
      ...(query.planId ? { planId: query.planId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              {
                owner: {
                  email: { contains: query.search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        select: {
          id: true,
          name: true,
          subscriptionStatus: true,
          trialEndsAt: true,
          pastDueSince: true,
          exemptUntil: true,
          createdAt: true,
          plan: { select: { id: true, name: true } },
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { companies: { where: { deletedAt: null } } } },
        },
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.organization.count({ where }),
    ]);
    const data = rows.map(({ _count, ...org }) => ({
      ...org,
      companies: _count.companies,
    }));
    return paginate(data, total, query.page, query.limit);
  }

  async getOrganization(id: string) {
    const org = await this.prisma.organization.findFirst({
      where: { id },
      select: {
        id: true,
        name: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        pastDueSince: true,
        exemptUntil: true,
        exemptReason: true,
        billingProvider: true,
        billingMethod: true,
        createdAt: true,
        plan: { select: PLAN_SELECT },
        owner: { select: { id: true, name: true, email: true } },
        referralCode: true,
        discoverySource: true,
        discoveryDetail: true,
        // Quem indicou esta organização e os descontos dela (programa de indicação).
        referredBy: {
          select: {
            id: true,
            code: true,
            status: true,
            createdAt: true,
            confirmedAt: true,
            referrerOrganization: { select: { id: true, name: true } },
            representative: { select: { id: true, name: true } },
          },
        },
        discounts: {
          where: { deletedAt: null },
          select: { months: true, monthsUsed: true, percent: true },
        },
        _count: {
          select: { referralsMade: { where: { deletedAt: null } } },
        },
        companies: {
          where: { deletedAt: null },
          select: {
            id: true,
            cnpj: true,
            razaoSocial: true,
            nomeFantasia: true,
            // Inclui as lojas excluídas (com a data), para o suporte ver tudo o que o cliente tem.
            stores: {
              select: { id: true, name: true, deletedAt: true },
              orderBy: { name: 'asc' },
            },
          },
          orderBy: { razaoSocial: 'asc' },
        },
      },
    });
    if (!org) throw new NotFoundException('Organização não encontrada.');

    const users = await this.prisma.membership.findMany({
      where: {
        company: { organizationId: id, deletedAt: null },
        stores: { some: { deletedAt: null } },
      },
      select: { userId: true },
      distinct: ['userId'],
    });

    // Todas as pessoas que já tiveram acesso, inclusive as removidas da empresa (com a data).
    const memberships = await this.audit.withDeleted(() =>
      this.prisma.membership.findMany({
        where: { company: { organizationId: id, deletedAt: null } },
        select: {
          deletedAt: true,
          company: {
            select: { id: true, razaoSocial: true, nomeFantasia: true },
          },
          user: {
            select: { id: true, name: true, email: true, isActive: true },
          },
        },
      }),
    );
    const people = memberships
      .map((m) => ({
        user: m.user,
        companyId: m.company.id,
        companyName: m.company.nomeFantasia || m.company.razaoSocial,
        removedAt: m.deletedAt,
      }))
      .sort(
        (a, b) =>
          Number(a.removedAt !== null) - Number(b.removedAt !== null) ||
          a.user.name.localeCompare(b.user.name),
      );
    const { discounts, _count, ...rest } = org;
    return {
      ...rest,
      userCount: users.length,
      people,
      referralsMade: _count.referralsMade,
      discountRemainingMonths: remainingMonths(discounts),
    };
  }

  /**
   * Ajuste manual da assinatura. Mantém `pastDueSince` coerente: marca o início do atraso ao
   * entrar em PAST_DUE e limpa ao sair dele (a carência é contada a partir dessa data).
   * Isenta (EXEMPT): `exemptUntil` (null = vitalícia) e `exemptReason` só valem nela e são
   * limpos ao sair dela; a isenção não confirma indicação (não é pagamento; a compra do sistema
   * confirma, em `PurchasesService.confirm`).
   */
  async updateOrganization(
    id: string,
    dto: UpdateOrganizationDto,
    now = new Date(),
  ) {
    const org = await this.prisma.organization.findFirst({
      where: { id },
      include: { plan: { select: { name: true } } },
    });
    if (!org) throw new NotFoundException('Organização não encontrada.');

    const finalStatus = dto.subscriptionStatus ?? org.subscriptionStatus;
    const exemptFields =
      dto.exemptUntil !== undefined || dto.exemptReason !== undefined;
    if (exemptFields && finalStatus !== 'EXEMPT')
      throw new BadRequestException(
        'Data limite e motivo da isenção só valem na situação Isenta.',
      );
    if (dto.exemptUntil && dto.exemptUntil.getTime() <= now.getTime())
      throw new BadRequestException(
        'A data limite da isenção precisa ser no futuro. Para isenção sem prazo, marque Vitalícia.',
      );
    if (dto.planId) {
      const plan = await this.prisma.plan.findFirst({
        where: { id: dto.planId },
      });
      if (!plan) throw new NotFoundException('Plano não encontrado.');
    }

    const data: Prisma.OrganizationUncheckedUpdateInput = {
      ...(dto.planId ? { planId: dto.planId } : {}),
      ...(dto.trialEndsAt !== undefined
        ? { trialEndsAt: dto.trialEndsAt }
        : {}),
    };

    if (dto.subscriptionStatus) {
      data.subscriptionStatus = dto.subscriptionStatus;
      if (dto.pastDueSince === undefined) {
        if (dto.subscriptionStatus === 'PAST_DUE')
          data.pastDueSince = org.pastDueSince ?? new Date();
        else data.pastDueSince = null;
      }
    }
    if (dto.pastDueSince !== undefined) data.pastDueSince = dto.pastDueSince;

    if (finalStatus === 'EXEMPT') {
      if (dto.exemptUntil !== undefined) data.exemptUntil = dto.exemptUntil;
      if (dto.exemptReason !== undefined)
        data.exemptReason = dto.exemptReason?.trim() || null;
    } else if (org.subscriptionStatus === 'EXEMPT') {
      // Saiu da isenção: os campos dela ficam só no histórico.
      data.exemptUntil = null;
      data.exemptReason = null;
    }

    const confirmed = await this.prisma.$transaction(async (tx) => {
      await tx.organization.update({ where: { id }, data });
      // Até a cobrança automática existir, pôr a assinatura em ACTIVE é o "pagou a 1ª mensalidade"
      // que libera a recompensa de quem indicou (na Fase 10, o webhook do pagamento faz isso).
      return dto.subscriptionStatus === 'ACTIVE'
        ? confirmReferral(tx, id)
        : null;
    });
    if (confirmed)
      await notifyReferrer(
        this.prisma,
        this.mail,
        confirmed.referral.id,
        confirmed.grantedMonths,
      );
    await this.notifyOwner(org, dto);
    return this.getOrganization(id);
  }

  /**
   * Um e-mail só por ajuste, para o responsável pela assinatura (item 21 do a_fazer): cancelada;
   * senão paga (entrou em Ativa, o "pagou" enquanto não há cobrança automática; leva o plano novo);
   * senão plano trocado. Salvar a mesma situação de novo não avisa.
   */
  private async notifyOwner(
    before: {
      id: string;
      subscriptionStatus: string;
      planId: string;
      plan: { name: string };
    },
    dto: UpdateOrganizationDto,
  ) {
    const status = dto.subscriptionStatus;
    if (status === 'CANCELED' && before.subscriptionStatus !== 'CANCELED')
      return notifySubscriptionCanceled(this.prisma, this.mail, before.id);
    if (status === 'ACTIVE' && before.subscriptionStatus !== 'ACTIVE')
      return notifySubscriptionPaid(this.prisma, this.mail, before.id);
    if (dto.planId && dto.planId !== before.planId)
      return notifyPlanChanged(
        this.prisma,
        this.mail,
        before.id,
        before.plan.name,
        'platform',
      );
  }

  // ---- Usuários ------------------------------------------------------------------------------------

  async listUsers(query: ListUsersQuery) {
    const where: Prisma.UserWhereInput = {
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: { email: 'asc' },
        ...pageArgs(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(data, total, query.page, query.limit);
  }

  /**
   * Ativa ou desativa o usuário em TODA a plataforma. Ao desativar, as sessões dele são encerradas
   * (o guard já bloqueia o access token na hora). Quem administra uma empresa só revoga acesso.
   */
  async setUserActive(actorId: string, id: string, isActive: boolean) {
    if (id === actorId && !isActive)
      throw new ConflictException('Você não pode desativar o próprio usuário.');
    const user = await this.prisma.user.findFirst({
      where: { id },
      select: { id: true, platformRole: true },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    // Senão, desativar seria um jeito de tirar um administrador sem o PIN e o código.
    if (user.platformRole)
      throw new ConflictException(
        'Esta conta tem acesso à plataforma. Tire o acesso em Administradores antes de desativá-la.',
      );

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { isActive } });
      if (!isActive) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    });
    return this.prisma.user.findFirstOrThrow({
      where: { id },
      select: USER_SELECT,
    });
  }
}
