import { describe, expect, it } from "vitest";
import type { ExpenseLine } from "@/lib/api/types";
import {
  fixedCostsBody,
  formFromLines,
  formTotal,
  newRow,
  type FixedCostsForm,
} from "./fixed-costs";

const line = (extra: Partial<ExpenseLine>): ExpenseLine => ({
  id: "x",
  kind: "EMPLOYEE_COST",
  name: "Custo",
  valueId: "v",
  since: "2026-12",
  amount: 0,
  percent: null,
  nextChange: null,
  ended: false,
  oneOff: false,
  ...extra,
});

const LINES = [
  line({ id: "s", kind: "SALARY", name: "Salário", amount: 1500 }),
  line({ id: "f", name: "FGTS", amount: 120, percent: 8 }),
  line({ id: "vt", name: "Vale-transporte", amount: 200 }),
  line({ id: "b", name: "Bônus", amount: 300, oneOff: true }),
  line({ id: "old", name: "Plano de saúde", amount: 0, ended: true }),
];

describe("tela única de custos fixos", () => {
  it("monta o formulário só com os fixos que valem no mês", () => {
    const form = formFromLines(LINES);
    expect(form.salary).toBe(1500);
    expect(form.rows.map((r) => [r.name, r.unit, r.amount, r.percentText])).toEqual([
      ["FGTS", "percent", undefined, "8"],
      ["Vale-transporte", "money", 200, ""],
    ]);
    expect(formTotal(form)).toBe(1820);
  });

  it("nada mudou: não manda nada", () => {
    const form = formFromLines(LINES);
    expect(fixedCostsBody("2026-12", form, formFromLines(LINES))).toEqual({ body: null });
  });

  it("manda só o que mudou: salário, valor alterado, custo novo e o que saiu", () => {
    const initial = formFromLines(LINES);
    const form: FixedCostsForm = {
      salary: 2000,
      rows: [{ ...initial.rows[1], amount: 250 }, { ...newRow("n", "Férias") }, newRow("vazia")],
    };
    expect(form.rows[1].percentText).toBe("11,11");
    // o FGTS acompanha o salário digitado, antes de salvar
    expect(formTotal({ ...form, rows: [...form.rows, initial.rows[0]] })).toBe(
      2632.2, // 2000 + 250 + 222,20 + 160
    );
    expect(fixedCostsBody("2027-01", initial, form)).toEqual({
      body: {
        month: "2027-01",
        salary: 2000,
        costs: [
          { id: "vt", amount: 250 },
          { name: "Férias", percent: 11.11 },
        ],
        ended: ["f"],
      },
    });
  });

  it("apagar o salário encerra; sem salário antes, não manda", () => {
    const initial = formFromLines(LINES.filter((l) => l.kind === "SALARY"));
    expect(fixedCostsBody("2026-12", initial, { salary: undefined, rows: [] })).toEqual({
      body: { month: "2026-12", salary: null, costs: [], ended: [] },
    });
    const empty: FixedCostsForm = { salary: undefined, rows: [] };
    expect(fixedCostsBody("2026-12", empty, empty)).toEqual({ body: null });
  });

  it("recusa custo sem nome, sem valor, repetido ou em % sem salário", () => {
    const empty: FixedCostsForm = { salary: 1000, rows: [] };
    const check = (rows: FixedCostsForm["rows"], salary: number | null = 1000) =>
      fixedCostsBody("2026-12", empty, { salary: salary ?? undefined, rows });
    expect(check([{ ...newRow("a"), amount: 10 }])).toEqual({ error: "Dê um nome a cada custo." });
    expect(check([newRow("a", "Vale-refeição")])).toEqual({
      error: "Informe o valor de Vale-refeição.",
    });
    expect(
      check([
        { ...newRow("a", "VR"), amount: 10 },
        { ...newRow("b", "vr"), amount: 20 },
      ]),
    ).toEqual({ error: '"vr" aparece duas vezes.' });
    expect(check([newRow("a", "FGTS")], null)).toEqual({
      error: "FGTS é uma porcentagem do salário: informe o salário.",
    });
  });
});
