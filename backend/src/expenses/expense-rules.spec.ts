import {
  employeeCosts,
  EmployeeRow,
  effectiveValue,
  ExpenseRow,
  lineOf,
  plannedValues,
  valueInReais,
  ValueRow,
} from './expense-rules';

const value = (
  month: string,
  amount: number,
  extra: Partial<ValueRow> = {},
): ValueRow => ({
  id: `v-${month}`,
  month,
  amount,
  percent: null,
  storeId: 'loja-a',
  ...extra,
});

const bill = (...values: ValueRow[]): ExpenseRow => ({
  id: 'e1',
  kind: 'BILL',
  name: 'Luz',
  values,
});

describe('regras das despesas do mês', () => {
  it('o valor repete até mudar e mudar não altera os meses passados', () => {
    const values = [value('2026-10', 300), value('2026-12', 350)];
    expect(effectiveValue(values, '2026-09')).toBeNull();
    expect(effectiveValue(values, '2026-10')!.amount).toBe(300);
    expect(effectiveValue(values, '2026-11')!.amount).toBe(300);
    expect(effectiveValue(values, '2027-03')!.amount).toBe(350);
  });

  it('a linha diz de que mês vem o valor e quando muda', () => {
    const expense = bill(value('2026-10', 300), value('2026-12', 350));
    expect(lineOf(expense, '2026-11')).toMatchObject({
      amount: 300,
      since: '2026-10',
      nextChange: '2026-12',
      ended: false,
    });
    expect(lineOf(expense, '2026-09')).toBeNull();
  });

  it('valor 0 encerra: aparece no mês em que acabou e some depois', () => {
    const expense = bill(value('2026-10', 300), value('2026-12', 0));
    expect(lineOf(expense, '2026-12')).toMatchObject({
      amount: 0,
      ended: true,
    });
    expect(lineOf(expense, '2027-01')).toBeNull();
  });

  it('porcentagem é do salário, arredondada em centavos', () => {
    expect(valueInReais({ amount: 0, percent: 8 }, 1518)).toBe(121.44);
    expect(valueInReais({ amount: 0, percent: 8.33 }, 1518)).toBe(126.45);
    expect(valueInReais({ amount: 220, percent: null }, 1518)).toBe(220);
  });

  describe('só neste mês', () => {
    it('despesa nova: conta no mês e acaba no seguinte', () => {
      expect(
        plannedValues([], {
          month: '2026-12',
          amount: 500,
          percent: null,
          storeId: 'loja-a',
          onlyThisMonth: true,
        }),
      ).toEqual([
        { month: '2026-12', amount: 500, percent: null, storeId: 'loja-a' },
        { month: '2027-01', amount: 0, percent: null, storeId: 'loja-a' },
      ]);
    });

    it('despesa que já existe: o mês seguinte continua com o que valia', () => {
      const planned = plannedValues([value('2026-10', 300)], {
        month: '2026-12',
        amount: 900,
        percent: null,
        storeId: 'loja-a',
        onlyThisMonth: true,
      });
      expect(planned.map((p) => [p.month, p.amount])).toEqual([
        ['2026-12', 900],
        ['2027-01', 300],
      ]);
    });

    it('não mexe no mês seguinte quando ele já tem valor próprio', () => {
      const planned = plannedValues(
        [value('2026-10', 300), value('2027-01', 400)],
        {
          month: '2026-12',
          amount: 900,
          percent: null,
          storeId: 'loja-a',
          onlyThisMonth: true,
        },
      );
      expect(planned).toHaveLength(1);
    });

    it('pagamento só deste mês é avulso; o fixo mudado só num mês continua fixo', () => {
      const oneOff = bill(value('2026-12', 500), value('2027-01', 0));
      expect(lineOf(oneOff, '2026-12')).toMatchObject({ oneOff: true });
      const changed = bill(
        value('2026-10', 300),
        value('2026-12', 900),
        value('2027-01', 300),
      );
      expect(lineOf(changed, '2026-12')).toMatchObject({ oneOff: false });
      // acabou antes e voltou só neste mês: também é avulso
      const back = bill(
        value('2026-08', 300),
        value('2026-10', 0),
        value('2026-12', 500),
        value('2027-01', 0),
      );
      expect(lineOf(back, '2026-12')).toMatchObject({ oneOff: true });
      // fixo que começa neste mês e segue
      expect(lineOf(bill(value('2026-12', 500)), '2026-12')).toMatchObject({
        oneOff: false,
      });
    });
  });

  describe('custos do funcionário', () => {
    const employee = (extra: Partial<EmployeeRow> = {}): EmployeeRow => ({
      id: 'f1',
      membershipId: null,
      name: 'Ana',
      jobTitle: 'Atendente',
      payType: 'MONTHLY',
      endMonth: null,
      expenses: [
        {
          id: 'fgts',
          kind: 'EMPLOYEE_COST',
          name: 'FGTS',
          values: [value('2026-10', 0, { percent: 8 })],
        },
        {
          id: 'salario',
          kind: 'SALARY',
          name: 'Salário',
          values: [value('2026-10', 2000), value('2026-12', 2500)],
        },
      ],
      ...extra,
    });

    it('o encargo em % acompanha o salário de cada mês; o salário vem primeiro', () => {
      const nov = employeeCosts(employee(), '2026-11')!;
      expect(nov.lines.map((l) => [l.name, l.amount])).toEqual([
        ['Salário', 2000],
        ['FGTS', 160],
      ]);
      expect(nov.total).toBe(2160);
      expect(employeeCosts(employee(), '2026-12')!.total).toBe(2700);
    });

    it('quem saiu conta até o mês da saída, inclusive', () => {
      const left = employee({ endMonth: '2026-11' });
      expect(employeeCosts(left, '2026-11')).toMatchObject({
        total: 2160,
        removed: true,
      });
      expect(employeeCosts(left, '2026-12')).toBeNull();
    });
  });
});
