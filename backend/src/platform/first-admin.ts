import { isEmail } from 'class-validator';
import { AuditContext } from '../audit/audit-context';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import {
  isValidPersonName,
  PERSON_NAME_MESSAGE,
} from '../common/utils/person-name';
import { PrismaService } from '../prisma/prisma.service';

/** A mesma regra da senha do sistema. */
const MIN_PASSWORD = 8;

export interface FirstAdminDeps {
  prisma: PrismaService;
  audit: AuditContext;
  auth: AuthService;
  tokens: TokenService;
  appUrl: string;
}

export interface FirstAdminResult {
  /** created/promoted = virou administrador agora; pending = já era, mas nunca entrou; exists = nada a fazer. */
  status: 'created' | 'promoted' | 'pending' | 'exists';
  email: string;
  /** Link (7 dias) para criar a senha; null quando já há senha (do .env ou a que a conta tinha). */
  passwordLink: string | null;
  /** A senha temporária do .env está valendo: precisa ser trocada depois de entrar. */
  temporaryPassword: boolean;
}

/**
 * Cria o PRIMEIRO administrador da plataforma (`npm run db:seed`). Só funciona enquanto não existe
 * nenhum: os outros são criados em Plataforma › Administradores, com o PIN e o código. A senha vem do
 * `.env` (temporária, escolhida pelo usuário, 2026-12-02); sem ela, a conta nasce com senha inutilizável
 * e o comando devolve o link para criar a senha. Nunca há senha padrão no código.
 *
 * Rodar de novo não duplica: se o administrador é o mesmo e ainda não entrou, vale a senha de agora (ou
 * um link novo). Depois que ele entrou, o comando não mexe mais em nada.
 */
export async function createFirstAdmin(
  deps: FirstAdminDeps,
  input: {
    name: string | undefined;
    email: string | undefined;
    password?: string;
  },
): Promise<FirstAdminResult> {
  const { prisma, audit, auth, tokens, appUrl } = deps;
  const name = input.name?.trim() ?? '';
  const email = input.email?.trim().toLowerCase() ?? '';
  if (!name || !email)
    throw new Error(
      'Preencha PLATFORM_ADMIN_NAME e PLATFORM_ADMIN_EMAIL no .env do backend.',
    );
  if (!isValidPersonName(name))
    throw new Error(`PLATFORM_ADMIN_NAME inválido. ${PERSON_NAME_MESSAGE}`);
  if (!isEmail(email)) throw new Error('PLATFORM_ADMIN_EMAIL inválido.');
  const password = input.password ?? '';
  if (password && (password.length < MIN_PASSWORD || password.length > 72))
    throw new Error(
      `PLATFORM_ADMIN_PASSWORD inválida: use de ${MIN_PASSWORD} a 72 caracteres.`,
    );

  const link = async (user: { id: string; passwordHash: string }) =>
    `${appUrl}/redefinir-senha?token=${encodeURIComponent(
      await tokens.signPasswordToken(user, '7d'),
    )}`;

  return audit.runAsSystem('seed', async () => {
    const user = await audit.withDeleted(() =>
      prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          passwordHash: true,
          isActive: true,
          deletedAt: true,
          platformRole: true,
        },
      }),
    );
    const hasEntered =
      !!user &&
      (await audit.withDeleted(() =>
        prisma.refreshToken.count({ where: { userId: user.id } }),
      )) > 0;

    const admin = await prisma.user.findFirst({
      where: { platformRole: 'SUPERADMIN' },
      select: { email: true },
      orderBy: { createdAt: 'asc' },
    });
    const isPending = user?.platformRole === 'SUPERADMIN' && !hasEntered;
    if (admin && !isPending)
      return {
        status: 'exists',
        email: admin.email,
        passwordLink: null,
        temporaryPassword: false,
      };
    if (user?.deletedAt)
      throw new Error(`${email} pertence a um usuário removido.`);
    if (user && !user.isActive)
      throw new Error(`${email} pertence a uma conta desativada.`);

    // Quem já usa o sistema continua com a senha que tem.
    if (user && hasEntered) {
      await prisma.user.update({
        where: { id: user.id },
        data: { platformRole: 'SUPERADMIN' },
      });
      return {
        status: 'promoted',
        email,
        passwordLink: null,
        temporaryPassword: false,
      };
    }

    const passwordHash = password
      ? await auth.hashPassword(password)
      : (user?.passwordHash ?? (await auth.unusablePasswordHash()));
    const saved = user
      ? await prisma.user.update({
          where: { id: user.id },
          data: { platformRole: 'SUPERADMIN', passwordHash },
          select: { id: true, passwordHash: true },
        })
      : await prisma.user.create({
          data: { name, email, passwordHash, platformRole: 'SUPERADMIN' },
          select: { id: true, passwordHash: true },
        });
    return {
      status: isPending ? 'pending' : user ? 'promoted' : 'created',
      email,
      passwordLink: password ? null : await link(saved),
      temporaryPassword: !!password,
    };
  });
}
