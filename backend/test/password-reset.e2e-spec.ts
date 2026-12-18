import {
  PASSWORD_RESET_CONFIRMATIONS,
  PLATFORM_RESET_PASSWORD,
} from '../src/platform/password-resets.service';
import { AdminConfirmations } from '../src/platform/admin-confirmations';
import { createTestApp, TestApp } from './helpers/app';

/**
 * Plataforma redefine a senha de quem perdeu o acesso ao e-mail (decidido pelo usuário, 2026-12-14):
 * código por e-mail para quem pede e, depois, a pessoa só usa o sistema após criar uma senha nova.
 */
describe('Plataforma: redefinir a senha de um usuário (e2e)', () => {
  let t: TestApp;
  type Auth = { Authorization: string };
  let support: Auth;
  let supportEmail: string;
  let world: Awaited<ReturnType<TestApp['factory']['world']>>;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  beforeEach(async () => {
    await t.reset();
    t.app.get<AdminConfirmations>(PASSWORD_RESET_CONFIRMATIONS).reset();
    const s = await t.factory.user({ platformRole: 'SUPPORT' });
    supportEmail = s.email;
    support = { Authorization: (await t.login(s.email)).Authorization };
    world = await t.factory.world();
  });

  const codeFor = (email: string) =>
    t.mail
      .sentTo(email)
      .at(-1)!
      .text.match(/Código de confirmação: (\d{6})/)![1];

  async function reset(userId: string) {
    const pending = await t.http
      .post('/api/platform/password-resets')
      .set(support)
      .send({ userId })
      .expect(200);
    return t.http
      .post(`/api/platform/password-resets/${pending.body.id}/confirm`)
      .set(support)
      .send({ code: codeFor(supportEmail) })
      .expect(200);
  }

  it('dono de loja não pode redefinir a senha de ninguém', async () => {
    const owner = await t.login(world.owner.email);
    await t.http
      .post('/api/platform/password-resets')
      .set({ Authorization: owner.Authorization })
      .send({ userId: world.owner.id })
      .expect(403);
  });

  it('valida o corpo', async () => {
    await t.http
      .post('/api/platform/password-resets')
      .set(support)
      .send({ userId: 'nao-e-uuid' })
      .expect(400);
    await t.http
      .post('/api/platform/password-resets/qualquer/confirm')
      .set(support)
      .send({ code: '12' })
      .expect(400);
  });

  it('fluxo inteiro: a sessão antiga cai e, com a senha nova, só o perfil e a troca funcionam', async () => {
    const old = await t.login(world.owner.email);
    const done = await reset(world.owner.id);
    expect(done.body.password).toBe(PLATFORM_RESET_PASSWORD);

    // a sessão antiga não renova mais e a senha antiga não entra
    await t.http
      .post('/api/auth/refresh')
      .send({ refreshToken: old.refresh })
      .expect(401);
    await t.http
      .post('/api/auth/login')
      .send({ email: world.owner.email, password: 'Senha@123' })
      .expect(401);

    const login = await t.http
      .post('/api/auth/login')
      .send({ email: world.owner.email, password: PLATFORM_RESET_PASSWORD })
      .expect(200);
    expect(login.body.user.mustChangePassword).toBe(true);
    const auth = { Authorization: `Bearer ${login.body.access_token}` };

    const me = await t.http.get('/api/me').set(auth).expect(200);
    expect(me.body.mustChangePassword).toBe(true);
    const blocked = await t.http
      .get('/api/me/memberships')
      .set(auth)
      .expect(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // não dá para "trocar" pela mesma senha
    await t.http
      .post('/api/auth/change-password')
      .set(auth)
      .send({
        currentPassword: PLATFORM_RESET_PASSWORD,
        newPassword: PLATFORM_RESET_PASSWORD,
      })
      .expect(400);
    const changed = await t.http
      .post('/api/auth/change-password')
      .set(auth)
      .send({
        currentPassword: PLATFORM_RESET_PASSWORD,
        newPassword: 'MinhaNova#2026',
      })
      .expect(200);
    expect(changed.body.user.mustChangePassword).toBe(false);
    const fresh = { Authorization: `Bearer ${changed.body.access_token}` };
    await t.http.get('/api/me/memberships').set(fresh).expect(200);
  });
});
