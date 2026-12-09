"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { AdvancesSection } from "@/components/app/advances";
import { EmptyState, Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { EmployeeCostsDialog, type CostsPerson } from "@/components/app/employee-costs-dialog";
import { ExpenseDialog } from "@/components/app/expense-dialog";
import { DeletedExpenses, ExpenseLines } from "@/components/app/expense-lines";
import { ActionButton } from "@/components/app/guards";
import { MonthPicker } from "@/components/app/month-picker";
import { MonthResult } from "@/components/app/month-result";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCreateBill, useDeletedBills, useStoreResult } from "@/lib/api/hooks/expenses";
import type { EmployeeCosts, StoreResult } from "@/lib/api/types";
import { currentMonth, formatMonth } from "@/lib/months";
import { useStore } from "@/lib/session/context";
import { DailySection } from "./daily-section";

export function ExpensesView() {
  const { isCompanyOwner, storeId, storeName } = useStore();
  const [month, setMonth] = useState(() => currentMonth());

  return (
    <div className="space-y-6">
      <PageHeader
        title={isCompanyOwner ? "Despesas" : "Diárias e vales"}
        description={
          isCompanyOwner
            ? "O que a loja gasta por mês e quanto sobra do lucro das vendas."
            : "O que foi pago por dia a quem trabalhou na loja e os vales dos funcionários."
        }
        help={isCompanyOwner ? "gestao-despesas" : "gestao-diarias"}
        actions={<MonthPicker month={month} onChange={setMonth} />}
      />
      {isCompanyOwner && <OwnerSections month={month} />}
      <DailySection month={month} />
      <AdvancesSection storeId={storeId} storeName={storeName} month={month} />
    </div>
  );
}

/** Resultado, contas e funcionários: só o dono. */
function OwnerSections({ month }: { month: string }) {
  const { companyId, storeId } = useStore();
  const result = useStoreResult(companyId, storeId, month);
  return (
    <QueryBoundary query={result}>
      {(data) => (
        <div className="space-y-6">
          <MonthResult result={data} month={data.month} currentMonth={data.currentMonth} />
          <BillsSection data={data} />
          <EmployeesSection data={data} />
        </div>
      )}
    </QueryBoundary>
  );
}

function BillsSection({ data }: { data: StoreResult }) {
  const { companyId, storeId } = useStore();
  const create = useCreateBill(companyId, storeId);
  const [adding, setAdding] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const deleted = useDeletedBills(companyId, storeId, showDeleted);

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-medium">Contas da loja</h2>
          <p className="text-sm text-muted-foreground">
            Aluguel, luz, água, internet e o que mais a loja paga no mês.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Money value={data.expenses.bills} className="font-semibold" />
          <ActionButton onClick={() => setAdding(true)}>
            <PlusIcon /> Lançar despesa
          </ActionButton>
        </div>
      </div>

      {data.billLines.length === 0 ? (
        <EmptyState
          title={`Nenhuma conta em ${formatMonth(data.month)}`}
          description="Comece pelo aluguel: o valor repete nos próximos meses até você mudar."
          className="p-6"
        />
      ) : (
        <ExpenseLines companyId={companyId} month={data.month} lines={data.billLines} />
      )}

      <DeletedExpenses
        companyId={companyId}
        show={showDeleted}
        onShowChange={setShowDeleted}
        query={deleted}
      />

      <ExpenseDialog
        target={adding ? { kind: "BILL" } : null}
        month={data.month}
        pending={create.isPending}
        onClose={() => setAdding(false)}
        onSubmit={(body) =>
          create.mutate(body, {
            onSuccess: () => {
              toast.success("Despesa lançada.");
              setAdding(false);
            },
          })
        }
      />
    </section>
  );
}

function EmployeeRow({ costs, onOpen }: { costs: EmployeeCosts; onOpen: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      <div className="min-w-40 flex-1">
        <p className="text-sm font-medium">
          {costs.name}
          {costs.jobTitle && (
            <span className="ml-1.5 font-normal text-muted-foreground">{costs.jobTitle}</span>
          )}
          {costs.removed && (
            <Badge variant="secondary" className="ml-2">
              Saiu da equipe
            </Badge>
          )}
        </p>
        <p className="text-xs text-muted-foreground">{costs.lines.map((l) => l.name).join(", ")}</p>
      </div>
      <Money value={costs.total} className="text-sm font-medium" />
      <Button variant="outline" size="sm" onClick={onOpen}>
        Ver custos
      </Button>
    </li>
  );
}

function EmployeesSection({ data }: { data: StoreResult }) {
  const { companyId, stores, storeId } = useStore();
  const [person, setPerson] = useState<CostsPerson | null>(null);
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-medium">Funcionários</h2>
          <p className="text-sm text-muted-foreground">
            Salário e encargos de quem trabalha só nesta loja. Para anotar, abra a{" "}
            <Link href={`/empresa/${companyId}/equipe`} className="text-primary hover:underline">
              Equipe
            </Link>
            .{stores.length > 1 && " Quem trabalha em mais de uma loja é custo da empresa."}
          </p>
        </div>
        <Money value={data.expenses.employees} className="font-semibold" />
      </div>
      {data.employeeCosts.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhum salário anotado em {formatMonth(data.month)}.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {data.employeeCosts.map((costs) => (
            <EmployeeRow
              key={costs.employeeId}
              costs={costs}
              onOpen={() =>
                setPerson({
                  employeeId: costs.employeeId,
                  membershipId: costs.removed ? null : costs.membershipId,
                  name: costs.name,
                })
              }
            />
          ))}
        </ul>
      )}
      <EmployeeCostsDialog
        companyId={companyId}
        person={person}
        initialMonth={data.month}
        stores={stores}
        defaultStoreId={storeId}
        onClose={() => setPerson(null)}
      />
    </section>
  );
}
