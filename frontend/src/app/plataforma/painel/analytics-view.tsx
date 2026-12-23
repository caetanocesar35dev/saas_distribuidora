"use client";

import { PrinterIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { EmptyState, PageHeader, QueryBoundary, StatCard } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { SelectField } from "@/components/app/inputs";
import { MonthPicker } from "@/components/app/month-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ANALYTICS_STATUS_LABEL,
  citiesOf,
  conversionHint,
  formatRate,
  formatShare,
  SOURCE_LABEL,
  stateName,
  USAGE_LABEL,
} from "@/lib/analytics";
import {
  bucketLabel,
  describePeriod,
  PERIOD_OPTIONS,
  periodError,
  periodRange,
  periodTitle,
  type PeriodFilter,
  type PeriodPreset,
} from "@/lib/analytics-period";
import { usePlatformAnalytics } from "@/lib/api/hooks/platform-admin";
import type { PlatformAnalytics } from "@/lib/api/types";
import { discoveryLabel } from "@/lib/discovery";
import { capitalize, formatCents, formatDate, formatInt, todayString } from "@/lib/format";
import { platformReportHtml } from "@/lib/platform-report";
import { printHtml } from "@/lib/print";
import { cn } from "@/lib/utils";
import { MonthBars, SERIES_COLOR, ShareBar } from "./charts";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="font-medium">{title}</h2>
      {description && <p className="mb-3 text-sm text-muted-foreground">{description}</p>}
      {!description && <div className="mb-3" />}
      {children}
    </section>
  );
}

/**
 * Painel da plataforma (decidido pelo usuário, 2026-12-02). O suporte vê tudo, menos dinheiro e
 * comissões (a API nem manda). Da distribuidora, só dados da conta e o uso, nunca valores de venda.
 */
export function AnalyticsView() {
  const today = todayString();
  const [filter, setFilter] = useState<PeriodFilter>({
    preset: "all",
    month: today.slice(0, 7),
    from: "",
    to: "",
  });
  const error = periodError(filter);
  const analytics = usePlatformAnalytics(periodRange(filter, today), error === null);
  const change = (patch: Partial<PeriodFilter>) => setFilter((prev) => ({ ...prev, ...patch }));
  const ready = error === null && !!analytics.data && !analytics.isPlaceholderData;

  return (
    <div>
      <PageHeader
        title="Painel"
        description="Como está o sistema: quem usa, de onde vem e quem traz."
        help="plataforma-painel"
      />

      <div className="mb-2 flex flex-wrap items-start gap-3">
        <FormField label="Período" htmlFor="period">
          <SelectField<PeriodPreset>
            id="period"
            className="w-52"
            value={filter.preset}
            onChange={(preset) => change({ preset })}
            options={PERIOD_OPTIONS}
          />
        </FormField>
        {filter.preset === "month" && (
          <FormField label="Mês">
            <MonthPicker
              month={filter.month}
              max={today.slice(0, 7)}
              onChange={(month) => change({ month })}
            />
          </FormField>
        )}
        {filter.preset === "range" && (
          <>
            <FormField label="De" htmlFor="period-from">
              <Input
                id="period-from"
                type="date"
                className="w-40"
                max={filter.to || today}
                value={filter.from}
                onChange={(e) => change({ from: e.target.value })}
              />
            </FormField>
            <FormField label="Até" htmlFor="period-to">
              <Input
                id="period-to"
                type="date"
                className="w-40"
                min={filter.from || undefined}
                value={filter.to}
                onChange={(e) => change({ to: e.target.value })}
              />
            </FormField>
          </>
        )}
        <Button
          type="button"
          variant="outline"
          className="sm:mt-6 sm:ml-auto"
          disabled={!ready}
          onClick={() =>
            analytics.data &&
            printHtml(
              platformReportHtml({ periodTitle: periodTitle(filter, today), data: analytics.data }),
            )
          }
        >
          <PrinterIcon /> Imprimir relatório
        </Button>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        {error ??
          (filter.preset === "all"
            ? "Todas as distribuidoras, desde o começo."
            : `Distribuidoras que se cadastraram ${describePeriod(filter, today)}. Pagamentos, compras, cancelamentos e vendas dos representantes contam pela data em que aconteceram.`)}
      </p>

      {error === null && (
        <QueryBoundary query={analytics}>
          {(data) => <Dashboard data={data} filtered={filter.preset !== "all"} />}
        </QueryBoundary>
      )}
    </div>
  );
}

function Dashboard({ data, filtered }: { data: PlatformAnalytics; filtered: boolean }) {
  const series = data.series.map((s) => ({
    ...s,
    label: bucketLabel(s.bucket),
  }));
  const { totals, money } = data;
  const per = data.period.granularity === "DAY" ? "por dia" : "por mês";

  return (
    <div className="space-y-6">
      <div className={cn("grid gap-3 sm:grid-cols-2", money ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        <StatCard
          label={filtered ? "Cadastradas no período" : "Distribuidoras"}
          value={formatInt(totals.organizations)}
          hint={
            filtered
              ? `${formatInt(totals.stores)} lojas. No total, ${formatInt(totals.allOrganizations)} distribuidoras.`
              : `${formatInt(totals.stores)} lojas.`
          }
        />
        <StatCard
          label="Pagantes"
          value={formatInt(totals.paying)}
          hint="Mensalidade em dia ou atrasada, ou compraram o sistema."
        />
        <StatCard
          label="Em teste agora"
          value={formatInt(totals.inTrial)}
          hint="Dentro dos dias grátis."
        />
        <StatCard
          label="Conversão"
          value={formatRate(data.conversion.rate)}
          hint={conversionHint(data.conversion)}
        />
        <StatCard
          label="Pagaram pela 1ª vez"
          value={formatInt(totals.converted)}
          hint={filtered ? "No período, mesmo de cadastro antigo." : "Desde o começo."}
        />
        <StatCard
          label="Cancelamentos"
          value={formatInt(totals.canceled)}
          hint={filtered ? "No período." : "Desde o começo."}
        />
        {money && (
          <>
            <StatCard
              label="Receita mensal estimada"
              value={formatCents(money.monthlyInCents)}
              hint="Assinaturas ativas e atrasadas × preço do plano, sem os descontos."
            />
            <StatCard
              label={filtered ? "Compras no período" : "Compras do sistema"}
              value={formatCents(money.purchasesInCents)}
              hint={`${formatInt(money.purchases)} ${money.purchases === 1 ? "compra confirmada" : "compras confirmadas"}.`}
            />
          </>
        )}
      </div>

      <Section
        title="Cadastros e primeiros pagamentos"
        description={`${capitalize(per)}. Quem paga pode ter se cadastrado antes.`}
      >
        <MonthBars
          label={`Cadastros e primeiros pagamentos ${per}`}
          data={series}
          format={formatInt}
          series={[
            { key: "signups", name: "Cadastros", color: SERIES_COLOR.signups },
            {
              key: "converted",
              name: "Pagaram pela 1ª vez",
              color: SERIES_COLOR.converted,
            },
          ]}
        />
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="Cancelamentos"
          description={`${capitalize(per)}. Conta cada cancelamento, mesmo de quem voltou depois.`}
        >
          <MonthBars
            label={`Cancelamentos ${per}`}
            data={series}
            format={formatInt}
            series={[
              {
                key: "canceled",
                name: "Cancelamentos",
                color: SERIES_COLOR.canceled,
              },
            ]}
          />
        </Section>
        {money && (
          <Section
            title="Compras do sistema"
            description={`${capitalize(per)}, pela data em que o pagamento foi confirmado.`}
          >
            <MonthBars
              label={`Compras do sistema ${per}, em reais`}
              data={series.map((s) => ({
                ...s,
                purchases: (s.purchasesInCents ?? 0) / 100,
              }))}
              format={(v) => `R$ ${formatInt(Math.round(v))}`}
              series={[
                {
                  key: "purchases",
                  name: "Compras",
                  color: SERIES_COLOR.purchases,
                },
              ]}
            />
          </Section>
        )}
        <StatusSection data={data} />
        <PlansSection data={data} />
      </div>

      <PlacesSection data={data} />
      <DiscoverySection data={data} />
      <SourcesSection data={data} />
      <RepresentativesSection data={data} />
      <UsageSection data={data} />
    </div>
  );
}

/** Como conheceram o sistema: a resposta que a pessoa deu no cadastro. */
function DiscoverySection({ data }: { data: PlatformAnalytics }) {
  return (
    <Section
      title="Como conheceram o sistema"
      description="A resposta do cadastro. Não informado são as contas de antes da pergunta."
    >
      {data.byDiscovery.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum cadastro no período.</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Resposta</TableHead>
                <TableHead className="text-right">Cadastros</TableHead>
                <TableHead className="text-right">Pagaram</TableHead>
                <TableHead className="text-right">Conversão</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.byDiscovery.map((d) => {
                const label = discoveryLabel(d.source);
                return (
                  <TableRow key={d.source ?? "none"}>
                    <TableCell>
                      <div className="flex items-center justify-between gap-3">
                        <span className={d.source ? "font-medium" : "text-muted-foreground"}>
                          {label}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatShare(d.share)}
                        </span>
                      </div>
                      <ShareBar
                        className="mt-1.5"
                        share={d.share}
                        label={`${label}: ${formatShare(d.share)} dos cadastros`}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(d.signups)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(d.converted)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums" title={conversionHint(d)}>
                      {formatRate(d.rate)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {data.discoveryOthers.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-medium">O que escreveram em Outro</h3>
          <ul className="flex flex-wrap gap-2">
            {data.discoveryOthers.map((o) => (
              <li key={o.text} className="rounded-full bg-muted px-3 py-1 text-sm">
                {o.text}
                {o.count > 1 && (
                  <span className="ml-1.5 text-muted-foreground tabular-nums">
                    {formatInt(o.count)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

function StatusSection({ data }: { data: PlatformAnalytics }) {
  return (
    <Section title="Situação das distribuidoras" description="Como estão agora, com a parte de cada situação.">
      <ul className="space-y-3">
        {data.byStatus.map((s) => (
          <li key={s.status}>
            <div className="mb-1 flex justify-between gap-2 text-sm">
              <span>{ANALYTICS_STATUS_LABEL[s.status]}</span>
              <span className="tabular-nums">
                {formatInt(s.count)}{" "}
                <span className="text-muted-foreground">({formatShare(s.share)})</span>
              </span>
            </div>
            <ShareBar
              share={s.share}
              label={`${ANALYTICS_STATUS_LABEL[s.status]}: ${formatShare(s.share)}`}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function PlansSection({ data }: { data: PlatformAnalytics }) {
  return (
    <Section title="Pagantes por plano" description="Agora, com a parte de cada plano.">
      {data.byPlan.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma distribuidora pagante ainda.</p>
      ) : (
        <ul className="space-y-3">
          {data.byPlan.map((p) => (
            <li key={p.planId}>
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span>
                  {p.name}
                  {p.purchased > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {formatInt(p.purchased)} {p.purchased === 1 ? "comprou" : "compraram"}
                    </span>
                  )}
                </span>
                <span className="text-right tabular-nums">
                  {formatInt(p.paying)}{" "}
                  <span className="text-muted-foreground">({formatShare(p.share)})</span>
                  {p.monthlyInCents !== undefined && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {formatCents(p.monthlyInCents)}/mês
                    </span>
                  )}
                </span>
              </div>
              <ShareBar share={p.share} label={`${p.name}: ${formatShare(p.share)} dos pagantes`} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function PlacesSection({ data }: { data: PlatformAnalytics }) {
  const [state, setState] = useState<string | null>(null);
  const cities = citiesOf(data.byCity, state);
  return (
    <Section
      title="Onde estão as distribuidoras"
      description="Cada uma conta uma vez, pelo endereço da loja mais antiga. Clique num estado para ver as cidades dele."
    >
      {data.byState.length === 0 ? (
        <EmptyState title="Nenhuma distribuidora cadastrada" className="p-6" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-44">Estado</TableHead>
                  <TableHead className="text-right">Distribuidoras</TableHead>
                  <TableHead className="text-right">Pagantes</TableHead>
                  <TableHead className="text-right">Lojas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byState.map((row) => (
                  <TableRow
                    key={row.state ?? "none"}
                    data-state={row.state !== null && row.state === state ? "selected" : undefined}
                  >
                    <TableCell>
                      <div className="flex items-center justify-between gap-3">
                        {row.state ? (
                          <button
                            type="button"
                            aria-pressed={row.state === state}
                            className="text-left font-medium text-primary hover:underline"
                            onClick={() => setState(row.state === state ? null : row.state)}
                          >
                            {stateName(row.state)}
                          </button>
                        ) : (
                          <span className="text-muted-foreground">{stateName(null)}</span>
                        )}
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatShare(row.share)}
                        </span>
                      </div>
                      <ShareBar
                        className="mt-1.5"
                        share={row.share}
                        label={`${stateName(row.state)}: ${formatShare(row.share)} das distribuidoras`}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(row.organizations)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(row.paying)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInt(row.stores)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="overflow-x-auto">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                {state ? `Cidades de ${stateName(state)}` : "Cidades com mais distribuidoras"}
              </h3>
              {state && (
                <Button variant="ghost" size="sm" onClick={() => setState(null)}>
                  Ver todas
                </Button>
              )}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cidade</TableHead>
                  <TableHead className="text-right">Distribuidoras</TableHead>
                  <TableHead className="text-right">Pagantes</TableHead>
                  <TableHead className="text-right">Parte do total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cities.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground">
                      Nenhuma cidade informada.
                    </TableCell>
                  </TableRow>
                ) : (
                  cities.map((c) => (
                    <TableRow key={`${c.state}-${c.city}`}>
                      <TableCell>
                        {c.city} <span className="text-muted-foreground">{c.state}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInt(c.organizations)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatInt(c.paying)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatShare(c.share)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </Section>
  );
}

function SourcesSection({ data }: { data: PlatformAnalytics }) {
  return (
    <Section
      title="De onde vieram os cadastros"
      description="Pelo código usado no cadastro: representante, cliente ou nenhum."
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-44">Origem</TableHead>
              <TableHead className="text-right">Cadastros</TableHead>
              <TableHead className="text-right">Pagaram</TableHead>
              <TableHead className="text-right">Conversão</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.bySource.map((s) => (
              <TableRow key={s.source}>
                <TableCell>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{SOURCE_LABEL[s.source]}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatShare(s.share)}
                    </span>
                  </div>
                  <ShareBar
                    className="mt-1.5"
                    share={s.share}
                    label={`${SOURCE_LABEL[s.source]}: ${formatShare(s.share)} dos cadastros`}
                  />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatInt(s.signups)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatInt(s.converted)}</TableCell>
                <TableCell className="text-right tabular-nums" title={conversionHint(s)}>
                  {formatRate(s.rate)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Section>
  );
}

function RepresentativesSection({ data }: { data: PlatformAnalytics }) {
  const showMoney = data.money !== null;
  return (
    <Section
      title="Representantes"
      description="Quem vendeu mais no período. Venda = o indicado pagou pela primeira vez (assinou ou comprou)."
    >
      {data.representatives.length === 0 ? (
        <EmptyState title="Nenhum representante cadastrado" className="p-6" />
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Representante</TableHead>
                <TableHead className="text-right">Vendas</TableHead>
                <TableHead className="text-right">Cadastros</TableHead>
                <TableHead className="text-right">Conversão</TableHead>
                {showMoney && (
                  <>
                    <TableHead
                      className="text-right"
                      title="Mensalidades dos indicados dele que estão ativos agora"
                    >
                      Receita mensal
                    </TableHead>
                    <TableHead className="text-right">Compras</TableHead>
                    <TableHead className="text-right">Comissão</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.representatives.map((r, i) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <span className="mr-2 text-muted-foreground tabular-nums">{i + 1}º</span>
                    <span className="font-medium">{r.name}</span>{" "}
                    <span className="text-xs text-muted-foreground">{r.code}</span>
                    {r.removed && (
                      <Badge variant="outline" className="ml-2">
                        Excluído
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell
                    className="text-right tabular-nums"
                    title={`${r.bySubscription} por assinatura, ${r.byPurchase} por compra`}
                  >
                    {formatInt(r.sales)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatInt(r.signups)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatRate(r.rate)}</TableCell>
                  {showMoney && (
                    <>
                      <TableCell className="text-right tabular-nums">
                        {formatCents(r.monthlyInCents ?? 0)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCents(r.purchasesInCents ?? 0)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCents(r.commissionInCents ?? 0)}
                      </TableCell>
                    </>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  );
}

function UsageSection({ data }: { data: PlatformAnalytics }) {
  const { usage } = data;
  return (
    <Section
      title="Quem está usando"
      description="Pela última venda registrada, de quem está em teste, pagando ou isenta. Não mostra valores: são dados da distribuidora."
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {usage.buckets.map((b) => (
          <StatCard
            key={b.bucket}
            label={USAGE_LABEL[b.bucket]}
            value={formatInt(b.count)}
            hint={formatShare(b.share)}
          />
        ))}
      </div>
      {usage.inactive.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <h3 className="mb-1 text-sm font-medium">Paradas há mais tempo</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Distribuidora</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Cadastro</TableHead>
                <TableHead>Última venda</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usage.inactive.map((r) => (
                <TableRow key={r.organizationId}>
                  <TableCell>
                    <Link
                      href={`/plataforma/organizacoes/${r.organizationId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                  </TableCell>
                  <TableCell>{ANALYTICS_STATUS_LABEL[r.status]}</TableCell>
                  <TableCell>{formatDate(r.createdAt)}</TableCell>
                  <TableCell>{r.lastSaleAt ? formatDate(r.lastSaleAt) : "Nunca vendeu"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  );
}
