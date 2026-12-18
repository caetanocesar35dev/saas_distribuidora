import { advanceBalance, cashMovementFor } from './advance-rules';

describe('regras dos vales e empréstimos', () => {
  it('saldo: vale e empréstimo somam, desconto e devolução baixam, em centavos', () => {
    expect(
      advanceBalance([
        { kind: 'ADVANCE', amount: 100.1 },
        { kind: 'LOAN', amount: 0.2 },
        { kind: 'SALARY_DEDUCTION', amount: 50.05 },
        { kind: 'CASH_RETURN', amount: 10 },
      ]),
    ).toBe(40.25);
    expect(advanceBalance([])).toBe(0);
  });

  it('caixa: o vale sai e a devolução entra; cancelar faz o contrário; desconto não mexe', () => {
    expect(cashMovementFor('ADVANCE', 'create')?.type).toBe('OUT');
    expect(cashMovementFor('LOAN', 'cancel')?.type).toBe('IN');
    expect(cashMovementFor('CASH_RETURN', 'create')?.type).toBe('IN');
    expect(cashMovementFor('CASH_RETURN', 'cancel')?.type).toBe('OUT');
    expect(cashMovementFor('SALARY_DEDUCTION', 'create')).toBeNull();
  });
});
