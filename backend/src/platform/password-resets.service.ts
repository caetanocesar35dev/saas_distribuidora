import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth/auth.service';
import type { AuthUser } from '../common/decorators/access.decorators';
import { Env } from '../config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminConfirmations } from './admin-confirmations';
import { maskEmail } from './platform-admins.service';

/**
 * Senha que a plataforma põe em quem esqueceu a senha e perdeu o acesso ao e-mail (decidido pelo
 * usuário, 2026-12-14). É sempre a mesma, por isso a pessoa é obrigada a criar uma nova no primeiro
 * acesso (`User.mustChangePassword`, conferido pelo `AuthGuard`).
 */
export const PLATFORM_RESET_PASSWORD = 'SenhaDistribuidora123!';

/** Instância própria das confirmações (pedidos e limites separados dos de mexer nos administradores). */
export const PASSWORD_RESET_CONFIRMATIONS = Symbol(
  'PASSWORD_RESET_CONFIRMATIONS',
);

export interface PasswordResetChange {
  userId: string;
}

/**
 * Redefinir a senha pela plataforma (item 38 do `docs/a_fazer.md`; decidido pelo usuário,
 * 2026-12-14): para quem esqueceu a senha e também perdeu o acesso ao e-mail, então o "Esqueci a
 * senha" não serve. Administrador ou suporte pedem, recebem um código no próprio e-mail (10 minutos,
 * uma vez, só para aquele usuário) e confirmam. A senha vira `PLATFORM_RESET_PASSWORD`, as sessões
 * são encerradas e a pessoa cria uma senha nova ao entrar. Sem PIN (só o código).
 *
 * Contas com acesso à plataforma ficam de fora (409): senão seria um jeito de entrar na conta de
 * outro administrador sem o PIN.
 */
@Injectable()
export class PasswordResetsService {
  private readonly logger = new Logger(PasswordResetsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly mail: MailService,
    private readonly config: ConfigService<Env, true>,
    @Inject(PASSWORD_RESET_CONFIRMATIONS)
    private readonly confirmations: AdminConfirmations<PasswordResetChange>,
  ) {}

  /** 1º passo: confere o usuário e manda o código para o e-mail de quem pediu. */
  async request(actor: AuthUser, userId: string) {
    const target = await this.validate(actor, userId);
    const description = `redefinir a senha de ${target.name} (${target.email})`;
    const { id, code, expiresAt } = this.confirmations.issue(actor.id, {
      userId,
    });

    const env = this.config.get('NODE_ENV', { infer: true });
    if (env === 'development')
      this.logger.log(`Código de confirmação (só em desenvolvimento): ${code}`);
    const sent = await this.mail.sendPasswordResetCode(
      actor.email,
      actor.name,
      code,
      description,
    );
    if (!sent && env === 'production') {
      this.confirmations.discard(actor.id);
      throw new ServiceUnavailableException(
        'Não foi possível mandar o código por e-mail. Tente de novo em instantes.',
      );
    }
    return { id, expiresAt, sentTo: maskEmail(actor.email), description };
  }

  /** 2º passo: confere o código e redefine a senha do usuário pedido. */
  async confirm(actor: AuthUser, id: string, code: string) {
    const { userId } = this.confirmations.consume(actor.id, id, code);
    // O usuário pode ter mudado desde o pedido: as regras valem de novo.
    const target = await this.validate(actor, userId);
    const passwordHash = await this.auth.hashPassword(PLATFORM_RESET_PASSWORD);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: true },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    await this.mail.sendPasswordResetByPlatform(target.email, target.name);
    this.logger.log(
      `Senha de ${target.email} redefinida pela plataforma (${actor.email}).`,
    );
    return {
      message: `A senha de ${target.name} foi redefinida.`,
      email: target.email,
      password: PLATFORM_RESET_PASSWORD,
    };
  }

  private async validate(actor: AuthUser, userId: string) {
    const target = await this.prisma.user.findFirst({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        platformRole: true,
      },
    });
    if (!target) throw new NotFoundException('Usuário não encontrado.');
    if (target.id === actor.id)
      throw new ConflictException(
        'Para trocar a sua própria senha, use Minha conta.',
      );
    if (target.platformRole)
      throw new ConflictException(
        'Esta conta tem acesso à plataforma: a senha dela não é redefinida por aqui.',
      );
    if (!target.isActive)
      throw new ConflictException(
        'Esta conta está desativada. Ative o usuário antes de redefinir a senha.',
      );
    return target;
  }
}
