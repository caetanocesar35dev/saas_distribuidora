import { describe, expect, it } from "vitest";
import type { CompanyResult, Dashboard, MonthSummary, PeriodStats } from "@/lib/api/types";
import { companyReportHtml, type CompanyReportInput } from "./company-report";

const stats = (revenue: number, profit: number, count: number): PeriodStats => ({
  revenue,
  profit,
  count,
  fiado: { revenue: 0, profit: 0 },
  fiadoProfitReceived: 0,
  fiadoReceived: 0,
  bottles: 0,
});

const dashboard: Dashboard = {
  today: stats(0, 0, 0),
  week: stats(0, 0, 0),
  month: stats(0, 0, 0),
  period: stats(1500, 600, 30),
  range: { from: "2026-03-01", to: "2026-03-15", granularity: "DAY" },
  topProducts: [{ productId: "p1", code: "1", name: "Cerveja <Lata>", quantity: 120 }],
  byCategory: [{ categoryId: null, name: "Sem categoria", revenue: 1500, profit: 600 }],
  byChannel: [{ channelId: "c1", name: "Balcão", count: 30, revenue: 1500, profit: 600 }],
  chart: [],
  lowStock: [],
  debt: 250,
  byStore: [
    {
      storeId: "s1",
      storeName: "Loja Centro",
      today: stats(0, 0, 0),
      week: stats(0, 0, 0),
      month: stats(0, 0, 0),
      period: stats(1500, 600, 30),
      debt: 250,
    },
  ],
};

const summary = (profit: number, total: number): MonthSummary => ({
  sales: { revenue: 1500, profit, count: 30, fiadoRevenue: 0 },
  expenses: { bills: total, employees: 0, daily: 0, total },
  netProfit: profit - total,
});

const result: CompanyResult = {
  ...summary(600, 200),
  from: "2026-03",
  to: "2026-03",
  currentMonth: "2026-03",
  storesFiltered: true,
  companyCosts: { total: 0, employeeCosts: [] },
  byStore: [{ ...summary(600, 200), storeId: "s1", storeName: "Loja Centro" }],
};

const input = (patch: Partial<CompanyReportInput> = {}): CompanyReportInput => ({
  companyName: "Distribuidora & Cia",
  stores: "Loja Centro",
  periodTitle: "Este mês",
  periodDates: "De 01/03/2026 a 15/03/2026",
  dashboard,
  generatedAt: new Date("2026-03-15T15:00:00Z"),
  ...patch,
});

/** Texto sem as tags e com espaços normalizados (o real usa espaço fixo). */
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("relatório da empresa para imprimir", () => {
  it("cabeçalho com empresa, período, datas e lojas; texto escapado", () => {
    const html = companyReportHtml(input());
    expect(html).toContain("@page { size: A4");
    expect(html).toContain("Distribuidora &amp; Cia");
    expect(html).toContain("Cerveja &lt;Lata&gt;");
    expect(html).not.toContain("<Lata>");
    const t = text(html);
    expect(t).toContain("Período: Este mês (De 01/03/2026 a 15/03/2026)");
    expect(t).toContain("Lojas: Loja Centro");
    expect(t).toContain("NÃO É DOCUMENTO FISCAL");
  });

  it("vendas, por loja, origens, categorias e mais vendidos", () => {
    const t = text(companyReportHtml(input()));
    expect(t).toMatch(/Faturamento R\$\s1\.500,00/);
    expect(t).toMatch(/Lucro recebido R\$\s600,00/);
    expect(t).toMatch(/Valor médio por venda R\$\s50,00/);
    expect(t).toMatch(/Fiado em aberto hoje R\$\s250,00/);
    expect(t).toContain("Por loja");
    expect(t).toContain("Por origem");
    expect(t).toContain("Por categoria");
    expect(t).toContain("120 un.");
  });

  it("sem result (gerente geral), não sai o lucro bruto e líquido", () => {
    expect(text(companyReportHtml(input()))).not.toContain("Lucro líquido");
  });

  it("com result (dono): bruto, despesas, líquido e os avisos", () => {
    const t = text(companyReportHtml(input({ result, partialMonths: true })));
    expect(t).toContain("Lucro bruto e lucro líquido · março de 2026");
    expect(t).toMatch(/Lucro líquido R\$\s400,00/);
    expect(t).toContain("Total das lojas escolhidas");
    expect(t).toContain("usa os meses inteiros (março de 2026)");
    expect(t).toContain("os custos da empresa");
  });

  it("sem lucro: nenhum valor de lucro sai no papel, o resto continua", () => {
    const html = companyReportHtml(input({ result, showProfit: false }));
    const t = text(html);
    expect(t).toContain("Sem os valores de lucro");
    expect(t).not.toMatch(/lucro (bruto|líquido|recebido|vendido)/i);
    expect(t).not.toMatch(/R\$\s600,00/);
    expect(t).toMatch(/Faturamento R\$\s1\.500,00/);
    expect(t).toContain("Por loja");
    expect(t).toContain("Por origem");
    expect(t).toContain("120 un.");
    // as tabelas perdem só a coluna de lucro
    expect(html).toContain("<th>Faturamento</th><th>Vendas</th><th>Fiado em aberto</th>");
  });

  it("período sem vendas avisa", () => {
    const empty = { ...dashboard, period: stats(0, 0, 0) };
    expect(text(companyReportHtml(input({ dashboard: empty })))).toContain(
      "Nenhuma venda no período.",
    );
  });
});
