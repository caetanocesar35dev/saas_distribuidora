import { BadRequestException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import type { AuthUser } from '../common/decorators/access.decorators';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { AdminConfirmations } from './admin-confirmations';
import {
  PASSWORD_RESET_CONFIRMATIONS,
  PasswordResetsService,
  PLATFORM_RESET_PASSWORD,
} from './password-resets.service';
import { passwordProblem } from '../common/utils/password';

describe('PasswordResetsService', () => {
  let ctx: ServiceTestContext;
  let service: PasswordResetsService;
  let confirmations: AdminConfirmations;
  let support: AuthUser;

  beforeAll(async () => {
    ctx = await createServiceTest([
      PasswordResetsService,
      AuthService,
      TokenService,
      {
        provide: PASSWORD_RESET_CONFIRMATIONS,
        useFactory: (config: ConfigService<Env, true>) =>
          new AdminConfirmations(config),
        inject: [ConfigService],
      },
    ]);
    service = ctx.module.get(PasswordResetsService);
    confirmations = ctx.module.get(PASSWORD_RESET_CONFIRMATIONS);
  });
  beforeEach(async () => {
    await ctx.reset();
    confirmations.reset();
    support = await ctx.factory.user({
      name: 'Suporte',
      platformRole: 'SUPPORT',
    });
  });
  afterAll(() => ctx.close());

  const as = <T>(fn: () => Promise<T>) =>
    ctx.asRequest(fn, {
      userId: support.id,
      endpoint: 'POST /api/platform/password-resets/:id/confirm',
    });
  const codeFor = (actor = support) =>
    ctx.mail
      .sentTo(actor.email)
      .at(-1)!
      .text.match(/Código de confirmação: (\d{6})/)![1];

  it('a senha fixa passa na regra de senha forte', () => {
    expect(passwordProblem(PLATFORM_RESET_PASSWORD)).toBeNull();
  });

  it('com o código, redefine a senha, obriga a trocar, encerra as sessões e avisa o usuário', async () => {
    const user = await ctx.factory.user({ name: 'Ana Cliente' });
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: 'hash-de-teste',
          familyId: 'familia-de-teste',
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      }),
    );

    const pending = await as(() => service.request(support, user.id));
    expect(JSON.stringify(pending)).not.toContain(codeFor());
    expect(pending.description).toBe(
      `redefinir a senha de Ana Cliente (${user.email})`,
    );
    // nada mudou antes do código
    const before = await ctx.prisma.user.findFirstOrThrow({
      where: { id: user.id },
    });
    expect(before.mustChangePassword).toBe(false);

    const result = await as(() =>
      service.confirm(support, pending.id, codeFor()),
    );
    expect(result.password).toBe(PLATFORM_RESET_PASSWORD);

    const after = await ctx.prisma.user.findFirstOrThrow({
      where: { id: user.id },
    });
    expect(after.mustChangePassword).toBe(true);
    expect(after.modifierId).toBe(support.id);
    expect(
      await bcrypt.compare(PLATFORM_RESET_PASSWORD, after.passwordHash),
    ).toBe(true);
    expect(
      await ctx.prisma.refreshToken.count({
        where: { userId: user.id, revokedAt: null },
      }),
    ).toBe(0);
    expect(ctx.mail.sentTo(user.email).map((m) => m.subject)).toEqual([
      expect.stringContaining('Sua senha foi redefinida pelo suporte'),
    ]);
    // a senha nunca vai por e-mail
    expect(ctx.mail.sentTo(user.email)[0].text).not.toContain(
      PLATFORM_RESET_PASSWORD,
    );
  });

  it('o código serve uma vez e só para quem pediu', async () => {
    const user = await ctx.factory.user();
    const other = await ctx.factory.user({ platformRole: 'SUPERADMIN' });
    const pending = await as(() => service.request(support, user.id));
    const code = codeFor();
    await expect(
      as(() => service.confirm(other, pending.id, code)),
    ).rejects.toBeInstanceOf(BadRequestException);
    await as(() => service.confirm(support, pending.id, code));
    await expect(
      as(() => service.confirm(support, pending.id, code)),
    ).rejects.toThrow(/não vale mais/);
  });

  it('recusa conta da plataforma, a própria conta e conta desativada', async () => {
    const admin = await ctx.factory.user({ platformRole: 'SUPERADMIN' });
    const inactive = await ctx.factory.user({ isActive: false });
    await expect(
      as(() => service.request(support, admin.id)),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      as(() => service.request(support, support.id)),
    ).rejects.toThrow(/Minha conta/);
    await expect(
      as(() => service.request(support, inactive.id)),
    ).rejects.toThrow(/desativada/);
    await expect(
      as(() => service.request(support, crypto.randomUUID())),
    ).rejects.toThrow(/não encontrado/);
    expect(ctx.mail.sentTo(support.email)).toHaveLength(0);
  });

  it('as regras valem de novo na confirmação', async () => {
    const user = await ctx.factory.user();
    const pending = await as(() => service.request(support, user.id));
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.user.update({
        where: { id: user.id },
        data: { isActive: false },
      }),
    );
    await expect(
      as(() => service.confirm(support, pending.id, codeFor())),
    ).rejects.toThrow(/desativada/);
  });
});
