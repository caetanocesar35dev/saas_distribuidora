import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import type { AuthUser } from '../common/decorators/access.decorators';
import { validateEnv } from '../config/env';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { AdminConfirmations, CODE_TTL_MS } from './admin-confirmations';
import { RequestAdminChangeDto } from './dto/admins.dto';
import { PlatformAdminsService } from './platform-admins.service';
import { PlatformService } from './platform.service';

const PIN = process.env.PLATFORM_ADMIN_PIN!;

describe('PlatformAdminsService', () => {
  let ctx: ServiceTestContext;
  let service: PlatformAdminsService;
  let platform: PlatformService;
  let confirmations: AdminConfirmations;
  let primary: AuthUser;
  let partner: AuthUser;

  beforeAll(async () => {
    ctx = await createServiceTest([
      PlatformAdminsService,
      PlatformService,
      AdminConfirmations,
      AuthService,
      TokenService,
    ]);
    service = ctx.module.get(PlatformAdminsService);
    platform = ctx.module.get(PlatformService);
    confirmations = ctx.module.get(AdminConfirmations);
  });
  beforeEach(async () => {
    await ctx.reset();
    confirmations.reset();
    // O sócio tem a conta mais antiga, mas virou administrador depois: não é a principal.
    const old = await ctx.factory.user({ name: 'Sócio Antigo' });
    primary = await ctx.factory.user({
      name: 'Dono do Sistema',
      platformRole: 'SUPERADMIN',
    });
    await ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.user.update({
        where: { id: old.id },
        data: { platformRole: 'SUPERADMIN' },
      }),
    );
    partner = { ...old, platformRole: 'SUPERADMIN' };
  });
  afterAll(() => ctx.close());

  const as = <T>(actor: AuthUser, fn: () => Promise<T>) =>
    ctx.asRequest(fn, {
      userId: actor.id,
      endpoint: 'POST /api/platform/admins/changes/:id/confirm',
    });
  const request = (dto: Partial<RequestAdminChangeDto>, actor = primary) =>
    as(actor, () =>
      service.request(actor, {
        action: 'GRANT',
        pin: PIN,
        ...dto,
      }),
    );
  const grant = (
    email = 'novo@teste.com',
    role: 'SUPERADMIN' | 'SUPPORT' = 'SUPERADMIN',
    actor = primary,
  ) =>
    request({ action: 'GRANT', adminEmail: email, name: 'Novo', role }, actor);
  /** O código que chegou por e-mail. */
  const codeFor = (actor = primary) =>
    ctx.mail
      .sentTo(actor.email)
      .at(-1)!
      .text.match(/Código de confirmação: (\d{6})/)![1];
  const confirm = (id: string, code: string, actor = primary) =>
    as(actor, () => service.confirm(actor, id, code));
  const roleOf = async (id: string) =>
    (await ctx.prisma.user.findFirstOrThrow({ where: { id } })).platformRole;

  it('PIN certo manda o código só por e-mail; com o código, cria o administrador e avisa todos', async () => {
    const pending = await grant();
    expect(JSON.stringify(pending)).not.toContain(codeFor());
    expect(pending.sentTo).toMatch(/^..\*\*\*@teste\.com$/);
    const mail = ctx.mail.sentTo(primary.email).at(-1)!;
    expect(mail.text).toContain(
      'dar acesso de Administrador a Novo (novo@teste.com)',
    );
    // ninguém ganhou acesso ainda, e o código não aparece no assunto
    expect(await ctx.prisma.user.count({ where: { name: 'Novo' } })).toBe(0);
    expect(mail.subject).not.toContain(codeFor());

    const result = await confirm(pending.id, codeFor());
    expect(result.passwordSetupSent).toBe(true);
    const user = await ctx.prisma.user.findFirstOrThrow({
      where: { email: 'novo@teste.com' },
    });
    expect(user.platformRole).toBe('SUPERADMIN');
    expect(user.modifierId).toBe(primary.id);
    // convite com o link para criar a senha, e o aviso para todos (inclusive o novo)
    expect(ctx.mail.sentTo('novo@teste.com').map((m) => m.subject)).toEqual([
      expect.stringContaining('Seu acesso à plataforma'),
      expect.stringContaining('Mudança nos administradores'),
    ]);
    for (const admin of [primary, partner])
      expect(ctx.mail.sentTo(admin.email).at(-1)!.text).toContain(
        'Quem fez a mudança: Dono do Sistema.',
      );
  });

  it('o código serve uma vez, só para quem pediu e só para aquela mudança', async () => {
    const pending = await grant();
    const code = codeFor();
    await expect(confirm(pending.id, code, partner)).rejects.toThrow(
      /não vale mais/,
    );
    // pedir outra mudança cancela a anterior
    const other = await grant('outro@teste.com', 'SUPPORT');
    await expect(confirm(pending.id, code)).rejects.toThrow(/não vale mais/);
    const otherCode = codeFor();
    await confirm(other.id, otherCode);
    await expect(confirm(other.id, otherCode)).rejects.toThrow(/não vale mais/);
    expect(
      (
        await ctx.prisma.user.findFirstOrThrow({
          where: { email: 'outro@teste.com' },
        })
      ).platformRole,
    ).toBe('SUPPORT');
    expect(
      await ctx.prisma.user.count({ where: { email: 'novo@teste.com' } }),
    ).toBe(0);
  });

  it('código vence em 10 minutos e é cancelado depois de 5 erros', async () => {
    const now = Date.now();
    const { id, code } = confirmations.issue('x', { a: 1 }, now);
    expect(() =>
      confirmations.consume('x', id, code, now + CODE_TTL_MS),
    ).toThrow(/não vale mais/);

    const pending = await grant();
    const wrong = codeFor() === '000000' ? '000001' : '000000';
    for (let i = 0; i < 4; i++)
      await expect(confirm(pending.id, wrong)).rejects.toThrow(/Resta/);
    await expect(confirm(pending.id, wrong)).rejects.toThrow(/cancelado/);
    await expect(confirm(pending.id, codeFor())).rejects.toThrow(
      /não vale mais/,
    );
  });

  it('no máximo 5 códigos por hora por administrador', async () => {
    for (let i = 0; i < 5; i++) await grant(`novo${i}@teste.com`);
    await expect(grant('novo6@teste.com')).rejects.toMatchObject({
      status: 429,
    });
    // o limite de um não atrapalha o outro
    await grant('novo7@teste.com', 'SUPPORT', partner);
  });

  it('PIN errado: recusa sem mandar código; 5 erros travam 15 minutos e avisam todos', async () => {
    for (let i = 0; i < 4; i++)
      await expect(request({ pin: '111222' })).rejects.toThrow(
        'PIN incorreto.',
      );
    expect(ctx.mail.sent).toHaveLength(0);
    await expect(request({ pin: '111222' })).rejects.toBeInstanceOf(
      HttpException,
    );
    for (const admin of [primary, partner])
      expect(ctx.mail.sentTo(admin.email).at(-1)!.subject).toContain(
        'PIN errado muitas vezes',
      );
    // travado mesmo com o PIN certo; o outro administrador continua podendo
    await expect(grant()).rejects.toMatchObject({ status: 429 });
    await grant('novo@teste.com', 'SUPERADMIN', partner);

    expect(
      confirmations.checkPin(primary.id, PIN, Date.now() + 16 * 60_000),
    ).toBe('OK');
  });

  it('travar cancela o código que estava esperando', async () => {
    const pending = await grant();
    const code = codeFor();
    for (let i = 0; i < 5; i++)
      await request({ pin: '111222' }).catch(() => undefined);
    await expect(confirm(pending.id, code)).rejects.toThrow(/não vale mais/);
  });

  it('a conta principal é protegida (pelo papel mais antigo, não pela idade da conta)', async () => {
    const { admins } = await service.list();
    expect(admins.map((a) => [a.name, a.isPrimary])).toEqual([
      ['Dono do Sistema', true],
      ['Sócio Antigo', false],
    ]);
    for (const dto of [
      { action: 'REVOKE' as const, userId: primary.id },
      {
        action: 'CHANGE_ROLE' as const,
        userId: primary.id,
        role: 'SUPPORT' as const,
      },
    ])
      await expect(request(dto, partner)).rejects.toThrow(/conta principal/);
    await expect(
      request({ action: 'REVOKE', userId: partner.id }, partner),
    ).rejects.toThrow(/seu próprio acesso/);
  });

  it('trocar o papel e tirar o acesso: encerra as sessões e avisa quem saiu', async () => {
    const change = await request({
      action: 'CHANGE_ROLE',
      userId: partner.id,
      role: 'SUPPORT',
    });
    await confirm(change.id, codeFor());
    expect(await roleOf(partner.id)).toBe('SUPPORT');

    await as(partner, () =>
      ctx.module.get(TokenService).issueSession(partner.id),
    );
    const revoke = await request({ action: 'REVOKE', userId: partner.id });
    await confirm(revoke.id, codeFor());
    expect(await roleOf(partner.id)).toBeNull();
    expect(
      (await ctx.prisma.refreshToken.findFirstOrThrow()).revokedAt,
    ).not.toBeNull();
    expect(ctx.mail.sentTo(partner.email).at(-1)!.text).toContain(
      'não tem mais acesso à plataforma',
    );
    // já saiu: não dá para tirar de novo
    await expect(
      request({ action: 'REVOKE', userId: partner.id }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('e-mail que já tem conta mantém a conta; quem já é da plataforma ou está desativado é recusado', async () => {
    const owner = await ctx.factory.user({ name: 'Dona de Loja' });
    await as(primary, () =>
      ctx.module.get(TokenService).issueSession(owner.id),
    );
    const pending = await grant(owner.email, 'SUPPORT');
    const result = await confirm(pending.id, codeFor());
    expect(result.passwordSetupSent).toBe(false);
    expect(
      await ctx.prisma.user.findFirstOrThrow({ where: { id: owner.id } }),
    ).toMatchObject({ name: 'Dona de Loja', platformRole: 'SUPPORT' });

    await expect(grant(partner.email)).rejects.toBeInstanceOf(
      ConflictException,
    );
    const off = await ctx.factory.user({ isActive: false });
    await expect(grant(off.email)).rejects.toThrow(/desativada/);
  });

  it('as regras valem de novo na confirmação', async () => {
    const pending = await grant('corrida@teste.com');
    await ctx.factory.user({ email: 'corrida@teste.com', isActive: false });
    await expect(confirm(pending.id, codeFor())).rejects.toThrow(/desativada/);
  });

  it('desativar em Usuários não serve para tirar um administrador', async () => {
    await expect(
      as(partner, () => platform.setUserActive(partner.id, primary.id, false)),
    ).rejects.toThrow(/Tire o acesso em Administradores/);
    expect(
      (await ctx.prisma.user.findFirstOrThrow({ where: { id: primary.id } }))
        .isActive,
    ).toBe(true);
  });

  it('sem PIN no servidor: lista, mas não muda nada', async () => {
    const spy = jest
      .spyOn(confirmations['config'], 'get')
      .mockReturnValue(undefined);
    try {
      expect(confirmations.configured).toBe(false);
      expect(() => confirmations.checkPin(primary.id, PIN)).toThrow(
        /PLATFORM_ADMIN_PIN/,
      );
    } finally {
      spy.mockRestore();
    }
  });

  it('o PIN do ambiente precisa ser forte', () => {
    const env = (pin: string) =>
      validateEnv({
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: 'x',
        PLATFORM_ADMIN_PIN: pin,
      }).PLATFORM_ADMIN_PIN;
    expect(env('048213')).toBe('048213');
    expect(env('')).toBeUndefined();
    for (const weak of [
      '1234',
      '123456',
      '654321',
      '111111',
      'abc123',
      '12345678901234',
    ])
      expect(() => env(weak)).toThrow(/PLATFORM_ADMIN_PIN/);
  });

  it('mensagem genérica de PIN errado é 400', async () => {
    await expect(request({ pin: '111222' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
