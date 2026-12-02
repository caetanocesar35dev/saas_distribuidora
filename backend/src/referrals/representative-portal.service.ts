import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  pixKeyEnding,
  REFERRAL_DISCOUNT_MONTHS,
  REFERRAL_DISCOUNT_PERCENT,
  REFERRAL_MAX_MONTHS,
  referralTotals,
} from './referral-rules';
import { UpdatePixKeyDto } from './referrals.dto';

/**
 * Portal do representante (pedido do usuário, 2026-11-27): o representante entra com a conta ligada
 * a ele (`SalesRepresentative.userId`, convite em Plataforma › Representantes), acompanha as
 * indicações feitas com o código dele e mantém a chave Pix.
 *
 * Mostra só o necessário das distribuidoras indicadas (LGPD): o nome, a data do cadastro, a situação
 * da indicação e, enquanto não pagou, se ainda está no teste. Nunca CNPJ, contato, lojas ou
 * faturamento. O motivo do cancelamento é só da plataforma.
 */
@Injectable()
export class RepresentativePortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async overview(representativeId: string) {
    const rep = await this.prisma.salesRepresentative.findFirst({
      where: { id: representativeId },
      select: {
        id: true,
        name: true,
        code: true,
        phone: true,
        email: true,
        pixKey: true,
        pixKeyChangedAt: true,
        referrals: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            confirmedAt: true,
            canceledAt: true,
            commissionInCents: true,
            commissionPaidAt: true,
            confirmedPurchaseId: true,
            confirmedPlan: { select: { name: true } },
            referredOrganization: {
              select: {
                name: true,
                subscriptionStatus: true,
                trialEndsAt: true,
              },
            },
            deletedAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!rep) throw new NotFoundException('Representante não encontrado.');

    const referrals = rep.referrals.filter((r) => r.deletedAt === null);
    return {
      // o que quem se cadastra pelo código ganha (vai na mensagem de divulgação)
      rules: {
        discountPercent: REFERRAL_DISCOUNT_PERCENT,
        discountMonths: REFERRAL_DISCOUNT_MONTHS,
        maxMonths: REFERRAL_MAX_MONTHS,
      },
      id: rep.id,
      name: rep.name,
      code: rep.code,
      phone: rep.phone,
      email: rep.email,
      pixKey: rep.pixKey,
      pixKeyChangedAt: rep.pixKeyChangedAt,
      totals: referralTotals(referrals),
      referrals: referrals.map((r) => ({
        id: r.id,
        organizationName: r.referredOrganization.name,
        createdAt: r.createdAt,
        status: r.status,
        confirmedAt: r.confirmedAt,
        canceledAt: r.canceledAt,
        /** Como pagou pela 1ª vez: assinatura (1ª mensalidade) ou compra do sistema. */
        via:
          r.status === 'CONFIRMED'
            ? r.confirmedPurchaseId
              ? ('PURCHASE' as const)
              : ('SUBSCRIPTION' as const)
            : null,
        planName:
          r.status === 'CONFIRMED' ? (r.confirmedPlan?.name ?? null) : null,
        commissionInCents:
          r.status === 'CONFIRMED' ? r.commissionInCents : null,
        commissionPaidAt: r.commissionPaidAt,
        /** Ainda não pagou e está no teste grátis: até quando (para o representante acompanhar). */
        trialEndsAt:
          r.status === 'PENDING' &&
          r.referredOrganization.subscriptionStatus === 'TRIAL'
            ? r.referredOrganization.trialEndsAt
            : null,
      })),
    };
  }

  /**
   * Troca a chave Pix, confirmando com a senha da conta. Marca `pixKeyChangedAt` (a plataforma vê o
   * aviso antes de pagar) e manda um e-mail de segurança com o fim da chave nova: se alguém entrou
   * na conta e trocou a chave, o representante fica sabendo antes do próximo pagamento.
   */
  async updatePixKey(
    representativeId: string,
    userId: string,
    dto: UpdatePixKeyDto,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId },
      select: { email: true, passwordHash: true },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash)))
      throw new BadRequestException('Senha incorreta.');

    const rep = await this.prisma.salesRepresentative.findFirst({
      where: { id: representativeId },
      select: { name: true, pixKey: true },
    });
    if (!rep) throw new NotFoundException('Representante não encontrado.');

    if (rep.pixKey !== dto.pixKey) {
      await this.prisma.salesRepresentative.update({
        where: { id: representativeId },
        data: { pixKey: dto.pixKey, pixKeyChangedAt: new Date() },
      });
      await this.mail.sendPixKeyChanged(
        user.email,
        rep.name,
        pixKeyEnding(dto.pixKey),
      );
    }
    return this.overview(representativeId);
  }
}
