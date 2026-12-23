import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { MembershipsService } from '../account/memberships.service';
import { StoresService } from '../account/stores.service';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';
import { CashRegisterService } from '../cash-register/cash-register.service';
import type { CompanyTenant } from '../common/decorators/access.decorators';
import { addMonths, monthInTz } from '../common/utils/month';
import { formatDayInTz } from '../common/utils/time';
import { DashboardService } from '../dashboard/dashboard.service';
import { World } from '../../test/helpers/factory';
import {
  createServiceTest,
  ServiceTestContext,
} from '../../test/helpers/service-module';
import { DailyPaymentsService } from './daily-payments.service';
import { EmployeeAdvancesService } from './employee-advances.service';
import { EmployeesService } from './employees.service';
import { ExpensesService } from './expenses.service';
import { ResultsService } from './results.service';

const TZ = process.env.APP_TIMEZONE ?? 'America/Recife';
const NOW = monthInTz(new Date(), TZ);
const TODAY = formatDayInTz(new Date(), TZ);
const NEXT = addMonths(NOW, 1);
const LAST = addMonths(NOW, -1);

describe('Funcionários, despesas e resultado do mês', () => {
  let ctx: ServiceTestContext;
  let employees: EmployeesService;
  let expenses: ExpensesService;
  let results: ResultsService;
  let payments: DailyPaymentsService;
  let advances: EmployeeAdvancesService;
  let memberships: MembershipsService;
  let stores: StoresService;
  let cash: CashRegisterService;
  let w: World;

  beforeAll(async () => {
    ctx = await createServiceTest([
      EmployeesService,
      ExpensesService,
      ResultsService,
      DailyPaymentsService,
      EmployeeAdvancesService,
      DashboardService,
      MembershipsService,
      StoresService,
      CashRegisterService,
      AuthService,
      TokenService,
    ]);
    employees = ctx.module.get(EmployeesService);
    expenses = ctx.module.get(ExpensesService);
    results = ctx.module.get(ResultsService);
    payments = ctx.module.get(DailyPaymentsService);
    advances = ctx.module.get(EmployeeAdvancesService);
    memberships = ctx.module.get(MembershipsService);
    stores = ctx.module.get(StoresService);
    cash = ctx.module.get(CashRegisterService);
  });
  beforeEach(async () => {
    await ctx.reset();
    w = await ctx.factory.world();
  });
  afterAll(() => ctx.close());

  const as = <T>(fn: () => Promise<T>) =>
    ctx.asRequest(fn, { userId: w.owner.id, endpoint: 'POST /api/teste' });
  const keys = () => ({
    companyId: w.company.id,
    organizationId: w.organization.id,
  });
  const ownerTenant = async (): Promise<CompanyTenant> => {
    const membership = await ctx.prisma.membership.findFirstOrThrow({
      where: { userId: w.owner.id },
    });
    return {
      ...keys(),
      isBillingOwner: true,
      subscription: {} as CompanyTenant['subscription'],
      role: 'OWNER',
      membershipId: membership.id,
      isGeneralManager: false,
      storeIds: [w.storeA.id, w.storeB.id],
    };
  };
  const bill = (name: string, amount: number, extra: object = {}) =>
    as(() =>
      expenses.createBill(w.company.id, w.storeA.id, {
        name,
        month: NOW,
        amount,
        ...extra,
      }),
    );
  const cleaner = (extra: object = {}) =>
    as(() =>
      employees.create(keys(), {
        name: 'Maria Faxineira',
        jobTitle: 'Faxineira',
        payType: 'MONTHLY',
        storeId: w.storeA.id,
        ...extra,
      }),
    );
  const salary = (employeeId: string, amount: number, month = NOW) =>
    as(() =>
      expenses.createEmployeeCost(w.company.id, employeeId, {
        kind: 'SALARY',
        month,
        amount,
      }),
    );
  /** Venda à vista direta, só com o que o painel lê. */
  const sale = (storeId: string, total: number, totalCost: number) =>
    ctx.audit.runAsSystem('seed', () =>
      ctx.prisma.sale.create({
        data: { storeId, total, totalCost, paymentMethod: 'PIX' },
      }),
    );
  /** Funcionário com acesso, já com salário anotado. */
  const memberWithSalary = async (storeIds: string[], amount: number) => {
    const { membership } = await ctx.factory.member(
      w.company.id,
      storeIds.map((storeId) => ({ storeId, role: 'EMPLOYEE' as const })),
    );
    const employee = await as(() =>
      employees.saveMember(w.company.id, membership.id, {
        jobTitle: 'Atendente',
      }),
    );
    await salary(employee.id, amount, LAST);
    return { membershipId: membership.id, employeeId: employee.id };
  };
  const storeResult = (storeId = w.storeA.id, month = NOW) =>
    results.forStore(w.company.id, storeId, month);
  const companyResult = (month = NOW) =>
    results.forCompany(w.company.id, { month });

  describe('contas da loja', () => {
    it('lucro depois das despesas = lucro das vendas − contas do mês inteiro', async () => {
      await sale(w.storeA.id, 1000, 600);
      await bill('Aluguel', 250);
      await bill('Luz', 80.5);

      const result = await storeResult();
      expect(result.sales).toMatchObject({ revenue: 1000, profit: 400 });
      expect(result.expenses).toEqual({
        bills: 330.5,
        employees: 0,
        daily: 0,
        total: 330.5,
      });
      expect(result.netProfit).toBe(69.5);
      expect(result.billLines.map((l) => l.name)).toEqual(['Aluguel', 'Luz']);
      // a outra loja não recebe as contas desta
      expect((await storeResult(w.storeB.id)).expenses.total).toBe(0);
    });

    it('repete no mês seguinte e não existe no anterior; mudar vale do mês em diante', async () => {
      const { id } = await bill('Luz', 100);
      await as(() =>
        expenses.setValue(w.company.id, id, { month: NEXT, amount: 150 }),
      );
      expect((await storeResult(w.storeA.id, LAST)).expenses.bills).toBe(0);
      expect((await storeResult()).expenses.bills).toBe(100);
      expect((await storeResult(w.storeA.id, NEXT)).expenses.bills).toBe(150);
      expect(
        (await storeResult(w.storeA.id, addMonths(NEXT, 3))).billLines[0],
      ).toMatchObject({ amount: 150, since: NEXT });
    });

    it('só neste mês não passa para o seguinte', async () => {
      await bill('Conserto do freezer', 700, { onlyThisMonth: true });
      expect((await storeResult()).expenses.bills).toBe(700);
      const next = await storeResult(w.storeA.id, NEXT);
      expect(next.expenses.bills).toBe(0);
    });

    it('mesmo nome no mesmo mês é recusado; depois de encerrada, volta a usar a mesma', async () => {
      const { id } = await bill('Internet', 100);
      await expect(bill('internet', 120)).rejects.toBeInstanceOf(
        ConflictException,
      );
      await as(() =>
        expenses.setValue(w.company.id, id, { month: NEXT, amount: 0 }),
      );
      const again = await as(() =>
        expenses.createBill(w.company.id, w.storeA.id, {
          name: 'Internet',
          month: addMonths(NEXT, 1),
          amount: 130,
        }),
      );
      expect(again.id).toBe(id);
    });

    it('excluir tira de todos os meses; aparece nas excluídas e volta ao reativar', async () => {
      const { id } = await bill('Aluguel', 900);
      await as(() => expenses.remove(w.company.id, id));
      expect((await storeResult()).expenses.bills).toBe(0);
      const deleted = await expenses.listDeletedBills(
        w.company.id,
        w.storeA.id,
      );
      expect(deleted).toMatchObject([{ id, name: 'Aluguel', amount: 900 }]);
      await as(() => expenses.restore(w.company.id, id));
      expect((await storeResult()).expenses.bills).toBe(900);
    });

    it('conta em porcentagem, mês longe demais e outra empresa são recusados', async () => {
      await expect(bill('Luz', 0, { percent: 8 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      const { id } = await bill('Luz', 10);
      await expect(
        as(() =>
          expenses.setValue(w.company.id, id, {
            month: addMonths(NOW, 13),
            amount: 1,
          }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const other = await ctx.factory.world();
      await expect(
        as(() =>
          expenses.setValue(other.company.id, id, { month: NOW, amount: 1 }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        as(() =>
          expenses.createBill(other.company.id, w.storeA.id, {
            name: 'Luz',
            month: NOW,
            amount: 1,
          }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        results.forStore(other.company.id, w.storeA.id),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('grava histórico com o autor', async () => {
      const { id } = await bill('Aluguel', 900);
      await as(() =>
        expenses.setValue(w.company.id, id, { month: NOW, amount: 950 }),
      );
      const rows = await ctx.prisma.expenseValueHistory.findMany({
        where: { expenseId: id },
        orderBy: { historyStart: 'asc' },
      });
      expect(rows.map((r) => r.amount)).toEqual([900, 950]);
      expect(rows[1].modifierId).toBe(w.owner.id);
    });
  });

  describe('custo de funcionário', () => {
    it('salário e encargos (R$ e %) pesam na loja de quem trabalha em uma só', async () => {
      const { id } = await cleaner();
      await salary(id, 1500);
      await as(() =>
        expenses.createEmployeeCost(w.company.id, id, {
          kind: 'EMPLOYEE_COST',
          name: 'FGTS',
          month: NOW,
          percent: 8,
        }),
      );
      await as(() =>
        expenses.createEmployeeCost(w.company.id, id, {
          kind: 'EMPLOYEE_COST',
          name: 'Vale-transporte',
          month: NOW,
          amount: 200,
        }),
      );
      const result = await storeResult();
      expect(result.expenses.employees).toBe(1820);
      expect(result.employeeCosts[0]).toMatchObject({
        name: 'Maria Faxineira',
        total: 1820,
        storeId: w.storeA.id,
      });

      // mudou o salário: o FGTS acompanha
      const line = result.employeeCosts[0].lines.find(
        (l) => l.kind === 'SALARY',
      )!;
      await as(() =>
        expenses.setValue(w.company.id, line.id, { month: NEXT, amount: 2000 }),
      );
      expect((await storeResult(w.storeA.id, NEXT)).expenses.employees).toBe(
        2360,
      );
    });

    it('tela única: salva salário e custos fixos juntos, muda, encerra, e é tudo ou nada', async () => {
      const { id } = await cleaner();
      const save = (dto: object, month = NOW) =>
        as(() =>
          expenses.saveFixedCosts(w.company.id, id, {
            month,
            costs: [],
            ended: [],
            ...dto,
          }),
        );
      await save({
        salary: 1500,
        costs: [
          { name: 'FGTS', percent: 8 },
          { name: 'Vale-transporte', amount: 200 },
        ],
      });
      const costs = (await storeResult()).employeeCosts[0];
      expect(costs.total).toBe(1820);
      expect(costs.lines.every((l) => !l.oneOff)).toBe(true);

      // no mês seguinte: aumenta o salário, muda o VT e tira o FGTS, numa chamada só
      const fgts = costs.lines.find((l) => l.name === 'FGTS')!;
      const vt = costs.lines.find((l) => l.name === 'Vale-transporte')!;
      await save(
        { salary: 2000, costs: [{ id: vt.id, amount: 250 }], ended: [fgts.id] },
        NEXT,
      );
      expect((await storeResult(w.storeA.id, NEXT)).expenses.employees).toBe(
        2250,
      );
      // o mês atual não mudou
      expect((await storeResult()).expenses.employees).toBe(1820);

      // um erro no meio desfaz tudo: nome repetido de um custo que já vale
      await expect(
        save({ salary: 9999, costs: [{ name: 'vale-transporte', amount: 1 }] }),
      ).rejects.toThrow(/Já existe/);
      expect((await storeResult()).expenses.employees).toBe(1820);

      // custo de outra pessoa não passa
      const other = await cleaner({ name: 'João Entregador' });
      await as(() =>
        expenses.saveFixedCosts(w.company.id, other.id, {
          month: NOW,
          salary: 1000,
          costs: [],
          ended: [],
        }),
      );
      const otherSalary = (await storeResult()).employeeCosts.find(
        (c) => c.employeeId === other.id,
      )!.lines[0];
      await expect(
        save({ costs: [{ id: otherSalary.id, amount: 5 }] }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('pagamento só deste mês aparece como avulso', async () => {
      const { id } = await cleaner();
      await salary(id, 1500);
      await as(() =>
        expenses.createEmployeeCost(w.company.id, id, {
          kind: 'EMPLOYEE_COST',
          name: '13º salário (pagamento)',
          month: NOW,
          amount: 1500,
          onlyThisMonth: true,
        }),
      );
      const lines = (await storeResult()).employeeCosts[0].lines;
      expect(lines.find((l) => l.kind === 'SALARY')!.oneOff).toBe(false);
      expect(lines.find((l) => l.name.startsWith('13º'))!.oneOff).toBe(true);
      expect((await storeResult(w.storeA.id, NEXT)).expenses.employees).toBe(
        1500,
      );
    });

    it('um salário por pessoa no mês; salário não aceita porcentagem', async () => {
      const { id } = await cleaner();
      await salary(id, 1500);
      await expect(salary(id, 1600)).rejects.toThrow(/já tem salário/);
      const other = await cleaner({ name: 'João Entregador' });
      await expect(
        as(() =>
          expenses.createEmployeeCost(w.company.id, other.id, {
            kind: 'SALARY',
            month: NOW,
            percent: 10,
          }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('quem trabalha em mais de uma loja é custo da empresa, não das lojas', async () => {
      await sale(w.storeA.id, 5000, 2000);
      await memberWithSalary([w.storeA.id, w.storeB.id], 1000);
      const { id } = await cleaner({ storeId: null });
      await salary(id, 400);

      expect((await storeResult()).expenses.employees).toBe(0);
      const company = await companyResult();
      expect(company.companyCosts.total).toBe(1400);
      expect(company.expenses.total).toBe(1400);
      expect(company.netProfit).toBe(1600);
      expect(company.byStore[0].netProfit).toBe(3000);
    });

    it('ganhar a segunda loja passa o custo para a empresa só do mês atual em diante', async () => {
      const { membershipId } = await memberWithSalary([w.storeA.id], 1000);
      expect((await storeResult()).expenses.employees).toBe(1000);

      const tenant = await ownerTenant();
      await as(() =>
        memberships.setRole(tenant, membershipId, w.storeB.id, 'EMPLOYEE'),
      );
      expect((await storeResult()).expenses.employees).toBe(0);
      expect((await companyResult()).companyCosts.total).toBe(1000);
      // o mês passado não muda
      expect((await storeResult(w.storeA.id, LAST)).expenses.employees).toBe(
        1000,
      );
      expect((await companyResult(LAST)).companyCosts.total).toBe(0);

      // perdeu a primeira loja: volta a ser de uma loja só, agora a B
      await as(() =>
        memberships.removeFromStore(tenant, membershipId, w.storeA.id),
      );
      expect((await storeResult(w.storeB.id)).expenses.employees).toBe(1000);
    });

    it('excluir uma das lojas devolve o custo à loja que sobrou', async () => {
      await memberWithSalary([w.storeA.id, w.storeB.id], 1000);
      await as(() => stores.remove(w.company.id, w.storeB.id));
      expect((await storeResult()).expenses.employees).toBe(1000);
      await as(() => stores.restore(w.company.id, w.storeB.id));
      expect((await companyResult()).companyCosts.total).toBe(1000);
    });

    it('trocar a loja de quem não tem acesso muda do mês atual em diante', async () => {
      const { id } = await cleaner();
      await salary(id, 800, LAST);
      await as(() =>
        employees.update(w.company.id, id, { storeId: w.storeB.id }),
      );
      expect((await storeResult(w.storeA.id, LAST)).expenses.employees).toBe(
        800,
      );
      expect((await storeResult()).expenses.employees).toBe(0);
      expect((await storeResult(w.storeB.id)).expenses.employees).toBe(800);
    });

    it('removido conta até o mês da saída; reativado no mesmo mês continua igual', async () => {
      const { id } = await cleaner();
      await salary(id, 800, LAST);
      await as(() => employees.remove(w.company.id, id));
      expect((await storeResult()).expenses.employees).toBe(800);
      expect((await storeResult()).employeeCosts[0].removed).toBe(true);
      expect((await storeResult(w.storeA.id, NEXT)).expenses.employees).toBe(0);
      await expect(
        as(() =>
          expenses.createEmployeeCost(w.company.id, id, {
            kind: 'EMPLOYEE_COST',
            name: 'Rescisão',
            month: NEXT,
            amount: 10,
          }),
        ),
      ).rejects.toThrow(/já saiu da equipe/);

      await as(() => employees.restore(keys(), id));
      expect((await storeResult(w.storeA.id, NEXT)).expenses.employees).toBe(
        800,
      );
    });

    it('quem volta depois de meses fora não conta nos meses em que esteve fora', async () => {
      const { employeeId, membershipId } = await memberWithSalary(
        [w.storeA.id],
        1000,
      );
      const value = await ctx.prisma.expenseValue.findFirstOrThrow({
        where: { expense: { employeeId } },
      });
      const start = addMonths(NOW, -6);
      const removedAt = new Date(`${addMonths(NOW, -4)}-15T12:00:00.000Z`);
      await ctx.audit.runAsSystem('seed', async () => {
        await ctx.prisma.expenseValue.update({
          where: { id: value.id },
          data: { month: new Date(`${start}-01T00:00:00.000Z`) },
        });
        await ctx.prisma.membershipStore.updateMany({
          where: { membershipId },
          data: { deletedAt: removedAt },
        });
        await ctx.prisma.membership.update({
          where: { id: membershipId },
          data: { deletedAt: removedAt },
        });
      });
      expect((await storeResult()).expenses.employees).toBe(0);

      await as(() => memberships.restore(w.company.id, membershipId));
      const at = async (offset: number) =>
        (await storeResult(w.storeA.id, addMonths(NOW, offset))).expenses
          .employees;
      expect(await at(-5)).toBe(1000);
      expect(await at(-4)).toBe(1000); // mês da saída
      expect(await at(-3)).toBe(0);
      expect(await at(-1)).toBe(0);
      expect(await at(0)).toBe(1000);
    });

    it('dar acesso a quem não tinha mantém o cadastro e o salário', async () => {
      const { id } = await cleaner();
      await salary(id, 800);
      const tenant = await ownerTenant();
      const invited = await as(() =>
        memberships.invite(
          tenant,
          { id: w.owner.id, name: 'Dono' },
          {
            name: 'Maria Faxineira',
            email: 'maria@teste.com',
            stores: [{ storeId: w.storeB.id, role: 'EMPLOYEE' }],
            employeeId: id,
          },
        ),
      );
      const row = await ctx.prisma.employee.findFirstOrThrow({ where: { id } });
      expect(row).toMatchObject({
        membershipId: invited.membershipId,
        storeId: null,
      });
      expect((await storeResult(w.storeB.id)).expenses.employees).toBe(800);
      expect(await employees.list(w.company.id)).toHaveLength(0);
      // de novo: já tem acesso
      await expect(
        as(() =>
          memberships.invite(
            tenant,
            { id: w.owner.id, name: 'Dono' },
            {
              name: 'Outra',
              email: 'outra@teste.com',
              stores: [{ storeId: w.storeB.id, role: 'EMPLOYEE' }],
              employeeId: id,
            },
          ),
        ),
      ).rejects.toThrow(/já tem acesso/);
    });
  });

  describe('resultado da empresa por intervalo de meses e lojas (decidido pelo usuário, 2026-12-22)', () => {
    it('soma as vendas e as despesas de cada mês do intervalo', async () => {
      await sale(w.storeA.id, 5000, 2000);
      await bill('Aluguel', 100, { month: LAST });
      const { id } = await cleaner();
      await salary(id, 1000, LAST);

      const range = await results.forCompany(w.company.id, {
        from: LAST,
        to: NOW,
      });
      expect(range).toMatchObject({
        from: LAST,
        to: NOW,
        storesFiltered: false,
      });
      expect(range.sales.profit).toBe(3000);
      expect(range.expenses).toEqual({
        bills: 200,
        employees: 2000,
        daily: 0,
        total: 2200,
      });
      expect(range.netProfit).toBe(800);
      expect(range.byStore[0]).toMatchObject({ netProfit: 800 });

      // um mês só continua igual
      const month = await companyResult();
      expect(month).toMatchObject({ from: NOW, to: NOW });
      expect(month.expenses.total).toBe(1100);
    });

    it('só as lojas escolhidas: os custos da empresa ficam de fora', async () => {
      await sale(w.storeB.id, 1000, 400);
      await memberWithSalary([w.storeA.id, w.storeB.id], 500);

      const all = await results.forCompany(w.company.id, {
        from: LAST,
        to: NOW,
      });
      expect(all.companyCosts.total).toBe(1000);
      expect(all.companyCosts.employeeCosts).toEqual([
        expect.objectContaining({ total: 1000, removed: false }),
      ]);

      const onlyB = await results.forCompany(w.company.id, {
        from: LAST,
        to: NOW,
        storeIds: [w.storeB.id],
      });
      expect(onlyB.storesFiltered).toBe(true);
      expect(onlyB.byStore.map((s) => s.storeId)).toEqual([w.storeB.id]);
      expect(onlyB.companyCosts).toEqual({ total: 0, employeeCosts: [] });
      expect(onlyB.sales.profit).toBe(600);
      expect(onlyB.netProfit).toBe(600);

      // as duas lojas marcadas = todas
      const both = await results.forCompany(w.company.id, {
        storeIds: [w.storeA.id, w.storeB.id],
      });
      expect(both.storesFiltered).toBe(false);
    });

    it('recusa intervalo invertido, mais de 24 meses e loja de outra empresa', async () => {
      await expect(
        results.forCompany(w.company.id, { from: NOW, to: LAST }),
      ).rejects.toThrow('O mês inicial não pode ser depois do mês final.');
      await expect(
        results.forCompany(w.company.id, {
          from: addMonths(NOW, -24),
          to: NOW,
        }),
      ).rejects.toThrow('Escolha no máximo 24 meses.');
      const other = await ctx.factory.world();
      await expect(
        results.forCompany(w.company.id, { storeIds: [other.storeA.id] }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('limite do plano', () => {
    const limit = (maxEmployees: number) =>
      ctx.audit.runAsSystem('seed', () =>
        ctx.prisma.plan.update({
          where: { id: w.plan.id },
          data: { maxEmployees },
        }),
      );

    it('quem não tem acesso conta na vaga, ao cadastrar e ao reativar', async () => {
      await limit(1);
      const first = await cleaner();
      await expect(cleaner({ name: 'João Entregador' })).rejects.toThrow(
        /permite 1 funcionário/,
      );
      await as(() => employees.remove(w.company.id, first.id));
      await cleaner({ name: 'João Entregador' });
      await expect(
        as(() => employees.restore(keys(), first.id)),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('convidar conta com eles; dar acesso a um deles não gasta outra vaga', async () => {
      await limit(1);
      const { id } = await cleaner();
      const tenant = await ownerTenant();
      const invite = (employeeId?: string) =>
        as(() =>
          memberships.invite(
            tenant,
            { id: w.owner.id, name: 'Dono' },
            {
              name: 'Maria Faxineira',
              email: 'maria@teste.com',
              stores: [{ storeId: w.storeA.id, role: 'EMPLOYEE' }],
              employeeId,
            },
          ),
        );
      await expect(invite()).rejects.toBeInstanceOf(ConflictException);
      await invite(id);
    });
  });

  describe('diárias', () => {
    const worker = (extra: object = {}) =>
      as(() =>
        employees.createDailyWorker(keys(), w.storeA.id, {
          name: 'Pedro Ajudante',
          dailyRate: 120,
          ...extra,
        }),
      );
    const pay = (employeeId: string, extra: object = {}) =>
      as(() =>
        payments.create(w.company.id, w.storeA.id, {
          employeeId,
          day: TODAY,
          amount: 120,
          ...extra,
        }),
      );

    it('pesa na loja do dia e entra no resultado do mês', async () => {
      const { id } = await worker();
      await pay(id);
      await pay(id, { amount: 80.25, note: 'meio período' });
      const result = await storeResult();
      expect(result.expenses.daily).toBe(200.25);
      expect(result.dailyTotals).toMatchObject([
        { name: 'Pedro Ajudante', days: 1, total: 200.25 },
      ]);
      expect((await companyResult()).expenses.daily).toBe(200.25);
      expect((await storeResult(w.storeA.id, LAST)).expenses.daily).toBe(0);
    });

    it('quem trabalha em várias lojas pesa na loja em que trabalhou no dia', async () => {
      const { id } = await as(() =>
        employees.create(keys(), {
          name: 'Zé Entregador',
          payType: 'DAILY',
          storeId: null,
        }),
      );
      await as(() =>
        payments.create(w.company.id, w.storeB.id, {
          employeeId: id,
          day: TODAY,
          amount: 100,
        }),
      );
      expect((await storeResult(w.storeB.id)).expenses.daily).toBe(100);
      expect((await companyResult()).companyCosts.total).toBe(0);
    });

    it('dia no futuro, dia que não existe, mensalista e diarista de outra loja são recusados', async () => {
      const { id } = await worker();
      await expect(
        pay(id, { day: `${addMonths(NOW, 2)}-01` }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(pay(id, { day: '2026-02-31' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      const monthly = await cleaner();
      await expect(pay(monthly.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        as(() =>
          payments.create(w.company.id, w.storeB.id, {
            employeeId: id,
            day: TODAY,
            amount: 10,
          }),
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('paga com o dinheiro do caixa: lança a sangria; cancelar devolve e reativar tira de novo', async () => {
      const { id } = await worker();
      await ctx.factory.openCash(w.storeA.id, 200);
      const balance = async () =>
        (await cash.current(w.storeA.id))!.currentBalance;

      const payment = await pay(id, { paidFromCash: true });
      expect(payment.paidFromCash).toBe(true);
      expect(await balance()).toBe(80);

      await as(() => payments.remove(w.storeA.id, payment.id));
      expect(await balance()).toBe(200);
      expect((await storeResult()).expenses.daily).toBe(0);
      expect(
        (await payments.list(w.storeA.id, { deleted: true })).map((p) => p.id),
      ).toEqual([payment.id]);

      await as(() => payments.restore(w.storeA.id, payment.id));
      expect(await balance()).toBe(80);
      expect((await storeResult()).expenses.daily).toBe(120);
      // o atendente vê os movimentos do caixa: sem o nome de quem recebeu
      const movements = (await cash.current(w.storeA.id))!.movements;
      expect(movements.every((m) => !m.description?.includes('Pedro'))).toBe(
        true,
      );
    });

    it('sem saldo no caixa: recusa e não lança a diária', async () => {
      const { id } = await worker();
      await ctx.factory.openCash(w.storeA.id, 50);
      await expect(pay(id, { paidFromCash: true })).rejects.toThrow(
        /Saldo insuficiente/,
      );
      expect(await payments.list(w.storeA.id)).toHaveLength(0);
    });

    it('o gerente só altera diarista sem acesso e da loja dele', async () => {
      const mine = await worker();
      const several = await as(() =>
        employees.create(keys(), {
          name: 'Zé Entregador',
          payType: 'DAILY',
          storeId: null,
        }),
      );
      const monthly = await cleaner();
      const rename = (id: string, storeId: string) =>
        as(() =>
          employees.update(w.company.id, id, { name: 'Novo Nome' }, storeId),
        );
      await rename(mine.id, w.storeA.id);
      await expect(rename(mine.id, w.storeB.id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(rename(several.id, w.storeA.id)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(rename(monthly.id, w.storeA.id)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      const list = await employees.listDailyWorkers(w.company.id, w.storeA.id);
      expect(list.map((e) => [e.name, e.canEdit])).toEqual([
        ['Novo Nome', true],
        ['Zé Entregador', false],
      ]);
    });

    it('quem tem acesso e recebe por diária aparece só nas lojas dele', async () => {
      const { membership } = await ctx.factory.member(w.company.id, [
        { storeId: w.storeA.id, role: 'EMPLOYEE' },
      ]);
      await as(() =>
        employees.saveMember(w.company.id, membership.id, { payType: 'DAILY' }),
      );
      expect(
        await employees.listDailyWorkers(w.company.id, w.storeA.id),
      ).toHaveLength(1);
      expect(
        await employees.listDailyWorkers(w.company.id, w.storeB.id),
      ).toHaveLength(0);
    });
  });

  describe('vales e empréstimos', () => {
    const launch = (extra: object, storeId = w.storeA.id) =>
      as(() =>
        advances.create(w.company.id, storeId, {
          kind: 'ADVANCE',
          day: TODAY,
          amount: 100,
          ...extra,
        }),
      );

    it('o saldo é o que saiu menos o que voltou; não é despesa', async () => {
      const { id } = await cleaner();
      await launch({ employeeId: id, amount: 200 });
      await launch({ employeeId: id, kind: 'LOAN', amount: 1000 });
      await launch({ employeeId: id, kind: 'SALARY_DEDUCTION', amount: 250 });
      const people = await advances.people(w.company.id, w.storeA.id);
      expect(people.find((p) => p.employeeId === id)!.balance).toBe(950);
      expect((await advances.forEmployee(w.company.id, id)).balance).toBe(950);
      // não entra no resultado do mês
      expect((await storeResult()).expenses.total).toBe(0);
      // descontar mais do que deve é recusado
      await expect(
        launch({ employeeId: id, kind: 'CASH_RETURN', amount: 950.01 }),
      ).rejects.toThrow(/passa do que a pessoa deve/);
    });

    it('vale da gaveta sai do caixa e devolução entra; cancelar desfaz, sem o nome da pessoa', async () => {
      const { id } = await cleaner();
      await ctx.factory.openCash(w.storeA.id, 300);
      const balance = async () =>
        (await cash.current(w.storeA.id))!.currentBalance;
      const advance = await launch({ employeeId: id, amount: 100, cash: true });
      expect(advance.cash).toBe(true);
      expect(await balance()).toBe(200);
      const back = await launch({
        employeeId: id,
        kind: 'CASH_RETURN',
        amount: 40,
        cash: true,
      });
      expect(await balance()).toBe(240);

      // cancelar o vale com devolução lançada deixaria saldo negativo
      await expect(
        as(() => advances.remove(w.storeA.id, advance.id)),
      ).rejects.toThrow(/Cancele antes/);
      await as(() => advances.remove(w.storeA.id, back.id));
      expect(await balance()).toBe(200);
      await as(() => advances.remove(w.storeA.id, advance.id));
      expect(await balance()).toBe(300);
      expect(
        (await advances.list(w.storeA.id, { deleted: true })).map((a) => a.id),
      ).toEqual(expect.arrayContaining([advance.id, back.id]));

      await as(() => advances.restore(w.storeA.id, advance.id));
      expect(await balance()).toBe(200);
      const movements = (await cash.current(w.storeA.id))!.movements;
      expect(movements.every((m) => !m.description?.includes('Maria'))).toBe(
        true,
      );
    });

    it('desconto no salário não passa pelo caixa; dia no futuro é recusado', async () => {
      const { id } = await cleaner();
      await launch({ employeeId: id });
      await expect(
        launch({ employeeId: id, kind: 'SALARY_DEDUCTION', cash: true }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        launch({ employeeId: id, day: `${addMonths(NOW, 2)}-01` }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('quem tem acesso ganha o cadastro no 1º vale; só quem trabalha na loja', async () => {
      const { membership } = await ctx.factory.member(w.company.id, [
        { storeId: w.storeA.id, role: 'EMPLOYEE' },
      ]);
      const before = await advances.people(w.company.id, w.storeA.id);
      expect(
        before.find((p) => p.membershipId === membership.id),
      ).toMatchObject({ employeeId: null, balance: 0 });
      const advance = await launch({ membershipId: membership.id });
      const after = await advances.people(w.company.id, w.storeA.id);
      expect(after.find((p) => p.membershipId === membership.id)).toMatchObject(
        { employeeId: advance.employeeId, balance: 100 },
      );

      // na loja B a pessoa não trabalha
      await expect(
        launch({ membershipId: membership.id }, w.storeB.id),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        launch({ employeeId: advance.employeeId }, w.storeB.id),
      ).rejects.toBeInstanceOf(NotFoundException);
      // a faxineira de uma loja só não aparece na outra
      const { id } = await cleaner();
      expect(
        (await advances.people(w.company.id, w.storeB.id)).some(
          (p) => p.employeeId === id,
        ),
      ).toBe(false);
    });
  });
});
