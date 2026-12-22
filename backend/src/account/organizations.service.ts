import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { notifyPlanChanged } from './billing-notices';
import {
  countEmployees,
  countStores,
  lockOrganizationLimits,
  planFitProblem,
} from './plan-limits';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Organizações em que o usuário é o responsável ou tem acesso por alguma company. */
  async mine(userId: string) {
    const orgs = await this.prisma.organization.findMany({
      where: {
        OR: [
          { ownerUserId: userId },
          {
            companies: {
              some: {
                deletedAt: null,
                memberships: { some: { userId, deletedAt: null } },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        ownerUserId: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        pastDueSince: true,
        exemptUntil: true,
        plan: {
          select: {
            id: true,
            name: true,
            maxStores: true,
            maxEmployees: true,
          },
        },
        companies: {
          where: { deletedAt: null },
          select: {
            id: true,
            razaoSocial: true,
            nomeFantasia: true,
            _count: { select: { stores: { where: { deletedAt: null } } } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return Promise.all(
      orgs.map(async ({ ownerUserId, companies, ...org }) => ({
        ...org,
        companies: companies.map(({ _count, ...company }) => ({
          ...company,
          storeCount: _count.stores,
        })),
        // O que a organização usa do plano: a tela de troca mostra o que cabe em cada plano.
        usage: {
          stores: await countStores(this.prisma, org.id),
          employees: await countEmployees(this.prisma, org.id),
        },
        isBillingOwner: ownerUserId === userId,
      })),
    );
  }

  /**
   * Troca de plano pelo próprio responsável (decisão do usuário, 2026-10-30): upgrade e downgrade
   * valem na hora; enquanto a cobrança automática não existe, o valor novo vale para a próxima
   * cobrança. O downgrade é recusado se a organização tiver mais lojas ou mais funcionários do que
   * o plano novo permite (decidido pelo usuário, 2026-11-27). Plano gratuito (o Trial) é só para o
   * período de teste: não dá para escolhê-lo aqui. A situação da assinatura não muda.
   */
  async changePlan(organizationId: string, planId: string) {
    const [org, plan] = await Promise.all([
      this.prisma.organization.findFirst({
        where: { id: organizationId },
        select: {
          planId: true,
          subscriptionStatus: true,
          plan: { select: { name: true } },
        },
      }),
      this.prisma.plan.findFirst({
        where: { id: planId },
        select: {
          id: true,
          name: true,
          priceInCents: true,
          maxStores: true,
          maxEmployees: true,
        },
      }),
    ]);
    if (!org) throw new NotFoundException('Organização não encontrada.');
    if (!plan) throw new NotFoundException('Plano não encontrado.');
    // A isenta tem o plano combinado com a plataforma (decisão do usuário, 2026-11-22): sem isso,
    // subiria para o maior plano sem pagar.
    if (org.subscriptionStatus === 'EXEMPT')
      throw new ForbiddenException(
        'Sua conta é isenta de mensalidade: para mudar de plano, fale com o suporte.',
      );
    if (org.planId === plan.id)
      throw new ConflictException(`Você já está no plano ${plan.name}.`);
    if (plan.priceInCents === 0) {
      throw new ConflictException(
        `O plano ${plan.name} é só para o período de teste. Escolha um plano pago.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // A mesma trava de criar loja e convidar: ninguém aumenta a conta no meio da conferência.
      await lockOrganizationLimits(tx, organizationId);
      const problem = await planFitProblem(tx, organizationId, plan);
      if (problem) throw new ConflictException(problem);
      await tx.organization.update({
        where: { id: organizationId },
        data: { planId: plan.id },
      });
    });
    await notifyPlanChanged(
      this.prisma,
      this.mail,
      organizationId,
      org.plan.name,
      'owner',
    );
    return { message: `Plano alterado para ${plan.name}.`, plan };
  }
}
