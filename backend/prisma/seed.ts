/**
 * Cria o primeiro administrador da plataforma, e mais nada (decidido pelo usuário, 2026-12-02).
 *
 *   npm run db:seed
 *
 * Usa PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL e PLATFORM_ADMIN_PASSWORD (temporária: troque em Minha
 * conta) do backend/.env. Sem a senha, mostra o link para criá-la (vale 7 dias, uma vez). Serve também
 * para produção: não há senha padrão, não duplica
 * e não cria outro administrador se já existir um (os demais: Plataforma › Administradores).
 *
 * Planos: o administrador cria em Plataforma › Planos. Dados de demonstração para desenvolver e para
 * os testes de ponta a ponta: `npm run db:seed:demo` (nunca em produção).
 */
import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { AuditContext } from '../src/audit/audit-context';
import { AuthService } from '../src/auth/auth.service';
import { TokenService } from '../src/auth/token.service';
import { createFirstAdmin } from '../src/platform/first-admin';
import { PrismaService } from '../src/prisma/prisma.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const result = await createFirstAdmin(
      {
        prisma: app.get(PrismaService),
        audit: app.get(AuditContext),
        auth: app.get(AuthService),
        tokens: app.get(TokenService),
        appUrl: app.get(ConfigService).getOrThrow<string>('APP_URL'),
      },
      {
        name: process.env.PLATFORM_ADMIN_NAME,
        email: process.env.PLATFORM_ADMIN_EMAIL,
        password: process.env.PLATFORM_ADMIN_PASSWORD,
      },
    );

    if (result.status === 'exists') {
      console.log(
        `Já existe um administrador (${result.email}): nada foi criado. Para dar acesso a outra pessoa, use Plataforma › Administradores.`,
      );
      return;
    }
    console.log(
      result.status === 'pending'
        ? `O administrador ${result.email} já existe e ainda não entrou.`
        : `Administrador pronto: ${result.email}.`,
    );
    if (result.temporaryPassword)
      console.log(
        'Entre com a senha temporária do .env, troque-a em Minha conta e apague PLATFORM_ADMIN_PASSWORD do .env.',
      );
    else if (result.passwordLink)
      console.log(
        `\nAbra o link para criar a senha (vale 7 dias, uma vez; não passe para ninguém):\n${result.passwordLink}\n`,
      );
    else console.log('Entre com a senha que esta conta já tem.');
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
