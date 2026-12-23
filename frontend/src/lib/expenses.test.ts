import { describe, expect, it } from "vitest";
import type { ExpenseLine, MonthSummary } from "@/lib/api/types";
import {
  coveredShare,
  formatPercent,
  parsePercent,
  resultMessage,
  suggestedPercent,
  valueOrigin,
} from "./expenses";

const line = (extra: Partial<ExpenseLine> = {}): ExpenseLine => ({
  id: "e1",
  kind: "BILL",
  name: "Luz",
  valueId: "v1",
  since: "2026-12",
  amount: 100,
  percent: null,
  nextChange: null,
  ended: false,
  oneOff: false,
  ...extra,
});

const summary = (profit: number, total: number): MonthSummary => ({
  sales: { revenue: 1000, profit, count: 1, fiadoRevenue: 0 },
  expenses: { bills: total, employees: 0, daily: 0, total },
  netProfit: profit - total,
});

describe("despesas", () => {
  it("diz de que mês vem o valor", () => {
    expect(valueOrigin(line(), "2026-12")).toBe("valor deste mês");
    expect(valueOrigin(line({ since: "2026-11" }), "2026-12")).toBe("repetido de nov/2026");
    expect(valueOrigin(line({ since: "2026-11", nextChange: "2027-01" }), "2026-12")).toBe(
      "repetido de nov/2026, muda em jan/2027",
    );
    expect(valueOrigin(line({ ended: true }), "2026-12")).toBe("encerrada neste mês");
  });

  it("porcentagem: lê e escreve com vírgula", () => {
    expect(parsePercent("8,33")).toBe(8.33);
    expect(parsePercent("8%")).toBe(8);
    expect(parsePercent("0")).toBeUndefined();
    expect(parsePercent("8,333")).toBeUndefined();
    expect(parsePercent("abc")).toBeUndefined();
    expect(formatPercent(8.33)).toBe("8,33%");
    expect(suggestedPercent(" fgts ")).toBe(8);
    expect(suggestedPercent("Vale-transporte")).toBeUndefined();
  });

  describe("frase do resultado", () => {
    it("mês em andamento: quanto falta ou quanto já sobrou", () => {
      const negative = resultMessage(summary(300, 1000), "2026-12", "2026-12");
      expect(negative.tone).toBe("danger");
      expect(negative.text).toMatch(/Faltam R\$\s700,00 de lucro/);
      expect(resultMessage(summary(1500, 1000), "2026-12", "2026-12").tone).toBe("success");
    });

    it("mês fechado, mês que não começou e mês sem despesa", () => {
      expect(resultMessage(summary(300, 1000), "2026-11", "2026-12").text).toMatch(
        /passaram do lucro bruto em R\$\s700,00/,
      );
      expect(resultMessage(summary(0, 1000), "2027-01", "2026-12").text).toMatch(
        /ainda não começou/,
      );
      expect(resultMessage(summary(300, 0), "2026-12", "2026-12").tone).toBe("neutral");
    });

    it("intervalo de meses fala do período inteiro", () => {
      const lost = resultMessage(summary(300, 1000), "2026-11", "2026-12", "2026-09");
      expect(lost.tone).toBe("danger");
      expect(lost.text).toMatch(
        /No período, as despesas passaram do lucro bruto em R\$\s700,00\.$/,
      );
      const now = resultMessage(summary(1500, 1000), "2026-12", "2026-12", "2026-10");
      expect(now.tone).toBe("success");
      expect(now.text).toMatch(/sobraram R\$\s500,00 depois das despesas\. O mês atual entra/);
      expect(resultMessage(summary(300, 0), "2026-12", "2026-12", "2026-10").text).toMatch(
        /Nenhuma despesa lançada no período/,
      );
    });
  });

  it("quanto das despesas já está coberto, entre 0 e 100", () => {
    expect(coveredShare(summary(250, 1000))).toBe(25);
    expect(coveredShare(summary(-50, 1000))).toBe(0);
    expect(coveredShare(summary(5000, 1000))).toBe(100);
    expect(coveredShare(summary(5, 0))).toBe(100);
  });
});
