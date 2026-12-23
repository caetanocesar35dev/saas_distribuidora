"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { PrinterIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DashboardView } from "@/components/app/dashboard-view";
import { Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { EmployeeCostsDialog, type CostsPerson } from "@/components/app/employee-costs-dialog";
import { FormField } from "@/components/app/form";
import { RequireCompanyAdminPage } from "@/components/app/guards";
import { MonthResult } from "@/components/app/month-result";
import { StoreFilter } from "@/components/app/store-filter";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCompanyDashboard } from "@/lib/api/hooks/dashboard";
import { useCompanyResult } from "@/lib/api/hooks/expenses";
import type { CompanyResult, Dashboard } from "@/lib/api/types";
import { companyReportHtml } from "@/lib/company-report";
import { todayString } from "@/lib/format";
import { printHtml } from "@/lib/print";
import {
  activeShortcut,
  coversWholeMonths,
  defaultRange,
  describeMonths,
  describeRange,
  monthRangeError,
  monthsOfRange,
  rangeError,
  rangeTitle,
  REPORT_SHORTCUTS,
  storesLabel,
  storesList,
  type DayRange,
} from "@/lib/report-period";
import { useAccess, useCompany } from "@/lib/session/context";
import { cn } from "@/lib/utils";

/** Lojas escolhidas no filtro: null = todas. */
type StoreSelection = string[] | null;

/**
 * O filtro da tela (pedido do usuário, 2026-12-22): lojas, datas De/Até sempre à vista, atalhos de um
 * clique e o botão de imprimir. Vale para tudo o que está embaixo.
 */
function ReportFilters({
  range,
  onRange,
  storeIds,
  onStores,
  error,
  summary,
  printButton,
}: {
  range: DayRange;
  onRange: (range: DayRange) => void;
  storeIds: StoreSelection;
  onStores: (value: StoreSelection) => void;
  error: string | null;
  summary: string;
  printButton: React.ReactNode;
}) {
  const { stores } = useCompany();
  const today = todayString();
  const active = activeShortcut(range, today);
  return (
    <section
      className="mb-6 space-y-3 rounded-xl border bg-card p-4"
      aria-label="Filtros do relatório"
    >
      <div className="flex flex-wrap items-end gap-3">
        {stores.length > 1 && (
          <FormField label="Lojas" htmlFor="report-stores">
            <StoreFilter id="report-stores" stores={stores} value={storeIds} onChange={onStores} />
          </FormField>
        )}
        <FormField label="De" htmlFor="report-from">
          <Input
            id="report-from"
            type="date"
            className="w-40"
            max={range.to || today}
            value={range.from}
            onChange={(e) => onRange({ ...range, from: e.target.value })}
          />
        </FormField>
        <FormField label="Até" htmlFor="report-to">
          <Input
            id="report-to"
            type="date"
            className="w-40"
            min={range.from || undefined}
            max={today}
            value={range.to}
            onChange={(e) => onRange({ ...range, to: e.target.value })}
          />
        </FormField>
        <div className="ml-auto">{printButton}</div>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Atalhos de período">
        {REPORT_SHORTCUTS.map((s) => (
          <Button
            key={s.id}
            type="button"
            size="sm"
            variant={active === s.id ? "default" : "outline"}
            aria-pressed={active === s.id}
            onClick={() => onRange(s.range(today))}
          >
            {s.label}
          </Button>
        ))}
      </div>
      <p
        className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}
        role="status"
      >
        {error ?? summary}
      </p>
    </section>
  );
}

/**
 * Imprime o que está na tela, com o mesmo filtro. Espera os dados carregarem. A caixa ao lado decide
 * se o papel sai com os valores de lucro (pedido do usuário, 2026-12-22): desmarcada, nenhum lucro sai.
 */
function PrintReportButton({
  dashboard,
  result,
  periodTitle,
  periodDates,
  stores,
  partialMonths,
}: {
  dashboard: UseQueryResult<Dashboard>;
  /** null = quem não é dono (o relatório sai sem o lucro bruto e líquido). */
  result: UseQueryResult<CompanyResult> | null;
  periodTitle: string;
  periodDates: string;
  stores: string;
  partialMonths: boolean;
}) {
  const { companyName } = useCompany();
  const [showProfit, setShowProfit] = useState(true);
  const resultReady = result === null || !result.isEnabled || result.data || result.isError;
  const ready = !!dashboard.data && !dashboard.isPlaceholderData && resultReady;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={showProfit} onCheckedChange={setShowProfit} />
        {result
          ? "Imprimir com o lucro bruto e o lucro líquido"
          : "Imprimir com os valores de lucro"}
      </label>
      <Button
        type="button"
        variant="outline"
        disabled={!ready}
        onClick={() =>
          dashboard.data &&
          printHtml(
            companyReportHtml({
              companyName,
              stores,
              periodTitle,
              periodDates,
              dashboard: dashboard.data,
              result: result?.isEnabled ? result.data : null,
              partialMonths,
              showProfit,
            }),
          )
        }
      >
        <PrinterIcon /> Imprimir relatório
      </Button>
    </div>
  );
}

/** Vendas da empresa no período escolhido (dono e gerente geral). */
function CompanyDashboard({
  dashboard,
  periodTitle,
}: {
  dashboard: UseQueryResult<Dashboard>;
  periodTitle: string;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Vendas</h2>
      <QueryBoundary query={dashboard}>
        {(data) => (
          <DashboardView data={data} storeHref={(id) => `/loja/${id}`} periodTitle={periodTitle} />
        )}
      </QueryBoundary>
    </section>
  );
}

const netClass = (value: number) => cn("font-medium", value < 0 && "text-destructive");

/** Lucro bruto e líquido por loja, com a linha dos custos da empresa, que fecha a conta. */
function ResultTable({ data }: { data: CompanyResult }) {
  const company = data.companyCosts.total;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Loja</TableHead>
            <TableHead className="text-right">Lucro bruto</TableHead>
            <TableHead className="text-right">Contas</TableHead>
            <TableHead className="text-right">Funcionários</TableHead>
            <TableHead className="text-right">Diárias</TableHead>
            <TableHead className="text-right">Lucro líquido</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.byStore.map((s) => (
            <TableRow key={s.storeId}>
              <TableCell className="font-medium">
                <Link href={`/loja/${s.storeId}/despesas`} className="text-primary hover:underline">
                  {s.storeName}
                </Link>
              </TableCell>
              <TableCell className="text-right">
                <Money value={s.sales.profit} />
              </TableCell>
              <TableCell className="text-right">
                <Money value={s.expenses.bills} />
              </TableCell>
              <TableCell className="text-right">
                <Money value={s.expenses.employees} />
              </TableCell>
              <TableCell className="text-right">
                <Money value={s.expenses.daily} />
              </TableCell>
              <TableCell className="text-right">
                <Money value={s.netProfit} className={netClass(s.netProfit)} />
              </TableCell>
            </TableRow>
          ))}
          {company > 0 && (
            <TableRow>
              <TableCell className="text-muted-foreground">Custos da empresa</TableCell>
              <TableCell />
              <TableCell />
              <TableCell className="text-right">
                <Money value={company} />
              </TableCell>
              <TableCell />
              <TableCell className="text-right">
                <Money value={-company} className={netClass(-company)} />
              </TableCell>
            </TableRow>
          )}
          <TableRow className="font-semibold">
            <TableCell>
              {data.storesFiltered ? "Total das lojas escolhidas" : "Total da empresa"}
            </TableCell>
            <TableCell className="text-right">
              <Money value={data.sales.profit} />
            </TableCell>
            <TableCell className="text-right">
              <Money value={data.expenses.bills} />
            </TableCell>
            <TableCell className="text-right">
              <Money value={data.expenses.employees} />
            </TableCell>
            <TableCell className="text-right">
              <Money value={data.expenses.daily} />
            </TableCell>
            <TableCell className="text-right">
              <Money value={data.netProfit} className={netClass(data.netProfit)} />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

/** Funcionários de mais de uma loja: não pesam em nenhuma, só na empresa. */
function CompanyCosts({ data }: { data: CompanyResult }) {
  const { companyId, stores } = useCompany();
  const [person, setPerson] = useState<CostsPerson | null>(null);
  if (data.companyCosts.employeeCosts.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-medium">Custos da empresa</h3>
      <p className="mb-2 text-sm text-muted-foreground">
        Salário e encargos de quem trabalha em mais de uma loja
        {data.from === data.to ? "." : ", somados nos meses escolhidos."}
      </p>
      <ul className="divide-y rounded-lg border">
        {data.companyCosts.employeeCosts.map((e) => (
          <li key={e.employeeId} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
            <span className="min-w-40 flex-1 font-medium">
              {e.name}
              {e.jobTitle && (
                <span className="ml-1.5 font-normal text-muted-foreground">{e.jobTitle}</span>
              )}
            </span>
            <Money value={e.total} className="font-medium" />
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setPerson({
                  employeeId: e.employeeId,
                  membershipId: e.removed ? null : e.membershipId,
                  name: e.name,
                })
              }
            >
              Ver custos
            </Button>
          </li>
        ))}
      </ul>
      <EmployeeCostsDialog
        companyId={companyId}
        person={person}
        initialMonth={data.to}
        stores={stores}
        onClose={() => setPerson(null)}
      />
    </div>
  );
}

/**
 * Lucro bruto (das vendas) e líquido (depois das despesas) da empresa nos meses do período (as
 * despesas são lançadas por mês). Só o dono: o gerente geral não vê.
 */
function CompanyMonthResult({
  result,
  error,
  partialMonths,
}: {
  result: UseQueryResult<CompanyResult>;
  error: string | null;
  partialMonths: boolean;
}) {
  return (
    <section className="mb-6 space-y-4 rounded-xl border bg-card p-4">
      <div>
        <h2 className="font-medium">Lucro bruto e lucro líquido</h2>
        <p className="text-sm text-muted-foreground">
          Bruto: só o lucro das vendas. Líquido: o bruto menos contas, funcionários e diárias.
        </p>
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : (
        <QueryBoundary query={result}>
          {(data) => (
            <div className="space-y-4">
              {(partialMonths || data.from !== data.to) && (
                <p className="text-sm text-muted-foreground">
                  {partialMonths
                    ? `As despesas são lançadas por mês, por isso este quadro usa os meses inteiros: ${describeMonths(data.from, data.to)}.`
                    : `Somando ${describeMonths(data.from, data.to)}.`}
                </p>
              )}
              <MonthResult
                result={data}
                from={data.from}
                month={data.to}
                currentMonth={data.currentMonth}
              />
              <ResultTable data={data} />
              {data.storesFiltered && (
                <p className="text-sm text-muted-foreground">
                  Com só algumas lojas, os custos da empresa (de quem trabalha em mais de uma loja)
                  ficam de fora: eles não pesam em nenhuma loja.
                </p>
              )}
              <CompanyCosts data={data} />
            </div>
          )}
        </QueryBoundary>
      )}
    </section>
  );
}

export function CompanyHome() {
  const company = useCompany();
  const { isCompanyOwner } = useAccess();
  const today = todayString();
  const [range, setRange] = useState<DayRange>(() => defaultRange(today));
  const [storeIds, setStoreIds] = useState<StoreSelection>(null);
  // A loja que deixou de existir sai da escolha sozinha (sobrando nenhuma, volta a "todas").
  const valid = storeIds?.filter((id) => company.stores.some((s) => s.storeId === id)) ?? null;
  const selected = valid && valid.length > 0 ? valid : null;

  const error = rangeError(range, today);
  const months = monthsOfRange(range);
  const monthsError = error ? null : monthRangeError(months.from, months.to);
  const partialMonths = !error && !coversWholeMonths(range, today);
  const filterStores = selected ?? undefined;

  const dashboard = useCompanyDashboard(
    company.companyId,
    { ...range, storeIds: filterStores },
    error === null,
  );
  const result = useCompanyResult(
    company.companyId,
    { ...months, storeIds: filterStores },
    isCompanyOwner && error === null && monthsError === null,
  );

  const title = rangeTitle(range, today);
  const dates = error ? "" : describeRange(range);
  const storesText = storesLabel(selected, company.stores);
  const summary = `${title}${dates && dates !== title ? ` (${dates})` : ""} · ${storesText}`;

  return (
    <div>
      <PageHeader
        title="Painel da empresa"
        description={`${company.companyName} · ${
          selected === null ? "todas as lojas juntas" : storesText
        }`}
        help="gestao-painel"
      />
      <RequireCompanyAdminPage>
        <ReportFilters
          range={range}
          onRange={setRange}
          storeIds={selected}
          onStores={setStoreIds}
          error={error}
          summary={summary}
          printButton={
            <PrintReportButton
              dashboard={dashboard}
              result={isCompanyOwner ? result : null}
              periodTitle={title}
              periodDates={dates}
              stores={storesList(selected, company.stores)}
              partialMonths={partialMonths}
            />
          }
        />
        {!error && (
          <>
            {isCompanyOwner && (
              <CompanyMonthResult
                result={result}
                error={monthsError}
                partialMonths={partialMonths}
              />
            )}
            <CompanyDashboard dashboard={dashboard} periodTitle={title} />
          </>
        )}
      </RequireCompanyAdminPage>
    </div>
  );
}
