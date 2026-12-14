import * as bcrypt from 'bcryptjs';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { createFirstAdmin } from './first-admin';

describe('primeiro administrador (npm run db:seed)', () => {
  let ctx: ServiceTestContext;
  let tokens: TokenService;

  beforeAll(async () => {
    ctx = await createServiceTest([AuthService, TokenService]);
    tokens = ctx.module.get(TokenService);
  });
  beforeEach(() => ctx.reset());
  afterAll(() => ctx.close());

  const run = (name?: string, email?: string, password?: string) =>
    createFirstAdmin(
      {
        prisma: ctx.prisma,
        audit: ctx.audit,
        auth: ctx.module.get(AuthService),
        tokens,
        appUrl: 'https://app.teste',
      },
      { name, email, password },
    );
  const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;

  it('cria só o administrador, sem senha padrão e com o link para criar a senha', async () => {
    const result = await run('Dono do Sistema', ' Dono@Sistema.com ');
    expect(result).toMatchObject({
      status: 'created',
      email: 'dono@sistema.com',
    });
    const user = await ctx.prisma.user.findFirstOrThrow();
    expect(user).toMatchObject({
      name: 'Dono do Sistema',
      email: 'dono@sistema.com',
      platformRole: 'SUPERADMIN',
      modifierId: 'system',
      modifiedEndpoint: 'seed',
    });
    expect(result.passwordLink).toMatch(
      /^https:\/\/app\.teste\/redefinir-senha\?token=/,
    );
    expect(
      await tokens.verifyPasswordToken(tokenOf(result.passwordLink!), user),
    ).toBe(true);
    // nada além do administrador
    expect(await ctx.prisma.user.count()).toBe(1);
    expect(await ctx.prisma.plan.count()).toBe(0);
    expect(await ctx.prisma.organization.count()).toBe(0);
  });

  it('rodar de novo não duplica: dá um link novo enquanto ele não entrou', async () => {
    await run('Dono', 'dono@sistema.com');
    const again = await run('Dono', 'dono@sistema.com');
    expect(again.status).toBe('pending');
    expect(again.passwordLink).not.toBeNull();

    const user = await ctx.prisma.user.findFirstOrThrow();
    await ctx.asRequest(() => tokens.issueSession(user.id), {
      userId: user.id,
      endpoint: 'POST /api/auth/login',
    });
    expect(await run('Dono', 'dono@sistema.com')).toMatchObject({
      status: 'exists',
      passwordLink: null,
    });
    expect(await ctx.prisma.user.count()).toBe(1);
  });

  it('com um administrador, não cria outro: os demais são pela tela', async () => {
    await run('Dono', 'dono@sistema.com');
    expect(await run('Outro', 'outro@sistema.com', 'Senha@123')).toEqual({
      status: 'exists',
      email: 'dono@sistema.com',
      passwordLink: null,
      temporaryPassword: false,
    });
    expect(await ctx.prisma.user.count()).toBe(1);
  });

  it('e-mail que já tem conta vira administrador com a mesma senha', async () => {
    const user = await ctx.factory.user({ email: 'dono@sistema.com' });
    await ctx.asRequest(() => tokens.issueSession(user.id), {
      userId: user.id,
      endpoint: 'POST /api/auth/login',
    });
    expect(await run('Dono', 'dono@sistema.com')).toMatchObject({
      status: 'promoted',
      passwordLink: null,
    });
    expect(await ctx.prisma.user.findFirstOrThrow()).toMatchObject({
      passwordHash: user.passwordHash,
      platformRole: 'SUPERADMIN',
    });
  });

  it('recusa dados faltando ou inválidos e conta desativada', async () => {
    await expect(run()).rejects.toThrow(/PLATFORM_ADMIN_NAME/);
    await expect(run('Dono 2', 'dono@sistema.com')).rejects.toThrow(
      /PLATFORM_ADMIN_NAME inválido/,
    );
    await expect(run('Dono', 'dono')).rejects.toThrow(
      /PLATFORM_ADMIN_EMAIL inválido/,
    );
    await ctx.factory.user({ email: 'off@sistema.com', isActive: false });
    await expect(run('Dono', 'off@sistema.com')).rejects.toThrow(/desativada/);
  });

  describe('com PLATFORM_ADMIN_PASSWORD (temporária)', () => {
    const matches = async (password: string) =>
      bcrypt.compare(
        password,
        (await ctx.prisma.user.findFirstOrThrow()).passwordHash,
      );

    it('a conta nasce com ela, guardada só criptografada, e sem link', async () => {
      const result = await run('Dono', 'dono@sistema.com', 'Temporaria@1');
      expect(result).toEqual({
        status: 'created',
        email: 'dono@sistema.com',
        passwordLink: null,
        temporaryPassword: true,
      });
      expect(await matches('Temporaria@1')).toBe(true);
    });

    it('rodar de novo antes de entrar troca a senha; depois de entrar, não mexe', async () => {
      await run('Dono', 'dono@sistema.com', 'Temporaria@1');
      expect(
        (await run('Dono', 'dono@sistema.com', 'Temporaria@2')).status,
      ).toBe('pending');
      expect(await matches('Temporaria@2')).toBe(true);

      const user = await ctx.prisma.user.findFirstOrThrow();
      await ctx.asRequest(() => tokens.issueSession(user.id), {
        userId: user.id,
        endpoint: 'POST /api/auth/login',
      });
      expect(
        (await run('Dono', 'dono@sistema.com', 'Temporaria@3')).status,
      ).toBe('exists');
      expect(await matches('Temporaria@2')).toBe(true);
    });

    it('não troca a senha de quem já usa o sistema', async () => {
      const user = await ctx.factory.user({ email: 'dono@sistema.com' });
      await ctx.asRequest(() => tokens.issueSession(user.id), {
        userId: user.id,
        endpoint: 'POST /api/auth/login',
      });
      await run('Dono', 'dono@sistema.com', 'Temporaria@1');
      expect((await ctx.prisma.user.findFirstOrThrow()).passwordHash).toBe(
        user.passwordHash,
      );
    });

    it('senha fraca é recusada, dizendo o que falta', async () => {
      await expect(run('Dono', 'dono@sistema.com', '1234567')).rejects.toThrow(
        /PLATFORM_ADMIN_PASSWORD/,
      );
      await expect(
        run('Dono', 'dono@sistema.com', 'temporaria1'),
      ).rejects.toThrow(/uma letra maiúscula e um caractere especial/);
    });
  });
});
