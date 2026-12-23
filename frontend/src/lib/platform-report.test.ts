import { describe, expect, it } from "vitest";
import type { PlatformAnalytics } from "@/lib/api/types";
import { platformReportHtml } from "./platform-report";

const conversion = { signups: 10, converted: 3, undecided: 2, rate: 37.5 };

const data: PlatformAnalytics = {
  period: { from: "2026-11-01", to: "2026-11-30", granularity: "DAY" },
  totals: {
    organizations: 10,
    allOrganizations: 42,
    stores: 15,
    paying: 3,
    inTrial: 5,
    converted: 4,
    canceled: 1,
  },
  conversion,
  money: { monthlyInCents: 53700, purchasesInCents: 356400, purchases: 1 },
  series: [
    { bucket: "2026-11-01", signups: 4, converted: 1, canceled: 0, purchasesInCents: 0 },
    { bucket: "2026-11-02", signups: 6, converted: 3, canceled: 1, purchasesInCents: 356400 },
  ],
  byStatus: [{ status: "TRIAL", count: 5, share: 50 }],
  byState: [{ state: "BA", organizations: 6, paying: 2, stores: 9, share: 60 }],
  byCity: [{ state: "BA", city: "Salvador", organizations: 6, paying: 2, stores: 9, share: 60 }],
  byPlan: [
    { planId: "p1", name: "Básico", paying: 3, purchased: 1, share: 100, monthlyInCents: 53700 },
  ],
  byDiscovery: [{ ...conversion, source: "INSTAGRAM", share: 100 }],
  discoveryOthers: [{ text: "Feira <de> bebidas", count: 2 }],
  bySource: [{ ...conversion, source: "DIRECT", share: 100 }],
  representatives: [
    {
      id: "r1",
      name: "Rafael & Cia",
      code: "RAFAEL-REP",
      removed: false,
      signups: 2,
      rate: 50,
      sales: 1,
      bySubscription: 1,
      byPurchase: 0,
      monthlyInCents: 17900,
      purchasesInCents: 0,
      commissionInCents: 8950,
    },
  ],
  usage: {
    total: 8,
    buckets: [{ bucket: "NEVER", count: 2, share: 25 }],
    inactive: [
      {
        organizationId: "o1",
        name: "Distribuidora Parada",
        status: "TRIAL",
        createdAt: "2026-11-02T12:00:00Z",
        lastSaleAt: null,
        sales30d: 0,
        bucket: "NEVER",
      },
    ],
  },
};

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const report = (patch: Partial<PlatformAnalytics> = {}) =>
  platformReportHtml({
    periodTitle: "Novembro de 2026",
    data: { ...data, ...patch },
    generatedAt: new Date("2026-12-22T15:00:00Z"),
  });

describe("relatório da plataforma para imprimir", () => {
  it("página A4 com o período, as seções e o texto escapado", () => {
    const html = report();
    expect(html).toContain("@page { size: A4");
    expect(html).toContain("Rafael &amp; Cia");
    expect(html).toContain("Feira &lt;de&gt; bebidas (2)");
    expect(html).not.toContain("<de>");
    const t = text(html);
    expect(t).toContain("Relatório da plataforma");
    expect(t).toContain("Período: Novembro de 2026");
    for (const title of [
      "Números",
      "Cadastros, pagamentos e cancelamentos por dia",
      "Situação das distribuidoras",
      "Pagantes por plano",
      "Onde estão as distribuidoras",
      "Como conheceram o sistema",
      "De onde vieram os cadastros",
      "Representantes",
      "Quem está usando",
      "Paradas há mais tempo",
    ])
      expect(t).toContain(title);
    expect(t).toContain("Cadastradas no período");
    expect(t).toContain("Salvador BA");
    expect(t).toContain("1º Rafael &amp; Cia (RAFAEL-REP)");
    expect(t).toContain("Nunca vendeu");
    expect(t).toContain("Receita mensal estimada");
    // o total da tabela por dia soma os cadastros
    expect(t).toMatch(/Total 10 4 1/);
  });

  it("para o suporte (sem dinheiro), nenhum valor em reais", () => {
    // a API nem manda os campos de dinheiro para o suporte
    const withoutMoney = {
      money: null,
      series: data.series.map((s) => ({ ...s, purchasesInCents: undefined })),
      byPlan: data.byPlan.map((p) => ({ ...p, monthlyInCents: undefined })),
      representatives: data.representatives.map((r) => ({
        ...r,
        monthlyInCents: undefined,
        purchasesInCents: undefined,
        commissionInCents: undefined,
      })),
    };
    const t = text(report(withoutMoney));
    expect(t).toContain("Sem valores em dinheiro");
    expect(t).not.toContain("R$");
    expect(t).not.toContain("Comissão");
    expect(t).not.toContain("Receita mensal");
  });

  it("sem filtro, chama de Distribuidoras e não explica o período", () => {
    const t = text(report({ period: { from: null, to: null, granularity: "MONTH" } }));
    expect(t).toContain("Distribuidoras");
    expect(t).not.toContain("Cadastradas no período");
    expect(t).not.toContain("se cadastraram no período");
  });

  it("muitas cidades: só as 30 com mais distribuidoras", () => {
    const byCity = Array.from({ length: 35 }, (_, i) => ({
      state: "SP",
      city: `Cidade ${i + 1}`,
      organizations: 1,
      paying: 0,
      stores: 1,
      share: 1,
    }));
    const t = text(report({ byCity }));
    expect(t).toContain("As 30 cidades com mais distribuidoras");
    expect(t).toContain("Cidade 30 SP");
    expect(t).not.toContain("Cidade 31 SP");
  });
});
