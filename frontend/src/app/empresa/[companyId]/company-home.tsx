"use client";

import Link from "next/link";
import { useState } from "react";
import { DashboardView } from "@/components/app/dashboard-view";
import { Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { EmployeeCostsDialog, type CostsPerson } from "@/components/app/employee-costs-dialog";
import { RequireCompanyAdminPage, RequireCompanyOwner } from "@/components/app/guards";
import { MonthPicker } from "@/components/app/month-picker";
import { MonthResult } from "@/components/app/month-result";
import { Button } from "@/components/ui/button";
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
import type { CompanyResult } from "@/lib/api/types";
import { currentMonth } from "@/lib/months";
import { useCompany } from "@/lib/session/context";
import { cn } from "@/lib/utils";

function CompanyDashboard() {
  const company = useCompany();
  const dashboard = useCompanyDashboard(company.companyId);
  return (
    <QueryBoundary query={dashboard}>
      {(data) => <DashboardView data={data} storeHref={(id) => `/loja/${id}`} />}
    </QueryBoundary>
  );
}

const netClass = (value: number) => cn("font-medium", value < 0 && "text-destructive");

/** Lucro depois das despesas por loja, com a linha dos custos da empresa, que fecha a conta. */
function ResultTable({ data }: { data: CompanyResult }) {
  const company = data.companyCosts.total;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Loja</TableHead>
            <TableHead className="text-right">Lucro das vendas</TableHead>
            <TableHead className="text-right">Contas</TableHead>
            <TableHead className="text-right">Funcionários</TableHead>
            <TableHead className="text-right">Diárias</TableHead>
            <TableHead className="text-right">Lucro depois das despesas</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.byStore.map((s) => (
            <TableRow key={s.storeId}>
              <TableCell className="font-medium">
                <Link
                  href={`/loja/${s.storeId}/despesas`}
                  className="text-primary hover:underline"
                >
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
            <TableCell>Total da empresa</TableCell>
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
  const { companyId } = useCompany();
  const [person, setPerson] = useState<CostsPerson | null>(null);
  if (data.companyCosts.employeeCosts.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-medium">Custos da empresa</h3>
      <p className="mb-2 text-sm text-muted-foreground">
        Salário e encargos de quem trabalha em mais de uma loja.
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
        initialMonth={data.month}
        onClose={() => setPerson(null)}
      />
    </div>
  );
}

/** Resultado do mês da empresa: só o dono (o gerente geral não vê). */
function CompanyMonthResult() {
  const { companyId } = useCompany();
  const [month, setMonth] = useState(() => currentMonth());
  const result = useCompanyResult(companyId, month);
  return (
    <section className="mb-6 space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">Lucro depois das despesas</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      <QueryBoundary query={result}>
        {(data) => (
          <div className="space-y-4">
            <MonthResult result={data} month={data.month} currentMonth={data.currentMonth} />
            <ResultTable data={data} />
            <CompanyCosts data={data} />
          </div>
        )}
      </QueryBoundary>
    </section>
  );
}

export function CompanyHome() {
  const company = useCompany();
  return (
    <div>
      <PageHeader
        title="Painel da empresa"
        description={`${company.companyName} · todas as lojas juntas`}
        help="gestao-painel"
      />
      <RequireCompanyAdminPage>
        <RequireCompanyOwner>
          <CompanyMonthResult />
        </RequireCompanyOwner>
        <CompanyDashboard />
      </RequireCompanyAdminPage>
    </div>
  );
}
