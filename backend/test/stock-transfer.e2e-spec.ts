import { createTestApp, TestApp } from './helpers/app';

describe('Transferência de estoque entre lojas pela API (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.close());

  it('gerente das duas lojas transfere; atendente e gerente só da origem, não; o valor vem do banco', async () => {
    const w = await t.factory.world();
    const beer = await t.factory.storeProduct(w.storeA.id, w.company.id, {
      stock: 30,
      costPrice: 4,
    });
    const employee = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'EMPLOYEE' },
      { storeId: w.storeB.id, role: 'EMPLOYEE' },
    ]);
    const onlyA = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
    ]);
    const both = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
      { storeId: w.storeB.id, role: 'MANAGER' },
    ]);
    const base = `/api/stores/${w.storeA.id}/stock-transfers`;
    const body = {
      toStoreId: w.storeB.id,
      items: [{ storeProductId: beer.id, quantity: 5 }],
    };

    const asEmployee = await t.login(employee.user.email);
    await t.http.post(base).set(asEmployee).send(body).expect(403);
    await t.http.get(base).set(asEmployee).expect(403);
    await t.http
      .get(`/api/stores/${w.storeA.id}/stock-movements`)
      .set(asEmployee)
      .expect(403);

    await t.http
      .post(base)
      .set(await t.login(onlyA.user.email))
      .send(body)
      .expect(403);

    // custo enviado pela tela é recusado (o custo é sempre o do banco)
    const asBoth = await t.login(both.user.email);
    await t.http
      .post(base)
      .set(asBoth)
      .send({ ...body, items: [{ ...body.items[0], costPrice: 1 }] })
      .expect(400);

    const created = await t.http.post(base).set(asBoth).send(body).expect(201);
    expect(created.body).toMatchObject({
      fromStore: { id: w.storeA.id },
      toStore: { id: w.storeB.id },
      items: [{ quantity: 5, costPrice: 4 }],
    });

    // a loja de destino também vê a transferência
    const listB = await t.http
      .get(`/api/stores/${w.storeB.id}/stock-transfers`)
      .set(asBoth)
      .expect(200);
    expect(listB.body.data).toHaveLength(1);
  });
});
