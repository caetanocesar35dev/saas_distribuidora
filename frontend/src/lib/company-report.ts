import type { CompanyResult, Dashboard } from "@/lib/api/types";
import { formatDateTime, formatInt, formatMoney } from "@/lib/format";
import { escapeHtml } from "@/lib/receipt";
import { describeMonths } from "@/lib/report-period";
import {
  reportCards as cards,
  reportNote,
  reportPageHtml,
  reportTable as table,
} from "@/lib/report-html";
import { averageTicket } from "@/lib/sale-channels";
import { SITE_NAME } from "@/lib/seo";

/**
 * Relatório do Painel da empresa para imprimir (pedido do usuário, 2026-12-22): uma página A4 com o
 * período e as lojas escolhidos. Todo texto passa por `escapeHtml`. O lucro bruto e líquido só entra
 * quando vem `result` (só o dono o recebe). Com `showProfit: false` (caixa na tela), nenhum valor de
 * lucro sai no papel: nem o quadro de lucro bruto e líquido, nem o lucro recebido e o lucro vendido.
 */
export interface CompanyReportInput {
  companyName: string;
  /** "Todas as lojas" ou os nomes das lojas escolhidas. */
  stores: string;
  /** "Este mês", "De 05/03/2026 a 20/03/2026"... */
  periodTitle: string;
  /** Datas do período, quando o nome é de um atalho ("De 01/03/2026 a 15/03/2026"). */
  periodDates: string;
  dashboard: Dashboard;
  result?: CompanyResult | null;
  /** true = os dias não cobrem os meses inteiros (o lucro bruto e líquido usa os meses inteiros). */
  partialMonths?: boolean;
  /** false = sem nenhum valor de lucro (padrão: com). */
  showProfit?: boolean;
  generatedAt?: Date;
}

const e = escapeHtml;
const money = (value: number | undefined) => e(formatMoney(value ?? 0));

/** Tira a coluna `index` quando `drop` é true (a coluna de lucro, no relatório sem lucro). */
const without = <T>(items: T[], index: number, drop: boolean): T[] =>
  drop ? items.filter((_, i) => i !== index) : items;

function salesSection(d: Dashboard, profit: boolean): string {
  const p = d.period ?? d.month;
  return `<h2>Vendas no período</h2>${cards(
    without(
      [
        { label: "Faturamento", value: money(p.revenue) },
        { label: "Lucro recebido", value: money(p.profit) },
        { label: "Vendas", value: e(formatInt(p.count)) },
        { label: "Valor médio por venda", value: money(averageTicket(p.revenue, p.count)) },
      ],
      1,
      !profit,
    ),
  )}${cards([
    { label: "Vendido no fiado", value: money(p.fiado.revenue) },
    { label: "Fiado recebido", value: money(p.fiadoReceived) },
    { label: "Cascos vendidos", value: money(p.bottles), hint: "Fora do faturamento e do lucro." },
    { label: "Fiado em aberto hoje", value: money(d.debt) },
  ])}`;
}

function resultSection(r: CompanyResult, partialMonths: boolean): string {
  const months = describeMonths(r.from, r.to);
  const rows = r.byStore.map((s) => [
    e(s.storeName),
    money(s.sales.profit),
    money(s.expenses.bills),
    money(s.expenses.employees),
    money(s.expenses.daily),
    money(s.netProfit),
  ]);
  if (r.companyCosts.total > 0)
    rows.push([
      "Custos da empresa",
      "",
      "",
      money(r.companyCosts.total),
      "",
      money(-r.companyCosts.total),
    ]);
  const notes = [
    "Lucro bruto: só o lucro das vendas dos produtos, sem descontar despesas (o fiado entra quando o cliente paga). Lucro líquido: o bruto menos contas, funcionários e diárias.",
    partialMonths &&
      `As despesas são lançadas por mês: este quadro usa os meses inteiros (${months}), não só os dias escolhidos.`,
    r.storesFiltered &&
      "Com só algumas lojas, os custos da empresa (de quem trabalha em mais de uma loja) ficam de fora.",
  ].filter(Boolean) as string[];
  return `<h2>Lucro bruto e lucro líquido · ${e(months)}</h2>${cards([
    { label: "Lucro bruto", value: money(r.sales.profit) },
    { label: "Despesas", value: money(r.expenses.total) },
    { label: "Lucro líquido", value: money(r.netProfit) },
  ])}${table(["Loja", "Lucro bruto", "Contas", "Funcionários", "Diárias", "Lucro líquido"], rows, {
    total: [
      r.storesFiltered ? "Total das lojas escolhidas" : "Total da empresa",
      money(r.sales.profit),
      money(r.expenses.bills),
      money(r.expenses.employees),
      money(r.expenses.daily),
      money(r.netProfit),
    ],
  })}${notes.map(reportNote).join("")}`;
}

function byStoreSection(d: Dashboard, profit: boolean): string {
  if (!d.byStore || d.byStore.length === 0) return "";
  return `<h2>Por loja</h2>${table(
    without(["Loja", "Faturamento", "Lucro recebido", "Vendas", "Fiado em aberto"], 2, !profit),
    d.byStore.map((s) => {
      const p = s.period ?? s.month;
      return without(
        [e(s.storeName), money(p.revenue), money(p.profit), e(formatInt(p.count)), money(s.debt)],
        2,
        !profit,
      );
    }),
  )}`;
}

function channelsSection(d: Dashboard, profit: boolean): string {
  if (d.byChannel.length === 0) return "";
  return `<h2>Por origem</h2>${table(
    without(
      ["Origem", "Vendas", "Faturamento", "Valor médio por venda", "Lucro vendido"],
      4,
      !profit,
    ),
    d.byChannel.map((c) =>
      without(
        [
          e(c.name),
          e(formatInt(c.count)),
          money(c.revenue),
          money(averageTicket(c.revenue, c.count)),
          money(c.profit),
        ],
        4,
        !profit,
      ),
    ),
  )}`;
}

function categoriesSection(d: Dashboard, profit: boolean): string {
  if (d.byCategory.length === 0) return "";
  return `<h2>Por categoria</h2>${table(
    without(["Categoria", "Faturamento", "Lucro vendido"], 2, !profit),
    d.byCategory.map((c) => without([e(c.name), money(c.revenue), money(c.profit)], 2, !profit)),
  )}`;
}

function topProductsSection(d: Dashboard): string {
  if (d.topProducts.length === 0) return "";
  return `<h2>Produtos mais vendidos</h2>${table(
    ["Produto", "Quantidade"],
    d.topProducts.map((p) => [e(p.name), `${e(formatInt(p.quantity))} un.`]),
  )}`;
}

export function companyReportHtml(input: CompanyReportInput): string {
  const d = input.dashboard;
  const generated = formatDateTime(input.generatedAt ?? new Date());
  const empty = (d.period ?? d.month).count === 0;
  const profit = input.showProfit !== false;
  const dates = input.periodDates !== input.periodTitle ? ` (${e(input.periodDates)})` : "";
  return reportPageHtml({
    title: `Relatório · ${input.companyName} · ${input.periodTitle}`,
    heading: "Relatório da empresa",
    meta: [
      `<b>${e(input.companyName)}</b>`,
      `Período: <b>${e(input.periodTitle)}</b>${dates}`,
      `Lojas: <b>${e(input.stores)}</b>`,
      `Gerado em ${e(generated)}`,
      ...(profit ? [] : ["Sem os valores de lucro"]),
    ],
    body: [
      salesSection(d, profit),
      empty ? reportNote("Nenhuma venda no período.") : "",
      profit && input.result ? resultSection(input.result, input.partialMonths ?? false) : "",
      byStoreSection(d, profit),
      channelsSection(d, profit),
      categoriesSection(d, profit),
      topProductsSection(d),
    ].join("\n"),
    footer: `${SITE_NAME} · Relatório gerencial, NÃO É DOCUMENTO FISCAL. Vendas canceladas ficam de fora.`,
  });
}
