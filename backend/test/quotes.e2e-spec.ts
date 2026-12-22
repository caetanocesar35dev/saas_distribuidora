import { createTestApp, TestApp } from './helpers/app';

describe('Orçamentos pela API (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.close());

  it('o atendente cria, consulta, recusa, reabre e transforma em venda', async () => {
    const w = await t.factory.world();
    const beer = await t.factory.storeProduct(w.storeA.id, w.company.id, {
      price: 10,
      costPrice: 6,
    });
    const employee = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'EMPLOYEE' },
    ]);
    const asEmployee = await t.login(employee.user.email);
    const base = `/api/stores/${w.storeA.id}/quotes`;

    // O preço enviado pela tela é ignorado (não existe no DTO): 400 pelo whitelist.
    await t.http
      .post(base)
      .set(asEmployee)
      .send({ items: [{ storeProductId: beer.id, quantity: 1, price: 1 }] })
      .expect(400);
    await t.http.post(base).set(asEmployee).send({ items: [] }).expect(400);

    const created = await t.http
      .post(base)
      .set(asEmployee)
      .send({
        items: [{ storeProductId: beer.id, quantity: 3 }],
        contactName: 'João',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      number: 1,
      total: 30,
      displayStatus: 'OPEN',
      contactName: 'João',
    });
    // Orçamento não leva custo.
    expect(JSON.stringify(created.body)).not.toContain('costPrice');
    const id = created.body.id as string;

    const list = await t.http
      .get(`${base}?status=OPEN`)
      .set(asEmployee)
      .expect(200);
    expect(list.body.data.map((q: { id: string }) => q.id)).toEqual([id]);

    await t.http
      .post(`${base}/${id}/reject`)
      .set(asEmployee)
      .send({ reason: 'Vai pensar' })
      .expect(200);
    await t.http
      .post(`${base}/${id}/reopen`)
      .set(asEmployee)
      .send({})
      .expect(200);

    const sale = await t.http
      .post(`/api/stores/${w.storeA.id}/sales`)
      .set(asEmployee)
      .send({
        paymentMethod: 'MONEY',
        items: [{ storeProductId: beer.id, quantity: 3 }],
        quoteId: id,
      })
      .expect(201);
    expect(sale.body.quote).toMatchObject({ id, number: 1 });

    const got = await t.http.get(`${base}/${id}`).set(asEmployee).expect(200);
    expect(got.body.status).toBe('CONVERTED');
  });

  it('quem não é da loja não vê o orçamento', async () => {
    const w = await t.factory.world();
    const beer = await t.factory.storeProduct(w.storeA.id, w.company.id);
    const onlyB = await t.factory.member(w.company.id, [
      { storeId: w.storeB.id, role: 'MANAGER' },
    ]);
    const asOwner = await t.login(w.owner.email);
    const created = await t.http
      .post(`/api/stores/${w.storeA.id}/quotes`)
      .set(asOwner)
      .send({ items: [{ storeProductId: beer.id, quantity: 1 }] })
      .expect(201);

    const asB = await t.login(onlyB.user.email);
    await t.http
      .get(`/api/stores/${w.storeA.id}/quotes/${created.body.id}`)
      .set(asB)
      .expect(404);
    // Pela loja B, o orçamento da loja A não existe.
    await t.http
      .get(`/api/stores/${w.storeB.id}/quotes/${created.body.id}`)
      .set(asB)
      .expect(404);
  });
});
