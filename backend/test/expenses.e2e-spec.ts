import { World } from './helpers/factory';
import { createTestApp, TestApp } from './helpers/app';

/**
 * Quem pode o quê (decidido pelo usuário, 2026-12-02): salários, contas e o lucro depois das despesas
 * são só do dono; o gerente geral cadastra quem não tem acesso; o gerente lança as diárias da loja.
 */
describe('Despesas, funcionários e diárias (e2e)', () => {
  let t: TestApp;
  let w: World;
  type Auth = { Authorization: string };
  let owner: Auth;
  let general: Auth;
  let manager: Auth;
  let attendant: Auth;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  beforeEach(async () => {
    await t.reset();
    w = await t.factory.world();
    const gm = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
      { storeId: w.storeB.id, role: 'MANAGER' },
    ]);
    await t.audit.runAsSystem('seed', () =>
      t.prisma.membership.update({
        where: { id: gm.membership.id },
        data: { isGeneralManager: true },
      }),
    );
    const m = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'MANAGER' },
    ]);
    const a = await t.factory.member(w.company.id, [
      { storeId: w.storeA.id, role: 'EMPLOYEE' },
    ]);
    const auth = async (email: string): Promise<Auth> => ({
      Authorization: (await t.login(email)).Authorization,
    });
    owner = await auth(w.owner.email);
    general = await auth(gm.user.email);
    manager = await auth(m.user.email);
    attendant = await auth(a.user.email);
  });

  const company = (path: string) => `/api/companies/${w.company.id}${path}`;
  const store = (path: string, id = w.storeA.id) => `/api/stores/${id}${path}`;
  const month = new Date().toISOString().slice(0, 7);

  it('resultado, contas e salários: só o dono', async () => {
    const employee = await t.http
      .post(company('/employees'))
      .set(owner)
      .send({ name: 'Maria', payType: 'MONTHLY', storeId: w.storeA.id })
      .expect(201);
    const paths = [
      company('/result'),
      company(`/stores/${w.storeA.id}/result`),
      company(`/stores/${w.storeA.id}/bills/deleted`),
      company(`/employees/${employee.body.id}/costs`),
    ];
    for (const path of paths) {
      await t.http.get(path).set(owner).expect(200);
      for (const auth of [general, manager, attendant])
        await t.http.get(path).set(auth).expect(403);
    }
    const body = { name: 'Aluguel', month, amount: 900 };
    const bills = company(`/stores/${w.storeA.id}/bills`);
    for (const auth of [general, manager, attendant])
      await t.http.post(bills).set(auth).send(body).expect(403);
    const created = await t.http.post(bills).set(owner).send(body).expect(201);

    const result = await t.http
      .get(company(`/stores/${w.storeA.id}/result`))
      .set(owner)
      .expect(200);
    expect(result.body.netProfit).toBe(-900);

    // histórico dos valores: só o dono, nem o gerente geral
    const valueId = result.body.billLines[0].valueId as string;
    const audit = company(`/audit/expense-values/${valueId}`);
    await t.http.get(audit).set(owner).expect(200);
    await t.http.get(audit).set(general).expect(403);
    await t.http
      .get(company(`/audit/expenses/${created.body.id}`))
      .set(general)
      .expect(403);
  });

  it('outra empresa não enxerga nem altera', async () => {
    const other = await t.factory.world();
    const stranger = {
      Authorization: (await t.login(other.owner.email)).Authorization,
    };
    await t.http.get(company('/result')).set(stranger).expect(404);
    await t.http
      .get(`/api/companies/${other.company.id}/stores/${w.storeA.id}/result`)
      .set(stranger)
      .expect(404);
    await t.http
      .post(`/api/companies/${other.company.id}/employees`)
      .set(stranger)
      .send({ name: 'Maria', payType: 'MONTHLY', storeId: w.storeA.id })
      .expect(400);
    await t.http.get(store('/daily-payments')).set(stranger).expect(404);
  });

  it('funcionário sem acesso: gerente geral cadastra; o gerente só diarista da loja dele', async () => {
    const dto = { name: 'Maria', payType: 'MONTHLY', storeId: w.storeA.id };
    await t.http.post(company('/employees')).set(general).send(dto).expect(201);
    await t.http.post(company('/employees')).set(manager).send(dto).expect(403);

    const worker = await t.http
      .post(store('/daily-workers'))
      .set(manager)
      .send({ name: 'Pedro', dailyRate: 120 })
      .expect(201);
    expect(worker.body).toMatchObject({
      payType: 'DAILY',
      storeId: w.storeA.id,
    });
    await t.http
      .post(store('/daily-workers', w.storeB.id))
      .set(manager)
      .send({ name: 'Pedro' })
      .expect(404);
    await t.http
      .post(store('/daily-workers'))
      .set(attendant)
      .send({ name: 'Pedro' })
      .expect(403);
    // não dá para escapar da regra pelo corpo
    await t.http
      .patch(store(`/daily-workers/${worker.body.id}`))
      .set(manager)
      .send({ storeId: w.storeB.id })
      .expect(400);
  });

  it('a função de quem tem acesso é só do dono, e a equipe não traz salário', async () => {
    const members = await t.http
      .get(company('/members'))
      .set(general)
      .expect(200);
    const membershipId = members.body[0].membershipId as string;
    const path = company(`/members/${membershipId}/employee`);
    await t.http.put(path).set(general).send({ jobTitle: 'X' }).expect(403);
    const saved = await t.http
      .put(path)
      .set(owner)
      .send({ jobTitle: 'Caixa' })
      .expect(200);
    await t.http
      .post(company(`/employees/${saved.body.id}/costs`))
      .set(owner)
      .send({ kind: 'SALARY', month, amount: 1518 })
      .expect(201);
    const again = await t.http
      .get(company('/members'))
      .set(general)
      .expect(200);
    const row = again.body.find(
      (m: { membershipId: string }) => m.membershipId === membershipId,
    );
    expect(Object.keys(row.employee).sort()).toEqual([
      'id',
      'jobTitle',
      'payType',
    ]);
    expect(JSON.stringify(again.body)).not.toContain('1518');
  });

  it('diária: gerente lança e cancela; atendente não vê', async () => {
    const worker = await t.http
      .post(store('/daily-workers'))
      .set(manager)
      .send({ name: 'Pedro' })
      .expect(201);
    await t.factory.openCash(w.storeA.id, 500);
    const payment = await t.http
      .post(store('/daily-payments'))
      .set(manager)
      .send({
        employeeId: worker.body.id,
        day: `${month}-01`,
        amount: 120,
        paidFromCash: true,
      })
      .expect(201);
    expect(payment.body).toMatchObject({ day: `${month}-01`, amount: 120 });
    await t.http.get(store('/daily-payments')).set(attendant).expect(403);
    const list = await t.http
      .get(store(`/daily-payments?month=${month}`))
      .set(manager)
      .expect(200);
    expect(list.body).toHaveLength(1);
    await t.http
      .get(store(`/audit/daily-payments/${payment.body.id}`))
      .set(manager)
      .expect(200);
    await t.http
      .delete(store(`/daily-payments/${payment.body.id}`))
      .set(manager)
      .expect(200);
    await t.http
      .post(store(`/daily-payments/${payment.body.id}/restore`))
      .set(manager)
      .expect(200);
  });

  it('vale: gerente lança e cancela; atendente não vê; o resumo da pessoa é só do dono', async () => {
    const worker = await t.http
      .post(store('/daily-workers'))
      .set(manager)
      .send({ name: 'Pedro' })
      .expect(201);
    const people = await t.http
      .get(store('/advance-people'))
      .set(manager)
      .expect(200);
    expect(people.body.some((p: { name: string }) => p.name === 'Pedro')).toBe(
      true,
    );
    const advance = await t.http
      .post(store('/advances'))
      .set(manager)
      .send({
        employeeId: worker.body.id,
        kind: 'ADVANCE',
        day: `${month}-01`,
        amount: 50,
      })
      .expect(201);
    await t.http
      .post(store('/advances'))
      .set(manager)
      .send({
        employeeId: worker.body.id,
        kind: 'CASH_RETURN',
        day: `${month}-01`,
        amount: 60,
      })
      .expect(409);
    await t.http
      .post(store('/advances'))
      .set(manager)
      .send({ employeeId: worker.body.id, kind: 'X', day: 'ontem', amount: 0 })
      .expect(400);
    await t.http.get(store('/advances')).set(attendant).expect(403);
    await t.http.get(store('/advance-people')).set(attendant).expect(403);
    await t.http
      .get(store(`/audit/employee-advances/${advance.body.id}`))
      .set(manager)
      .expect(200);
    await t.http
      .get(company(`/employees/${worker.body.id}/advances`))
      .set(manager)
      .expect(403);
    const summary = await t.http
      .get(company(`/employees/${worker.body.id}/advances`))
      .set(owner)
      .expect(200);
    expect(summary.body.balance).toBe(50);
    await t.http
      .delete(store(`/advances/${advance.body.id}`))
      .set(manager)
      .expect(200);
    await t.http
      .post(store(`/advances/${advance.body.id}/restore`))
      .set(manager)
      .expect(200);
    // de outra loja não enxerga
    await t.http
      .delete(store(`/advances/${advance.body.id}`, w.storeB.id))
      .set(general)
      .expect(404);
  });

  it('valida o corpo: mês, valor e porcentagem', async () => {
    const bills = company(`/stores/${w.storeA.id}/bills`);
    for (const body of [
      { name: 'Luz', month: '2026-13', amount: 1 },
      { name: 'Luz', month, amount: -1 },
      { name: 'Luz', month, amount: 1.234 },
      { name: 'Luz', month },
      { name: '  ', month, amount: 1 },
      { name: 'Luz', month, amount: 1, storeId: w.storeB.id },
    ])
      await t.http.post(bills).set(owner).send(body).expect(400);
  });

  it('somente leitura: consulta funciona, lançar é bloqueado', async () => {
    await t.audit.runAsSystem('seed', () =>
      t.prisma.organization.update({
        where: { id: w.organization.id },
        data: { subscriptionStatus: 'CANCELED' },
      }),
    );
    await t.http.get(company('/result')).set(owner).expect(200);
    await t.http
      .post(company(`/stores/${w.storeA.id}/bills`))
      .set(owner)
      .send({ name: 'Luz', month, amount: 1 })
      .expect(402);
    await t.http
      .post(store('/daily-workers'))
      .set(manager)
      .send({ name: 'Pedro' })
      .expect(402);
  });
});
