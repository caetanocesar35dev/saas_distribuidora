import {
  ANALYTICS_STATUS_LABEL,
  conversionHint,
  formatRate,
  formatShare,
  SOURCE_LABEL,
  stateName,
  USAGE_LABEL,
} from "@/lib/analytics";
import { bucketLabel } from "@/lib/analytics-period";
import type { PlatformAnalytics } from "@/lib/api/types";
import { discoveryLabel } from "@/lib/discovery";
import { capitalize, formatCents, formatDate, formatDateTime, formatInt } from "@/lib/format";
import { escapeHtml } from "@/lib/receipt";
import { reportCards, reportNote, reportPageHtml, reportTable } from "@/lib/report-html";
import { SITE_NAME } from "@/lib/seo";

/**
 * Relatório do Painel da plataforma para imprimir (pedido do usuário, 2026-12-22): os mesmos números
 * da tela, com o período escolhido, numa página A4. Só o que a API mandou: o suporte não recebe
 * dinheiro nem comissões (`money` null), e da distribuidora nunca saem valores de venda. Todo texto
 * passa por `escapeHtml`.
 */
export interface PlatformReportInput {
  /** `periodTitle` de `lib/analytics-period`. */
  periodTitle: string;
  data: PlatformAnalytics;
  generatedAt?: Date;
}

const e = escapeHtml;
const int = (value: number) => e(formatInt(value));
const cents = (value: number | undefined) => e(formatCents(value ?? 0));
const share = (value: number) => e(formatShare(value));

function numbersSection(data: PlatformAnalytics, filtered: boolean): string {
  const { totals, money } = data;
  return `<h2>Números</h2>${reportCards([
    {
      label: filtered ? "Cadastradas no período" : "Distribuidoras",
      value: int(totals.organizations),
      hint: filtered
        ? `${formatInt(totals.stores)} lojas. No total, ${formatInt(totals.allOrganizations)} distribuidoras.`
        : `${formatInt(totals.stores)} lojas.`,
    },
    { label: "Pagantes", value: int(totals.paying), hint: "Em dia, atrasadas ou compraram." },
    { label: "Em teste agora", value: int(totals.inTrial) },
    {
      label: "Conversão",
      value: e(formatRate(data.conversion.rate)),
      hint: conversionHint(data.conversion),
    },
    { label: "Pagaram pela 1ª vez", value: int(totals.converted) },
    { label: "Cancelamentos", value: int(totals.canceled) },
    ...(money
      ? [
          {
            label: "Receita mensal estimada",
            value: cents(money.monthlyInCents),
            hint: "Ativas e atrasadas × preço do plano, sem descontos.",
          },
          {
            label: filtered ? "Compras no período" : "Compras do sistema",
            value: cents(money.purchasesInCents),
            hint: `${formatInt(money.purchases)} ${money.purchases === 1 ? "compra confirmada" : "compras confirmadas"}.`,
          },
        ]
      : []),
  ])}`;
}

function seriesSection(data: PlatformAnalytics): string {
  if (data.series.length === 0) return "";
  const withMoney = data.money !== null;
  const per = data.period.granularity === "DAY" ? "dia" : "mês";
  const headers = [capitalize(per), "Cadastros", "Pagaram pela 1ª vez", "Cancelamentos"];
  if (withMoney) headers.push("Compras");
  const rows = data.series.map((s) => {
    const row = [e(bucketLabel(s.bucket)), int(s.signups), int(s.converted), int(s.canceled)];
    if (withMoney) row.push(cents(s.purchasesInCents));
    return row;
  });
  const sum = (key: "signups" | "converted" | "canceled") =>
    data.series.reduce((total, s) => total + s[key], 0);
  const total = ["Total", int(sum("signups")), int(sum("converted")), int(sum("canceled"))];
  if (withMoney) total.push(cents(data.series.reduce((t, s) => t + (s.purchasesInCents ?? 0), 0)));
  return `<h2>Cadastros, pagamentos e cancelamentos por ${per}</h2>${reportTable(headers, rows, { total })}`;
}

function statusSection(data: PlatformAnalytics): string {
  return `<h2>Situação das distribuidoras</h2>${reportTable(
    ["Situação", "Distribuidoras", "Parte"],
    data.byStatus.map((s) => [e(ANALYTICS_STATUS_LABEL[s.status]), int(s.count), share(s.share)]),
  )}`;
}

function plansSection(data: PlatformAnalytics): string {
  const withMoney = data.money !== null;
  const headers = ["Plano", "Pagantes", "Compraram", "Parte"];
  if (withMoney) headers.push("Por mês");
  return `<h2>Pagantes por plano</h2>${
    data.byPlan.length === 0
      ? reportNote("Nenhuma distribuidora pagante ainda.")
      : reportTable(
          headers,
          data.byPlan.map((p) => {
            const row = [e(p.name), int(p.paying), int(p.purchased), share(p.share)];
            if (withMoney) row.push(cents(p.monthlyInCents));
            return row;
          }),
        )
  }`;
}

/** Cidades no papel (a API manda todas, das que têm mais distribuidoras para as que têm menos). */
const MAX_CITIES = 30;

function placesSection(data: PlatformAnalytics): string {
  const cities = data.byCity.slice(0, MAX_CITIES);
  if (data.byState.length === 0)
    return `<h2>Onde estão as distribuidoras</h2>${reportNote("Nenhuma distribuidora cadastrada.")}`;
  return `<h2>Onde estão as distribuidoras</h2>${reportTable(
    ["Estado", "Distribuidoras", "Pagantes", "Lojas", "Parte"],
    data.byState.map((r) => [
      e(stateName(r.state)),
      int(r.organizations),
      int(r.paying),
      int(r.stores),
      share(r.share),
    ]),
  )}${
    cities.length > 0
      ? `<h3>${data.byCity.length > MAX_CITIES ? `As ${MAX_CITIES} cidades com mais distribuidoras` : "Cidades"}</h3>${reportTable(
          ["Cidade", "Distribuidoras", "Pagantes", "Parte"],
          cities.map((c) => [
            `${e(c.city ?? "")} ${e(c.state ?? "")}`.trim(),
            int(c.organizations),
            int(c.paying),
            share(c.share),
          ]),
        )}`
      : ""
  }${reportNote("Cada distribuidora conta uma vez, pelo endereço da loja mais antiga.")}`;
}

function discoverySection(data: PlatformAnalytics): string {
  const title = "<h2>Como conheceram o sistema</h2>";
  if (data.byDiscovery.length === 0) return title + reportNote("Nenhum cadastro no período.");
  const others = data.discoveryOthers
    .map((o) => (o.count > 1 ? `${o.text} (${formatInt(o.count)})` : o.text))
    .join("; ");
  return `${title}${reportTable(
    ["Resposta", "Cadastros", "Parte", "Pagaram", "Conversão"],
    data.byDiscovery.map((d) => [
      e(discoveryLabel(d.source)),
      int(d.signups),
      share(d.share),
      int(d.converted),
      e(formatRate(d.rate)),
    ]),
  )}${others ? reportNote(`O que escreveram em Outro: ${others}.`) : ""}`;
}

function sourcesSection(data: PlatformAnalytics): string {
  return `<h2>De onde vieram os cadastros</h2>${reportTable(
    ["Origem (código usado)", "Cadastros", "Parte", "Pagaram", "Conversão"],
    data.bySource.map((s) => [
      e(SOURCE_LABEL[s.source]),
      int(s.signups),
      share(s.share),
      int(s.converted),
      e(formatRate(s.rate)),
    ]),
  )}`;
}

function representativesSection(data: PlatformAnalytics): string {
  const title = "<h2>Representantes</h2>";
  if (data.representatives.length === 0)
    return title + reportNote("Nenhum representante cadastrado.");
  const withMoney = data.money !== null;
  const headers = ["Representante", "Vendas", "Cadastros", "Conversão"];
  if (withMoney) headers.push("Receita mensal", "Compras", "Comissão");
  return `${title}${reportTable(
    headers,
    data.representatives.map((r, i) => {
      const row = [
        `${i + 1}º ${e(r.name)} (${e(r.code)})${r.removed ? " · excluído" : ""}`,
        int(r.sales),
        int(r.signups),
        e(formatRate(r.rate)),
      ];
      if (withMoney)
        row.push(cents(r.monthlyInCents), cents(r.purchasesInCents), cents(r.commissionInCents));
      return row;
    }),
  )}${reportNote("Venda = o indicado pagou pela primeira vez (assinou ou comprou).")}`;
}

function usageSection(data: PlatformAnalytics): string {
  const { usage } = data;
  return `<h2>Quem está usando</h2>${reportCards(
    usage.buckets.map((b) => ({
      label: USAGE_LABEL[b.bucket],
      value: int(b.count),
      hint: formatShare(b.share),
    })),
  )}${
    usage.inactive.length > 0
      ? `<h3>Paradas há mais tempo</h3>${reportTable(
          ["Distribuidora", "Situação", "Cadastro", "Última venda"],
          usage.inactive.map((r) => [
            e(r.name),
            e(ANALYTICS_STATUS_LABEL[r.status]),
            e(formatDate(r.createdAt)),
            e(r.lastSaleAt ? formatDate(r.lastSaleAt) : "Nunca vendeu"),
          ]),
        )}`
      : ""
  }`;
}

export function platformReportHtml(input: PlatformReportInput): string {
  const { data } = input;
  const filtered = data.period.from !== null || data.period.to !== null;
  return reportPageHtml({
    title: `Relatório da plataforma · ${input.periodTitle}`,
    heading: "Relatório da plataforma",
    meta: [
      `Período: <b>${e(input.periodTitle)}</b>`,
      `Gerado em ${e(formatDateTime(input.generatedAt ?? new Date()))}`,
      ...(data.money ? [] : ["Sem valores em dinheiro"]),
    ],
    body: [
      numbersSection(data, filtered),
      filtered
        ? reportNote(
            "Situação, planos, lugares, origem, como conheceram e uso são das distribuidoras que se cadastraram no período. Pagamentos, compras, cancelamentos e vendas dos representantes contam pela data em que aconteceram.",
          )
        : "",
      seriesSection(data),
      statusSection(data),
      plansSection(data),
      placesSection(data),
      discoverySection(data),
      sourcesSection(data),
      representativesSection(data),
      usageSection(data),
    ].join("\n"),
    footer: `${SITE_NAME} · Relatório interno da plataforma. Das distribuidoras, só dados da conta e o uso: nunca valores de venda, lucro nem clientes.`,
  });
}
