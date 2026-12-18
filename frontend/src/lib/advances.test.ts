import { describe, expect, it } from "vitest";
import { advanceError, cashOptionLabel, isDebt, signedAmount } from "./advances";

describe("vales e empréstimos", () => {
  it("vale e empréstimo aumentam a dívida; desconto e devolução baixam", () => {
    expect(isDebt("ADVANCE")).toBe(true);
    expect(isDebt("LOAN")).toBe(true);
    expect(isDebt("SALARY_DEDUCTION")).toBe(false);
    expect(signedAmount("ADVANCE", "R$ 10,00")).toBe("+ R$ 10,00");
    expect(signedAmount("CASH_RETURN", "R$ 10,00")).toBe("− R$ 10,00");
  });

  it("o caixa: vale sai, devolução entra, desconto no salário não passa", () => {
    expect(cashOptionLabel("LOAN")).toBe("Saiu do dinheiro do caixa");
    expect(cashOptionLabel("CASH_RETURN")).toBe("Entrou no caixa");
    expect(cashOptionLabel("SALARY_DEDUCTION")).toBeNull();
  });

  it("a baixa não passa do que a pessoa deve", () => {
    expect(advanceError("ADVANCE", undefined, 0)).toBe("Informe o valor.");
    expect(advanceError("ADVANCE", 500, 0)).toBeNull();
    expect(advanceError("SALARY_DEDUCTION", 10, 0)).toBe("Esta pessoa não deve nada.");
    expect(advanceError("CASH_RETURN", 100.01, 100)).toBe("O valor passa do que a pessoa deve.");
    expect(advanceError("CASH_RETURN", 100, 100)).toBeNull();
  });
});
