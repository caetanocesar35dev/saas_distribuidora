import { ConflictException } from '@nestjs/common';
import { PrismaTx } from '../prisma/prisma.extension';

/**
 * Limites do plano (decidido pelo usuário, 2026-11-27): lojas e funcionários da organização, que
 * tem uma só empresa. A conta é da organização inteira, para valer também nas contas antigas que
 * ainda têm mais de uma empresa.
 *
 * Funcionário = quem tem acesso a pelo menos uma loja ativa (a mesma regra da tela Equipe),
 * inclusive o convidado que ainda não entrou, e também quem trabalha sem acesso ao sistema (cadastro
 * de funcionário; decidido pelo usuário, 2026-12-02). O responsável pela assinatura não conta e quem foi
 * removido também não.
 */

/** Trava os limites da organização na transação: ninguém convida ou cria loja no meio da conta. */
export async function lockOrganizationLimits(
  tx: PrismaTx,
  organizationId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'org-limits:' + organizationId}))`;
}

// Os filtros de `deletedAt` são explícitos: as contas também rodam dentro de `withDeleted` (reativar
// loja ou pessoa), onde a extensão do Prisma não os põe sozinha.

export function countStores(tx: PrismaTx, organizationId: string) {
  return tx.store.count({
    where: { deletedAt: null, company: { organizationId, deletedAt: null } },
  });
}

/** Ids dos usuários com acesso que contam no limite (sem o responsável pela assinatura). */
async function employeeIds(
  tx: PrismaTx,
  organizationId: string,
): Promise<string[]> {
  const org = await tx.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { ownerUserId: true },
  });
  const rows = await tx.membership.findMany({
    where: {
      deletedAt: null,
      userId: { not: org.ownerUserId },
      company: { organizationId, deletedAt: null },
      stores: { some: { deletedAt: null, store: { deletedAt: null } } },
    },
    select: { userId: true },
    distinct: ['userId'],
  });
  return rows.map((r) => r.userId);
}

/** Funcionários sem acesso ao sistema (faxineira, entregador...). */
function countWithoutAccess(tx: PrismaTx, organizationId: string) {
  return tx.employee.count({
    where: {
      deletedAt: null,
      membershipId: null,
      company: { organizationId, deletedAt: null },
    },
  });
}

export async function countEmployees(tx: PrismaTx, organizationId: string) {
  const ids = await employeeIds(tx, organizationId);
  return ids.length + (await countWithoutAccess(tx, organizationId));
}

/** Plano de uma organização, com os limites. */
function planOf(tx: PrismaTx, organizationId: string) {
  return tx.organization
    .findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        ownerUserId: true,
        plan: { select: { name: true, maxStores: true, maxEmployees: true } },
      },
    })
    .then((o) => ({ ...o.plan, ownerUserId: o.ownerUserId }));
}

/** Cabe mais uma loja? Use dentro da transação, depois de `lockOrganizationLimits`. */
export async function assertStoreSlot(
  tx: PrismaTx,
  organizationId: string,
  action = 'criar outra',
) {
  const plan = await planOf(tx, organizationId);
  if (plan.maxStores === null) return;
  if ((await countStores(tx, organizationId)) >= plan.maxStores) {
    throw new ConflictException(
      `O plano ${plan.name} permite ${plan.maxStores} loja(s). Para ${action}, exclua uma loja ou mude de plano.`,
    );
  }
}

/**
 * Cabe mais esta pessoa na equipe? Quem já conta (ou é o responsável pela assinatura) sempre passa:
 * mudar o papel ou dar mais uma loja a quem já está na equipe não aumenta a conta. `userId` null = um
 * funcionário sem acesso. `replacing` = a pessoa já conta como funcionário sem acesso e vai ganhar
 * acesso (a vaga é a mesma). Use dentro da transação, depois de `lockOrganizationLimits`.
 */
export async function assertEmployeeSlot(
  tx: PrismaTx,
  organizationId: string,
  userId: string | null,
  replacing = false,
) {
  const plan = await planOf(tx, organizationId);
  if (plan.maxEmployees === null || userId === plan.ownerUserId || replacing)
    return;
  const ids = await employeeIds(tx, organizationId);
  if (userId && ids.includes(userId)) return;
  const total = ids.length + (await countWithoutAccess(tx, organizationId));
  if (total >= plan.maxEmployees) {
    throw new ConflictException(
      `O plano ${plan.name} permite ${plan.maxEmployees} funcionário(s) além do responsável pela assinatura, e a equipe já está completa. Remova alguém ou mude de plano.`,
    );
  }
}

/**
 * O que a organização usa cabe no plano? Devolve o motivo quando não cabe (troca de plano).
 */
export async function planFitProblem(
  tx: PrismaTx,
  organizationId: string,
  plan: { name: string; maxStores: number | null; maxEmployees: number | null },
): Promise<string | null> {
  const stores = await countStores(tx, organizationId);
  const employees = await countEmployees(tx, organizationId);
  if (plan.maxStores !== null && stores > plan.maxStores) {
    return `O plano ${plan.name} permite ${plan.maxStores} loja(s) e você tem ${stores}. Exclua lojas antes de mudar para ele.`;
  }
  if (plan.maxEmployees !== null && employees > plan.maxEmployees) {
    return `O plano ${plan.name} permite ${plan.maxEmployees} funcionário(s) e sua equipe tem ${employees} (sem contar você). Remova pessoas da equipe antes de mudar para ele.`;
  }
  return null;
}
