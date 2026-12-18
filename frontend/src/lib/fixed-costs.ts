import type { ExpenseLine, SaveFixedCostsBody } from "@/lib/api/types";
import { parsePercent, suggestedPercent } from "@/lib/expenses";

/**
 * Tela única de salário e custos fixos do funcionário (pedido do usuário, 2026-12-09): o salário e
 * todos os custos que repetem todo mês (FGTS, 13º, férias, VT, VR...) ficam num formulário só, com um
 * Salvar. O que é só de um mês (13º pago, bônus) fica à parte.
 */

export type CostUnit = "money" | "percent";

export interface CostRow {
  /** Chave da linha na tela. */
  key: string;
  /** Custo que já existe; null = novo. */
  id: string | null;
  name: string;
  unit: CostUnit;
  amount: number | undefined;
  /** Porcentagem como digitada ("8,33"). */
  percentText: string;
}

export interface FixedCostsForm {
  /** Salário que vale no mês; undefined = sem salário. */
  salary: number | undefined;
  rows: CostRow[];
}

/** Atalhos para acrescentar os custos fixos mais comuns. */
export const FIXED_COST_SHORTCUTS = [
  "FGTS",
  "13º salário",
  "Férias",
  "Vale-transporte",
  "Vale-refeição",
  "Plano de saúde",
];

/** Sugestões para o que é pago só num mês. */
export const ONE_OFF_SUGGESTIONS = [
  "13º salário (pagamento)",
  "Férias (pagamento)",
  "Bônus",
  "Horas extras",
  "Comissão",
  "Rescisão",
];

const percentText = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Custos fixos que valem no mês: o salário e os que não acabaram nem são só deste mês. */
export function fixedLines(lines: ExpenseLine[]): ExpenseLine[] {
  return lines.filter((l) => !l.ended && !l.oneOff);
}

/** O formulário com o que já vale no mês. */
export function formFromLines(lines: ExpenseLine[]): FixedCostsForm {
  const fixed = fixedLines(lines);
  const salary = fixed.find((l) => l.kind === "SALARY");
  return {
    salary: salary?.amount,
    rows: fixed
      .filter((l) => l.kind === "EMPLOYEE_COST")
      .map((l) => ({
        key: l.id,
        id: l.id,
        name: l.name,
        unit: l.percent !== null ? "percent" : "money",
        amount: l.percent === null ? l.amount : undefined,
        percentText: l.percent !== null ? percentText(l.percent) : "",
      })),
  };
}

/** Linha nova; nome conhecido (FGTS, 13º, férias) já vem com a porcentagem para o dono conferir. */
export function newRow(key: string, name = ""): CostRow {
  const suggested = suggestedPercent(name);
  return {
    key,
    id: null,
    name,
    unit: suggested !== undefined ? "percent" : "money",
    amount: undefined,
    percentText: suggested !== undefined ? percentText(suggested) : "",
  };
}

const cents = (value: number) => Math.round(value * 100);

/** Valor da linha em reais no mês (a porcentagem é do salário digitado). */
export function rowInReais(row: CostRow, salary: number | undefined): number | undefined {
  if (row.unit === "money") return row.amount;
  const percent = parsePercent(row.percentText);
  if (percent === undefined) return undefined;
  return Math.round(cents(salary ?? 0) * percent) / 10_000;
}

/** Total por mês do que está na tela. */
export function formTotal(form: FixedCostsForm): number {
  const total =
    cents(form.salary ?? 0) +
    form.rows.reduce((sum, row) => sum + cents(rowInReais(row, form.salary) ?? 0), 0);
  return total / 100;
}

/** Linha que ficou em branco (sem nome e sem valor): não conta. */
const isBlank = (row: CostRow) =>
  row.id === null &&
  row.name.trim() === "" &&
  row.amount === undefined &&
  row.percentText.trim() === "";

export type FixedCostsResult = { body: SaveFixedCostsBody | null } | { error: string };

/**
 * O que mandar para a API: só o que mudou em relação ao que vale no mês (`body: null` = nada mudou),
 * ou o erro para mostrar.
 */
export function fixedCostsBody(
  month: string,
  initial: FixedCostsForm,
  form: FixedCostsForm,
): FixedCostsResult {
  const rows = form.rows.filter((r) => !isBlank(r));
  const names = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim();
    if (row.id === null && name === "") return { error: "Dê um nome a cada custo." };
    const key = name.toLowerCase();
    if (names.has(key)) return { error: `"${name}" aparece duas vezes.` };
    names.add(key);
    if (row.unit === "money" ? !row.amount : parsePercent(row.percentText) === undefined)
      return {
        error:
          row.unit === "money"
            ? `Informe o valor de ${name}.`
            : `Informe a porcentagem de ${name} (até 2 casas, como 8,33).`,
      };
    if (row.unit === "percent" && !form.salary)
      return { error: `${name} é uma porcentagem do salário: informe o salário.` };
  }

  const body: SaveFixedCostsBody = { month, costs: [], ended: [] };
  if (form.salary !== initial.salary) {
    if (form.salary === undefined || form.salary <= 0) body.salary = null;
    else body.salary = form.salary;
    if (body.salary === null && initial.salary === undefined) delete body.salary;
  }

  const before = new Map(initial.rows.map((r) => [r.id, r]));
  for (const row of rows) {
    const value =
      row.unit === "money" ? { amount: row.amount } : { percent: parsePercent(row.percentText) };
    if (row.id === null) {
      body.costs.push({ name: row.name.trim(), ...value });
      continue;
    }
    const old = before.get(row.id);
    const same =
      old !== undefined &&
      old.unit === row.unit &&
      (row.unit === "money"
        ? old.amount === row.amount
        : parsePercent(old.percentText) === parsePercent(row.percentText));
    if (!same) body.costs.push({ id: row.id, ...value });
  }
  const kept = new Set(rows.map((r) => r.id));
  for (const old of initial.rows) if (old.id && !kept.has(old.id)) body.ended.push(old.id);

  const changed = body.salary !== undefined || body.costs.length > 0 || body.ended.length > 0;
  return { body: changed ? body : null };
}
