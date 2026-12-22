import { createTestApp, TestApp } from './helpers/app';

describe('Estoque baixo pela API (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.close());

  it('configurações: atendente não vê; gerente liga o e-mail mas não muda o mínimo; dono muda', async () => {
    const w = await t.factory.world();
    const beer = await t.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 30,
    });
    const employee = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'EMPLOYEE' },
    ]);
    const manager = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
    ]);
    const base = `/api/stores/${w.storeA.id}/low-stock-settings`;

    const asEmployee = await t.login(employee.user.email);
    await t.http.get(base).set(asEmployee).expect(403);
    await t.http
      .put(`${base}/email`)
      .set(asEmployee)
      .send({ enabled: true })
      .expect(403);

    const asManager = await t.login(manager.user.email);
    const got = await t.http.get(base).set(asManager).expect(200);
    expect(got.body).toEqual({
      threshold: 20,
      canEditThreshold: false,
      receiveEmail: false,
    });
    await t.http
      .put(`${base}/threshold`)
      .set(asManager)
      .send({ threshold: 50 })
      .expect(403);
    const on = await t.http
      .put(`${base}/email`)
      .set(asManager)
      .send({ enabled: true })
      .expect(200);
    expect(on.body.receiveEmail).toBe(true);

    // O mínimo do produto é do gerente (como o preço).
    const patched = await t.http
      .patch(`/api/stores/${w.storeA.id}/store-products/${beer.id}`)
      .set(asManager)
      .send({ minStock: 40 })
      .expect(200);
    expect(patched.body.minStock).toBe(40);
    const low = await t.http
      .get(`/api/stores/${w.storeA.id}/store-products/low-stock`)
      .set(asManager)
      .expect(200);
    expect(low.body).toEqual([
      expect.objectContaining({ id: beer.id, effectiveMinStock: 40 }),
    ]);

    const asOwner = await t.login(w.owner.email);
    await t.http
      .put(`${base}/threshold`)
      .set(asOwner)
      .send({ threshold: -1 })
      .expect(400);
    const saved = await t.http
      .put(`${base}/threshold`)
      .set(asOwner)
      .send({ threshold: 10 })
      .expect(200);
    expect(saved.body).toEqual({
      threshold: 10,
      canEditThreshold: true,
      receiveEmail: true,
    });
  });
});
