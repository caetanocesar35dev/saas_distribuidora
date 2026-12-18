import { AdminConfirmations } from '../src/platform/admin-confirmations';
import { createTestApp, TestApp } from './helpers/app';

const PIN = process.env.PLATFORM_ADMIN_PIN!;

/** Quem pode mexer nos administradores e na dashboard, pelas rotas de verdade. */
describe('Plataforma: administradores e dashboard (e2e)', () => {
  let t: TestApp;
  type Auth = { Authorization: string };
  let admin: Auth;
  let adminEmail: string;
  let support: Auth;
  let owner: Auth;

  beforeAll(async () => {
    process.env.RATE_LIMIT_IN_TEST = '1';
    t = await createTestApp();
  });
  afterAll(async () => {
    delete process.env.RATE_LIMIT_IN_TEST;
    await t.close();
  });

  beforeEach(async () => {
    await t.reset();
    t.app.get(AdminConfirmations).reset();
    const a = await t.factory.user({ platformRole: 'SUPERADMIN' });
    const s = await t.factory.user({ platformRole: 'SUPPORT' });
    const w = await t.factory.world();
    adminEmail = a.email;
    const auth = async (email: string): Promise<Auth> => ({
      Authorization: (await t.login(email)).Authorization,
    });
    admin = await auth(a.email);
    support = await auth(s.email);
    owner = await auth(w.owner.email);
  });

  const body = (extra: object = {}) => ({
    action: 'GRANT',
    pin: PIN,
    adminEmail: 'novo@teste.com',
    name: 'Novo',
    role: 'SUPPORT',
    ...extra,
  });

  it('suporte só vê a lista; dono de loja não vê nada', async () => {
    const path = '/api/platform/admins';
    const list = await t.http.get(path).set(support).expect(200);
    expect(list.body.pinConfigured).toBe(true);
    expect(JSON.stringify(list.body)).not.toContain(PIN);
    expect(JSON.stringify(list.body)).not.toContain('passwordHash');
    await t.http.get(path).set(owner).expect(403);
    for (const auth of [support, owner])
      await t.http.post(`${path}/changes`).set(auth).send(body()).expect(403);
  });

  it('fluxo inteiro: PIN, código por e-mail, confirmação e acesso na hora', async () => {
    const pending = await t.http
      .post('/api/platform/admins/changes')
      .set(admin)
      .send(body())
      .expect(200);
    const code = t.mail
      .sentTo(adminEmail)
      .at(-1)!
      .text.match(/Código de confirmação: (\d{6})/)![1];
    expect(JSON.stringify(pending.body)).not.toContain(code);
    await t.http
      .post(`/api/platform/admins/changes/${pending.body.id}/confirm`)
      .set(admin)
      .send({ code })
      .expect(200);
    const list = await t.http
      .get('/api/platform/admins')
      .set(admin)
      .expect(200);
    expect(
      list.body.admins.find(
        (a: { email: string }) => a.email === 'novo@teste.com',
      ),
    ).toMatchObject({
      platformRole: 'SUPPORT',
      invited: true,
      isPrimary: false,
    });
  });

  it('throttler: 10 pedidos por hora, mesmo trocando o e-mail convidado', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await t.http
        .post('/api/platform/admins/changes')
        .set(admin)
        .send(body({ adminEmail: `novo${i}@teste.com`, pin: '999000' }));
      statuses.push(res.status);
    }
    // 4 erros, o 5º trava (429) e a trava própria segura o resto
    expect(statuses.slice(0, 4)).toEqual([400, 400, 400, 400]);
    expect(statuses.slice(4).every((s) => s === 429)).toBe(true);
    // um `email` no corpo não troca a chave do limite: é recusado
    const res = await t.http
      .post('/api/platform/admins/changes')
      .set(admin)
      .send(body({ email: 'x@teste.com' }));
    expect([400, 429]).toContain(res.status);
    expect(t.mail.sentTo('novo0@teste.com')).toHaveLength(0);
  });

  it('valida o corpo', async () => {
    for (const bad of [
      body({ role: 'OWNER' }),
      body({ name: 'Novo 2' }),
      body({ adminEmail: 'x' }),
      { action: 'REVOKE', pin: PIN },
      { action: 'REVOKE', pin: PIN, userId: 'x' },
    ])
      await t.http
        .post('/api/platform/admins/changes')
        .set(admin)
        .send(bad)
        .expect(400);
  });

  it('dashboard: suporte vê sem dinheiro nem comissões; dono de loja não vê', async () => {
    const path = '/api/platform/analytics';
    const full = await t.http.get(path).set(admin).expect(200);
    expect(full.body.money).not.toBeNull();
    const partial = await t.http.get(path).set(support).expect(200);
    expect(partial.body.money).toBeNull();
    expect(JSON.stringify(partial.body)).not.toMatch(/InCents/);
    await t.http.get(path).set(owner).expect(403);
    await t.http
      .get(`${path}?from=2026-12-01&to=2026-12-31`)
      .set(admin)
      .expect(200);
    for (const bad of [
      '?months=5',
      '?from=2026-13-01',
      '?from=2026-12-02&to=2026-12-01',
    ])
      await t.http
        .get(path + bad)
        .set(admin)
        .expect(400);
  });
});
