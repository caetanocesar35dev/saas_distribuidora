import { createTestApp, TestApp } from './helpers/app';
import { DEFAULT_PASSWORD } from './helpers/factory';

describe('Portal do representante pela API (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.close());

  async function scenario() {
    const superadmin = await t.factory.user({ platformRole: 'SUPERADMIN' });
    const support = await t.factory.user({ platformRole: 'SUPPORT' });
    const w = await t.factory.world();
    const admin = await t.login(superadmin.email);
    const rep = await t.http
      .post('/api/platform/representatives')
      .set(admin)
      .send({
        name: 'Rafael Rep',
        phone: '81977776666',
        pixKey: 'rafael@pix.com',
        code: 'RAFA-REP',
      })
      .expect(201);
    return {
      admin,
      support: await t.login(support.email),
      w,
      repId: rep.body.id as string,
    };
  }

  it('o convite cria a conta, o link cria a senha e só o representante abre o portal', async () => {
    const s = await scenario();
    await t.http
      .post(`/api/platform/representatives/${s.repId}/portal`)
      .set(s.support)
      .send({ email: 'rafael@rep.com' })
      .expect(403);

    const invite = await t.http
      .post(`/api/platform/representatives/${s.repId}/portal`)
      .set(s.admin)
      .send({ email: ' Rafael@Rep.com ' })
      .expect(200);
    expect(invite.body).toMatchObject({
      email: 'rafael@rep.com',
      portal: { email: 'rafael@rep.com', status: 'INVITED' },
      passwordSetupSent: true,
    });

    // cria a senha pelo link do e-mail e entra
    const link = new URL(t.mail.lastLinkTo('rafael@rep.com')!);
    await t.http
      .post('/api/auth/reset-password')
      .send({ token: link.searchParams.get('token'), newPassword: 'Nova@1234' })
      .expect(200);
    const rep = await t.login('rafael@rep.com', 'Nova@1234');

    const me = await t.http.get('/api/me').set(rep).expect(200);
    expect(me.body.isRepresentative).toBe(true);
    const portal = await t.http.get('/api/representative').set(rep).expect(200);
    expect(portal.body).toMatchObject({
      code: 'RAFA-REP',
      pixKey: 'rafael@pix.com',
      totals: { referrals: 0, confirmed: 0 },
      referrals: [],
    });
    // depois de entrar, a plataforma vê o acesso como ativo
    const list = await t.http
      .get('/api/platform/representatives')
      .set(s.admin)
      .expect(200);
    expect(list.body[0].portal).toEqual({
      email: 'rafael@rep.com',
      status: 'ACTIVE',
    });

    // dono de distribuidora, plataforma e visitante não entram no portal
    const owner = await t.login(s.w.owner.email);
    await t.http.get('/api/representative').set(owner).expect(403);
    await t.http.get('/api/representative').set(s.admin).expect(403);
    await t.http.get('/api/representative').expect(401);
    const ownerMe = await t.http.get('/api/me').set(owner).expect(200);
    expect(ownerMe.body.isRepresentative).toBe(false);
  });

  it('tirar o acesso ou excluir o representante fecha o portal na hora; reativar devolve', async () => {
    const s = await scenario();
    const owner = await t.login(s.w.owner.email); // já usa o sistema: mesma conta
    const invite = await t.http
      .post(`/api/platform/representatives/${s.repId}/portal`)
      .set(s.admin)
      .send({ email: s.w.owner.email })
      .expect(200);
    expect(invite.body.passwordSetupSent).toBe(false);
    await t.http.get('/api/representative').set(owner).expect(200);

    await t.http
      .delete(`/api/platform/representatives/${s.repId}/portal`)
      .set(s.admin)
      .expect(200);
    await t.http.get('/api/representative').set(owner).expect(403);
    // a conta continua valendo para a distribuidora
    await t.http.get('/api/me/memberships').set(owner).expect(200);

    await t.http
      .post(`/api/platform/representatives/${s.repId}/portal`)
      .set(s.admin)
      .send({ email: s.w.owner.email })
      .expect(200);
    await t.http
      .delete(`/api/platform/representatives/${s.repId}`)
      .set(s.admin)
      .expect(200);
    await t.http.get('/api/representative').set(owner).expect(403);
    await t.http
      .post(`/api/platform/representatives/${s.repId}/restore`)
      .set(s.admin)
      .expect(200);
    await t.http.get('/api/representative').set(owner).expect(200);
  });

  it('troca da chave Pix pede a senha; a plataforma vê quando foi trocada', async () => {
    const s = await scenario();
    const owner = await t.login(s.w.owner.email);
    await t.http
      .post(`/api/platform/representatives/${s.repId}/portal`)
      .set(s.admin)
      .send({ email: s.w.owner.email })
      .expect(200);

    await t.http
      .put('/api/representative/pix-key')
      .set(owner)
      .send({ pixKey: 'nova@pix.com', password: 'errada' })
      .expect(400);
    await t.http
      .put('/api/representative/pix-key')
      .set(owner)
      .send({ pixKey: '  ', password: DEFAULT_PASSWORD })
      .expect(400);
    const changed = await t.http
      .put('/api/representative/pix-key')
      .set(owner)
      .send({ pixKey: ' nova@pix.com ', password: DEFAULT_PASSWORD })
      .expect(200);
    expect(changed.body.pixKey).toBe('nova@pix.com');

    const list = await t.http
      .get('/api/platform/representatives')
      .set(s.admin)
      .expect(200);
    expect(list.body[0]).toMatchObject({ pixKey: 'nova@pix.com' });
    expect(list.body[0].pixKeyChangedAt).not.toBeNull();
    expect(t.mail.sentTo(s.w.owner.email).at(-1)?.subject).toContain(
      'chave Pix foi alterada',
    );
  });
});
