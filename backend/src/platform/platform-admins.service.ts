import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlatformRole } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import type { AuthUser } from '../common/decorators/access.decorators';
import { Env } from '../config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminConfirmations, PIN_LOCK_MS } from './admin-confirmations';
import { RequestAdminChangeDto } from './dto/admins.dto';

/** A mudança guardada até o código ser confirmado. */
export type AdminChange =
  | { action: 'GRANT'; email: string; name: string; role: PlatformRole }
  | { action: 'CHANGE_ROLE'; userId: string; role: PlatformRole }
  | { action: 'REVOKE'; userId: string };

export const PLATFORM_ROLE_NAME: Record<PlatformRole, string> = {
  SUPERADMIN: 'Administrador',
  SUPPORT: 'Suporte',
};

/** Quem está na plataforma e como mudou, para os avisos por e-mail. */
interface ChangeResult {
  userId: string;
  name: string;
  email: string;
  /** Frase do aviso: "João (joao@x.com) agora é Administrador." */
  text: string;
  message: string;
  passwordSetupSent?: boolean;
}

/** "ma***@gmail.com": mostra para onde o código foi sem expor o e-mail inteiro. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}***@${domain}`;
}

/**
 * Administradores da plataforma (decidido pelo usuário, 2026-12-02). Toda mudança exige o PIN do
 * `.env` e o código mandado para o e-mail de quem pede (`AdminConfirmations`). O administrador
 * mais antigo é a conta principal: ninguém troca o papel dele nem tira o acesso. Cada mudança avisa
 * todos os administradores por e-mail.
 */
@Injectable()
export class PlatformAdminsService {
  private readonly logger = new Logger(PlatformAdminsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly config: ConfigService<Env, true>,
    private readonly confirmations: AdminConfirmations<AdminChange>,
  ) {}

  async list() {
    const [users, primaryId] = await Promise.all([
      this.prisma.user.findMany({
        where: { platformRole: { not: null } },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          platformRole: true,
          createdAt: true,
          refreshTokens: { select: { id: true }, take: 1 },
        },
        orderBy: { name: 'asc' },
      }),
      this.primaryId(),
    ]);
    return {
      /** false = falta PLATFORM_ADMIN_PIN no servidor: a tela não deixa mudar nada. */
      pinConfigured: this.confirmations.configured,
      admins: users
        .map(({ refreshTokens, ...user }) => ({
          ...user,
          isPrimary: user.id === primaryId,
          /** Convidado que ainda não entrou no sistema. */
          invited: refreshTokens.length === 0,
        }))
        .sort(
          (a, b) =>
            Number(b.isPrimary) - Number(a.isPrimary) ||
            a.name.localeCompare(b.name),
        ),
    };
  }

  /** 1º passo: confere o PIN e a mudança, e manda o código para o e-mail de quem pediu. */
  async request(actor: AuthUser, dto: RequestAdminChangeDto) {
    const check = this.confirmations.checkPin(actor.id, dto.pin);
    if (check === 'JUST_LOCKED') {
      await this.warnLocked(actor);
      throw new HttpException(
        `PIN errado muitas vezes. Por segurança, tente de novo em ${PIN_LOCK_MS / 60_000} minutos. Os administradores foram avisados por e-mail.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (check === 'WRONG') throw new BadRequestException('PIN incorreto.');

    const change = this.toChange(dto);
    const description = await this.validate(actor, change);
    const { id, code, expiresAt } = this.confirmations.issue(actor.id, change);

    const env = this.config.get('NODE_ENV', { infer: true });
    if (env === 'development')
      this.logger.log(`Código de confirmação (só em desenvolvimento): ${code}`);
    const sent = await this.mail.sendAdminCode(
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

  /** 2º passo: confere o código e executa exatamente a mudança pedida. */
  async confirm(actor: AuthUser, id: string, code: string) {
    const change = this.confirmations.consume(actor.id, id, code);
    // O mundo pode ter mudado desde o pedido: as regras valem de novo.
    await this.validate(actor, change);
    const result =
      change.action === 'GRANT'
        ? await this.grant(change)
        : change.action === 'CHANGE_ROLE'
          ? await this.changeRole(change)
          : await this.revoke(change);
    await this.announce(actor, result);
    return {
      message: result.message,
      passwordSetupSent: result.passwordSetupSent ?? false,
    };
  }

  // ---- Regras ----------------------------------------------------------------------------------

  private toChange(dto: RequestAdminChangeDto): AdminChange {
    if (dto.action === 'GRANT')
      return {
        action: 'GRANT',
        email: dto.adminEmail!,
        name: dto.name!,
        role: dto.role!,
      };
    if (dto.action === 'CHANGE_ROLE')
      return { action: 'CHANGE_ROLE', userId: dto.userId!, role: dto.role! };
    return { action: 'REVOKE', userId: dto.userId! };
  }

  /** Confere se a mudança pode ser feita e a descreve (vai no e-mail do código). */
  private async validate(
    actor: AuthUser,
    change: AdminChange,
  ): Promise<string> {
    if (change.action === 'GRANT') {
      const existing = await this.findByEmail(change.email);
      if (existing?.deletedAt)
        throw new ConflictException(
          'Este e-mail pertence a um usuário removido.',
        );
      if (existing && !existing.isActive)
        throw new ConflictException(
          'Este e-mail pertence a uma conta desativada.',
        );
      if (existing?.platformRole)
        throw new ConflictException(
          `${existing.name} já tem acesso à plataforma. Troque o papel na lista.`,
        );
      return `dar acesso de ${PLATFORM_ROLE_NAME[change.role]} a ${existing?.name ?? change.name} (${change.email})`;
    }

    const target = await this.prisma.user.findFirst({
      where: { id: change.userId, platformRole: { not: null } },
      select: { id: true, name: true, email: true, platformRole: true },
    });
    if (!target) throw new NotFoundException('Administrador não encontrado.');
    if (target.id === actor.id)
      throw new ConflictException(
        'Você não pode mudar o seu próprio acesso à plataforma.',
      );
    if (target.id === (await this.primaryId()))
      throw new ConflictException(
        'Esta é a conta principal da plataforma: o acesso dela é protegido.',
      );
    if (change.action === 'REVOKE')
      return `tirar o acesso à plataforma de ${target.name} (${target.email})`;
    if (target.platformRole === change.role)
      throw new ConflictException(
        `${target.name} já tem o papel ${PLATFORM_ROLE_NAME[change.role]}.`,
      );
    return `mudar ${target.name} (${target.email}) para ${PLATFORM_ROLE_NAME[change.role]}`;
  }

  /**
   * Conta principal: quem é administrador há mais tempo, pelo histórico (não pela idade da conta:
   * um sócio que já tinha conta antes não vira a principal). Só leitura do histórico.
   */
  async primaryId(): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT u.id
      FROM tb_users u
      JOIN th_user_history h ON h.id = u.id
      WHERE u."platformRole" = 'SUPERADMIN'
        AND u."deletedAt" IS NULL
        AND h."platformRole" = 'SUPERADMIN'
      ORDER BY h."historyStart" ASC, u."createdAt" ASC
      LIMIT 1`;
    return rows[0]?.id ?? null;
  }

  // ---- Execução --------------------------------------------------------------------------------

  private async grant(
    change: Extract<AdminChange, { action: 'GRANT' }>,
  ): Promise<ChangeResult> {
    const existing = await this.findByEmail(change.email);
    const hasUsedAccount = existing
      ? (await this.audit.withDeleted(() =>
          this.prisma.refreshToken.count({ where: { userId: existing.id } }),
        )) > 0
      : false;
    const passwordHash =
      existing?.passwordHash ?? (await this.auth.unusablePasswordHash());
    const user = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: { platformRole: change.role },
          select: { id: true, name: true, email: true },
        })
      : await this.prisma.user.create({
          data: {
            name: change.name,
            email: change.email,
            passwordHash,
            platformRole: change.role,
          },
          select: { id: true, name: true, email: true },
        });

    const appUrl = this.config.get('APP_URL', { infer: true });
    const link = hasUsedAccount
      ? `${appUrl}/login`
      : `${appUrl}/redefinir-senha?token=${encodeURIComponent(
          await this.tokens.signPasswordToken(
            { id: user.id, passwordHash },
            '7d',
          ),
        )}`;
    const roleName = PLATFORM_ROLE_NAME[change.role];
    await this.mail.sendAdminInvite(
      user.email,
      user.name,
      roleName,
      link,
      hasUsedAccount,
    );
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      text: `${user.name} (${user.email}) agora tem acesso à plataforma como ${roleName}.`,
      message: `${user.name} agora tem acesso como ${roleName}.`,
      passwordSetupSent: !hasUsedAccount,
    };
  }

  private async changeRole(
    change: Extract<AdminChange, { action: 'CHANGE_ROLE' }>,
  ): Promise<ChangeResult> {
    const user = await this.prisma.user.update({
      where: { id: change.userId },
      data: { platformRole: change.role },
      select: { id: true, name: true, email: true },
    });
    const roleName = PLATFORM_ROLE_NAME[change.role];
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      text: `${user.name} (${user.email}) agora é ${roleName} na plataforma.`,
      message: `${user.name} agora é ${roleName}.`,
    };
  }

  /** Tira o papel e encerra as sessões. A conta continua (pode ser também dona de uma loja). */
  private async revoke(
    change: Extract<AdminChange, { action: 'REVOKE' }>,
  ): Promise<ChangeResult> {
    const user = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: change.userId },
        data: { platformRole: null },
        select: { id: true, name: true, email: true },
      });
      await tx.refreshToken.updateMany({
        where: { userId: change.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return updated;
    });
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      text: `${user.name} (${user.email}) não tem mais acesso à plataforma.`,
      message: `${user.name} não tem mais acesso à plataforma.`,
    };
  }

  // ---- Avisos ----------------------------------------------------------------------------------

  /** Todos os administradores (e quem foi mudado) recebem o aviso de segurança. */
  private async announce(actor: AuthUser, result: ChangeResult) {
    const recipients = new Map<string, string>(
      (await this.activeAdmins()).map((a) => [a.email, a.name]),
    );
    recipients.set(result.email, result.name);
    for (const [email, name] of recipients)
      await this.mail.sendAdminChanged(email, name, result.text, actor.name);
  }

  private async warnLocked(actor: AuthUser) {
    for (const admin of await this.activeAdmins())
      await this.mail.sendAdminPinLocked(
        admin.email,
        admin.name,
        `${actor.name} (${actor.email})`,
      );
  }

  private activeAdmins() {
    return this.prisma.user.findMany({
      where: { platformRole: 'SUPERADMIN', isActive: true },
      select: { name: true, email: true },
    });
  }

  private findByEmail(email: string) {
    return this.audit.withDeleted(() =>
      this.prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          passwordHash: true,
          isActive: true,
          deletedAt: true,
          platformRole: true,
        },
      }),
    );
  }
}
