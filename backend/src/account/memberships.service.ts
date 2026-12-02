import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import { monthInTz } from '../common/utils/month';
import { Env } from '../config/env';
import {
  resumeMemberCosts,
  syncEmployeePlacements,
} from '../expenses/employee-costs';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { PrismaTx } from '../prisma/prisma.extension';
import type { CompanyTenant } from '../common/decorators/access.decorators';
import { InviteMemberDto } from './dto/account.dto';
import { grantGeneralManagerAccess } from './general-manager';
import { assertEmployeeSlot, lockOrganizationLimits } from './plan-limits';

/**
 * Acessos revogados junto com o vínculo: a remoção grava os dois na mesma transação, mas as
 * remoções antigas (e a revogação da última loja) usavam datas separadas por milissegundos.
 */
const REVOKE_WINDOW_MS = 5_000;

function revokedWithMembership(storeRevokedAt: Date, removedAt: Date) {
  const diff = removedAt.getTime() - storeRevokedAt.getTime();
  return diff >= 0 && diff <= REVOKE_WINDOW_MS;
}

const GENERAL_MANAGER_ALL_STORES =
  'O gerente geral é gerente em todas as lojas. Para mudar o papel dele numa loja, desmarque o gerente geral antes.';

/** O gerente geral (que não é dono) não mexe em donos nem em outros gerentes gerais. */
function assertCanManage(
  actor: CompanyTenant,
  target: { isOwner: boolean; isGeneralManager: boolean },
) {
  if (actor.role === 'OWNER') return;
  if (target.isOwner || target.isGeneralManager) {
    throw new ForbiddenException(
      'O gerente geral não pode alterar donos nem outros gerentes gerais.',
    );
  }
}

/**
 * O responsável pela assinatura (quem criou a conta, `Organization.ownerUserId`) não tem os
 * acessos alterados por outra pessoa, nem por outro dono (decisão do usuário, 2026-11-13): um
 * funcionário promovido a dono não consegue tirar o dono original da empresa.
 */
function assertNotBillingOwner(
  actorMembershipId: string,
  membershipId: string,
  target: { isBillingOwner: boolean },
) {
  if (target.isBillingOwner && actorMembershipId !== membershipId) {
    throw new ForbiddenException(
      'Os acessos do responsável pela assinatura só podem ser alterados por ele mesmo.',
    );
  }
}

/** Só o dono dá o papel de dono. */
function assertCanGrantOwner(actor: CompanyTenant) {
  if (actor.role !== 'OWNER')
    throw new ForbiddenException('Só o dono pode dar o papel de dono.');
}

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Membros da empresa com o papel em cada loja (só quem ainda tem acesso a alguma loja). */
  async list(companyId: string) {
    const billingOwnerId = await this.billingOwnerIdOf(companyId);
    const members = await this.prisma.membership.findMany({
      where: { companyId },
      select: {
        id: true,
        isGeneralManager: true,
        user: { select: { id: true, name: true, email: true, isActive: true } },
        employee: { select: { id: true, jobTitle: true, payType: true } },
        stores: {
          where: { deletedAt: null, store: { deletedAt: null } },
          select: {
            storeId: true,
            role: true,
            store: { select: { name: true } },
          },
        },
      },
    });
    return members
      .filter((m) => m.stores.length > 0)
      .map((m) => ({
        membershipId: m.id,
        isGeneralManager: m.isGeneralManager,
        /** Responsável pela assinatura: só ele mesmo altera os próprios acessos. */
        isBillingOwner: m.user.id === billingOwnerId,
        user: m.user,
        /** Cadastro de funcionário (função e forma de pagamento); null = nada anotado ainda. */
        employee: m.employee,
        stores: m.stores
          .map((s) => ({
            storeId: s.storeId,
            storeName: s.store.name,
            role: s.role,
          }))
          .sort((a, b) => a.storeName.localeCompare(b.storeName)),
      }))
      .sort((a, b) => a.user.name.localeCompare(b.user.name));
  }

  /**
   * Convida por e-mail. Usuário novo é criado com senha inutilizável e recebe um link (7 dias)
   * para definir a senha; usuário existente só ganha o vínculo (ou o reativa).
   */
  async invite(
    actor: CompanyTenant,
    inviter: { id: string; name: string },
    dto: InviteMemberDto,
  ) {
    const companyId = actor.companyId;
    const storeIds = dto.stores.map((s) => s.storeId);
    if (new Set(storeIds).size !== storeIds.length) {
      throw new BadRequestException('Cada loja só pode aparecer uma vez.');
    }
    if (dto.stores.some((s) => s.role === 'OWNER')) assertCanGrantOwner(actor);

    const company = await this.prisma.company.findFirst({
      where: { id: companyId },
      select: { razaoSocial: true, nomeFantasia: true, organizationId: true },
    });
    if (!company) throw new NotFoundException('Empresa não encontrada.');

    const validStores = await this.prisma.store.count({
      where: { companyId, id: { in: storeIds } },
    });
    if (validStores !== storeIds.length)
      throw new BadRequestException('Alguma loja não pertence à empresa.');
    // Dar acesso a quem já trabalha sem acesso: o cadastro (salário, diárias) continua o mesmo.
    if (dto.employeeId)
      await this.assertEmployeeWithoutAccess(companyId, dto.employeeId);

    const existing = await this.audit.withDeleted(() =>
      this.prisma.user.findUnique({ where: { email: dto.email } }),
    );
    if (existing?.deletedAt)
      throw new ConflictException(
        'Este e-mail pertence a um usuário removido.',
      );
    if (existing) {
      // Convidar quem já é da equipe muda os papéis dele: valem as mesmas regras de "Alterar papel".
      const current = await this.prisma.membership.findFirst({
        where: { userId: existing.id, companyId },
        select: { id: true },
      });
      if (current) {
        const target = await this.targetOf(companyId, current.id);
        assertNotBillingOwner(actor.membershipId, current.id, target);
        if (target.isGeneralManager)
          throw new ConflictException(GENERAL_MANAGER_ALL_STORES);
        assertCanManage(actor, target);
      }
    }
    // Quem já tem conta mas nunca entrou (convidado antes e não criou a senha) recebe de novo o
    // link para criar a senha: só o login não serviria, porque essa pessoa não tem senha.
    const hasUsedAccount = existing
      ? (await this.audit.withDeleted(() =>
          this.prisma.refreshToken.count({ where: { userId: existing.id } }),
        )) > 0
      : false;
    const passwordHash = existing
      ? null
      : await this.auth.unusablePasswordHash();

    const { membership, user } = await this.prisma.$transaction(async (tx) => {
      // Limite de funcionários do plano: quem já está na equipe não conta de novo.
      await lockOrganizationLimits(tx, company.organizationId);
      await assertEmployeeSlot(
        tx,
        company.organizationId,
        existing?.id ?? null,
        !!dto.employeeId,
      );
      const previous = existing
        ? await this.audit.withDeleted(() =>
            tx.membership.findFirst({
              where: { userId: existing.id, companyId },
              select: { deletedAt: true },
            }),
          )
        : null;
      const user =
        existing ??
        (await tx.user.create({
          data: {
            name: dto.name,
            email: dto.email,
            passwordHash: passwordHash!,
          },
        }));

      // Reativa o vínculo se ele já existiu (a unicidade usuário+empresa é global). Quem volta por
      // convite volta só com as lojas do convite: não como gerente geral.
      const membership = await tx.membership.upsert({
        where: { userId_companyId: { userId: user.id, companyId } },
        create: { userId: user.id, companyId },
        update: { deletedAt: null, isGeneralManager: false },
      });
      for (const s of dto.stores) {
        await tx.membershipStore.upsert({
          where: {
            membershipId_storeId: {
              membershipId: membership.id,
              storeId: s.storeId,
            },
          },
          create: {
            membershipId: membership.id,
            storeId: s.storeId,
            role: s.role,
          },
          update: { role: s.role, deletedAt: null },
        });
      }
      const month = this.currentMonth();
      if (previous?.deletedAt)
        await resumeMemberCosts(
          tx,
          membership.id,
          this.monthOf(previous.deletedAt),
          month,
        );
      if (dto.employeeId)
        await this.linkEmployee(tx, dto.employeeId, membership.id);
      await syncEmployeePlacements(tx, companyId, month);
      return { membership, user };
    });

    const companyName = company.nomeFantasia || company.razaoSocial;
    const appUrl = this.config.get('APP_URL', { infer: true });
    const link = hasUsedAccount
      ? `${appUrl}/login`
      : `${appUrl}/redefinir-senha?token=${encodeURIComponent(
          await this.tokens.signPasswordToken(
            {
              id: user.id,
              passwordHash: existing?.passwordHash ?? passwordHash!,
            },
            '7d',
          ),
        )}`;
    await this.mail.sendInvite(
      user.email,
      user.name,
      companyName,
      inviter.name,
      link,
      hasUsedAccount,
    );

    return {
      membershipId: membership.id,
      userId: user.id,
      invitedNewUser: !existing,
      /** true = foi o link para criar a senha; false = a pessoa já usa o sistema e só entra. */
      passwordSetupSent: !hasUsedAccount,
    };
  }

  /** Define (cria, altera ou reativa) o papel do membro em uma loja. */
  async setRole(
    actor: CompanyTenant,
    membershipId: string,
    storeId: string,
    role: Role,
  ) {
    const companyId = actor.companyId;
    if (membershipId === actor.membershipId) {
      throw new ConflictException('Você não pode alterar o seu próprio papel.');
    }
    await this.assertMembershipAndStore(companyId, membershipId, storeId);
    const target = await this.targetOf(companyId, membershipId);
    assertNotBillingOwner(actor.membershipId, membershipId, target);
    if (target.isGeneralManager)
      throw new ConflictException(GENERAL_MANAGER_ALL_STORES);
    assertCanManage(actor, target);
    if (role === 'OWNER') assertCanGrantOwner(actor);

    const { organizationId, userId } = await this.limitKeysOf(
      companyId,
      membershipId,
    );
    await this.prisma.$transaction(async (tx) => {
      // Quem ficou sem nenhuma loja (a dele foi excluída) volta a contar como funcionário.
      await lockOrganizationLimits(tx, organizationId);
      await assertEmployeeSlot(tx, organizationId, userId);
      await tx.membershipStore.upsert({
        where: { membershipId_storeId: { membershipId, storeId } },
        create: { membershipId, storeId, role },
        update: { role, deletedAt: null },
      });
      await this.assertCompanyKeepsOwner(tx, companyId);
      await syncEmployeePlacements(tx, companyId, this.currentMonth());
    });
    return { message: 'Papel atualizado.' };
  }

  /** Revoga o acesso a uma loja; se era a última, o vínculo com a empresa também é encerrado. */
  async removeFromStore(
    actor: CompanyTenant,
    membershipId: string,
    storeId: string,
  ) {
    const companyId = actor.companyId;
    await this.assertMembershipAndStore(companyId, membershipId, storeId);
    const target = await this.targetOf(companyId, membershipId);
    assertNotBillingOwner(actor.membershipId, membershipId, target);
    if (target.isGeneralManager)
      throw new ConflictException(GENERAL_MANAGER_ALL_STORES);
    assertCanManage(actor, target);

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const revoked = await tx.membershipStore.updateMany({
        where: { membershipId, storeId },
        data: { deletedAt: now },
      });
      if (revoked.count === 0)
        throw new NotFoundException('O membro não tem acesso a esta loja.');

      const remaining = await tx.membershipStore.count({
        where: { membershipId, store: { deletedAt: null } },
      });
      if (remaining === 0) {
        await tx.membership.update({
          where: { id: membershipId },
          data: { deletedAt: now },
        });
      }
      await this.assertCompanyKeepsOwner(tx, companyId);
      await syncEmployeePlacements(tx, companyId, this.currentMonth());
    });
    return { message: 'Acesso revogado.' };
  }

  /** Remove o membro da empresa inteira (todas as lojas). */
  async remove(actor: CompanyTenant, membershipId: string) {
    const companyId = actor.companyId;
    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, companyId },
    });
    if (!membership) throw new NotFoundException('Membro não encontrado.');
    const target = await this.targetOf(companyId, membershipId);
    assertNotBillingOwner(actor.membershipId, membershipId, target);
    assertCanManage(actor, target);

    await this.prisma.$transaction(async (tx) => {
      // A mesma data no vínculo e nos acessos: a reativação devolve exatamente estes acessos.
      const now = new Date();
      await tx.membershipStore.updateMany({
        where: { membershipId },
        data: { deletedAt: now },
      });
      await tx.membership.update({
        where: { id: membershipId },
        data: { deletedAt: now },
      });
      await this.assertCompanyKeepsOwner(tx, companyId);
    });
    return { message: 'Membro removido.' };
  }

  /**
   * Pessoas removidas da empresa (as mais recentes primeiro), com as lojas e os papéis que tinham
   * no momento da remoção (só lojas ativas), para o dono ver e reativar.
   */
  async listRemoved(companyId: string) {
    const members = await this.audit.withDeleted(() =>
      this.prisma.membership.findMany({
        where: { companyId, deletedAt: { not: null } },
        select: {
          id: true,
          deletedAt: true,
          isGeneralManager: true,
          user: {
            select: { id: true, name: true, email: true, isActive: true },
          },
          stores: {
            where: { deletedAt: { not: null }, store: { deletedAt: null } },
            select: {
              storeId: true,
              role: true,
              deletedAt: true,
              store: { select: { name: true } },
            },
          },
        },
        orderBy: { deletedAt: 'desc' },
      }),
    );
    return members.map((m) => ({
      membershipId: m.id,
      isGeneralManager: m.isGeneralManager,
      user: m.user,
      removedAt: m.deletedAt!,
      stores: m.stores
        .filter((s) => revokedWithMembership(s.deletedAt!, m.deletedAt!))
        .map((s) => ({
          storeId: s.storeId,
          storeName: s.store.name,
          role: s.role,
        }))
        .sort((a, b) => a.storeName.localeCompare(b.storeName)),
    }));
  }

  /**
   * Reativa uma pessoa removida com os acessos que ela tinha quando saiu (as lojas revogadas junto
   * com o vínculo). Lojas revogadas antes, uma a uma, não voltam. Se todas essas lojas foram
   * excluídas, não há o que reativar: o dono convida de novo.
   */
  async restore(companyId: string, membershipId: string) {
    const membership = await this.audit.withDeleted(() =>
      this.prisma.membership.findFirst({
        where: { id: membershipId, companyId },
        select: {
          deletedAt: true,
          isGeneralManager: true,
          userId: true,
          company: { select: { organizationId: true } },
        },
      }),
    );
    if (!membership) throw new NotFoundException('Membro não encontrado.');
    const removedAt = membership.deletedAt;
    if (!removedAt)
      throw new ConflictException('A pessoa já faz parte da equipe.');
    const organizationId = membership.company.organizationId;

    await this.audit.withDeleted(() =>
      this.prisma.$transaction(async (tx) => {
        await lockOrganizationLimits(tx, organizationId);
        await assertEmployeeSlot(tx, organizationId, membership.userId);
        const restored = await tx.membershipStore.updateMany({
          where: {
            membershipId,
            deletedAt: {
              gte: new Date(removedAt.getTime() - REVOKE_WINDOW_MS),
              lte: removedAt,
            },
            store: { deletedAt: null },
          },
          data: { deletedAt: null },
        });
        if (restored.count === 0) {
          throw new ConflictException(
            'As lojas que esta pessoa acessava foram excluídas. Convide-a de novo, escolhendo as lojas.',
          );
        }
        await tx.membership.update({
          where: { id: membershipId },
          data: { deletedAt: null },
        });
        // Gerente geral volta gerente em todas as lojas, inclusive as criadas enquanto esteve fora.
        if (membership.isGeneralManager)
          await grantGeneralManagerAccess(tx, companyId, membershipId);
        const month = this.currentMonth();
        await resumeMemberCosts(
          tx,
          membershipId,
          this.monthOf(removedAt),
          month,
        );
        await syncEmployeePlacements(tx, companyId, month);
      }),
    );
    return { message: 'Pessoa reativada na equipe.' };
  }

  /**
   * Marca ou desmarca o gerente geral (só o dono; decisão do usuário, 2026-10-30). Marcar dá
   * MANAGER em todas as lojas (atendente vira gerente). Desmarcar não tira nenhum acesso: a pessoa
   * continua gerente nas lojas, e o dono ajusta os papéis se quiser.
   */
  async setGeneralManager(
    companyId: string,
    actorMembershipId: string,
    membershipId: string,
    isGeneralManager: boolean,
  ) {
    if (membershipId === actorMembershipId)
      throw new ConflictException('Você não pode alterar o seu próprio papel.');
    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, companyId },
      select: { id: true },
    });
    if (!membership) throw new NotFoundException('Membro não encontrado.');
    const target = await this.targetOf(companyId, membershipId);
    assertNotBillingOwner(actorMembershipId, membershipId, target);
    if (isGeneralManager && target.isOwner) {
      throw new ConflictException(
        'Esta pessoa é dona da empresa e já tem acesso total.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // A mesma trava de criar loja: uma loja criada agora também entra no acesso.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'company-stores:' + companyId}))`;
      await tx.membership.update({
        where: { id: membershipId },
        data: { isGeneralManager },
      });
      if (isGeneralManager)
        await grantGeneralManagerAccess(tx, companyId, membershipId);
      await syncEmployeePlacements(tx, companyId, this.currentMonth());
    });
    return {
      message: isGeneralManager
        ? 'Agora é gerente geral: gerente em todas as lojas, com o painel da empresa.'
        : 'Deixou de ser gerente geral. Continua como gerente nas lojas; ajuste os papéis se precisar.',
    };
  }

  /** Se o membro é dono (OWNER em alguma loja ativa), gerente geral ou responsável pela assinatura. */
  private async targetOf(companyId: string, membershipId: string) {
    const [membership, ownerRows, billingOwnerId] = await Promise.all([
      this.prisma.membership.findFirst({
        where: { id: membershipId, companyId },
        select: { isGeneralManager: true, userId: true },
      }),
      this.prisma.membershipStore.count({
        where: { membershipId, role: 'OWNER', store: { deletedAt: null } },
      }),
      this.billingOwnerIdOf(companyId),
    ]);
    return {
      isOwner: ownerRows > 0,
      isGeneralManager: membership?.isGeneralManager ?? false,
      isBillingOwner: !!membership && membership.userId === billingOwnerId,
    };
  }

  private async assertEmployeeWithoutAccess(
    companyId: string,
    employeeId: string,
  ) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, companyId },
      select: { membershipId: true },
    });
    if (!employee) throw new NotFoundException('Funcionário não encontrado.');
    if (employee.membershipId)
      throw new ConflictException('Este funcionário já tem acesso ao sistema.');
  }

  /** Liga o cadastro de quem trabalhava sem acesso ao vínculo novo: as lojas passam a ser as dele. */
  private async linkEmployee(
    tx: PrismaTx,
    employeeId: string,
    membershipId: string,
  ) {
    const other = await tx.employee.findFirst({
      where: { membershipId },
      select: { id: true },
    });
    if (other)
      throw new ConflictException(
        'A pessoa deste e-mail já tem um cadastro de funcionário na empresa.',
      );
    const linked = await tx.employee.updateMany({
      where: { id: employeeId, membershipId: null },
      data: { membershipId, storeId: null },
    });
    if (linked.count === 0)
      throw new ConflictException('Este funcionário já tem acesso ao sistema.');
  }

  private monthOf(date: Date) {
    return monthInTz(date, this.config.get('APP_TIMEZONE', { infer: true }));
  }

  private currentMonth() {
    return this.monthOf(new Date());
  }

  /** Organização da empresa e usuário do vínculo, para a conta do limite de funcionários. */
  private async limitKeysOf(companyId: string, membershipId: string) {
    const membership = await this.prisma.membership.findFirstOrThrow({
      where: { id: membershipId, companyId },
      select: { userId: true, company: { select: { organizationId: true } } },
    });
    return {
      organizationId: membership.company.organizationId,
      userId: membership.userId,
    };
  }

  /** Usuário responsável pela assinatura da organização da empresa. */
  private async billingOwnerIdOf(companyId: string) {
    const company = await this.prisma.company.findFirst({
      where: { id: companyId },
      select: { organization: { select: { ownerUserId: true } } },
    });
    return company?.organization.ownerUserId ?? null;
  }

  private async assertMembershipAndStore(
    companyId: string,
    membershipId: string,
    storeId: string,
  ) {
    const [membership, store] = await Promise.all([
      this.prisma.membership.findFirst({
        where: { id: membershipId, companyId },
      }),
      this.prisma.store.findFirst({ where: { id: storeId, companyId } }),
    ]);
    if (!membership) throw new NotFoundException('Membro não encontrado.');
    if (!store) throw new NotFoundException('Loja não encontrada.');
  }

  /** Depois de qualquer alteração, a empresa precisa continuar com pelo menos um OWNER. */
  private async assertCompanyKeepsOwner(tx: PrismaTx, companyId: string) {
    const owners = await tx.membershipStore.count({
      where: {
        role: 'OWNER',
        store: { deletedAt: null, companyId },
        membership: { deletedAt: null, companyId },
      },
    });
    if (owners === 0) {
      throw new ConflictException(
        'A empresa precisa ter pelo menos um dono (OWNER).',
      );
    }
  }
}
