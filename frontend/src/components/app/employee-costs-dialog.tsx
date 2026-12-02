"use client";

import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Money, QueryBoundary } from "@/components/app/common";
import { ExpenseDialog, type ExpenseTarget } from "@/components/app/expense-dialog";
import { DeletedExpenses, ExpenseLines } from "@/components/app/expense-lines";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { MoneyInput, SelectField } from "@/components/app/inputs";
import { MonthPicker } from "@/components/app/month-picker";
import { SuggestInput } from "@/components/app/suggest-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useAddEmployeeCost,
  useDeletedCosts,
  useEmployeeCosts,
  useSaveMemberEmployee,
} from "@/lib/api/hooks/expenses";
import type { EmployeeCostsView, EmployeePayType } from "@/lib/api/types";
import { JOB_TITLE_SUGGESTIONS } from "@/lib/expenses";
import { currentMonth, formatMonth } from "@/lib/months";

export const PAY_TYPE_OPTIONS: { value: EmployeePayType; label: string }[] = [
  { value: "MONTHLY", label: "Por mês (salário)" },
  { value: "DAILY", label: "Por diária" },
];

/** De quem são os custos: pelo cadastro de funcionário ou, sem ele, pelo vínculo com a empresa. */
export interface CostsPerson {
  employeeId: string | null;
  membershipId: string | null;
  name: string;
}

/**
 * Função, forma de pagamento, salário e encargos de um funcionário (só o dono). Usada em Equipe e em
 * Despesas da loja.
 */
export function EmployeeCostsDialog({
  companyId,
  person,
  initialMonth,
  onClose,
}: {
  companyId: string;
  person: CostsPerson | null;
  initialMonth?: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={person !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {person && (
          <>
            <DialogHeader>
              <DialogTitle>Salário e custos de {person.name}</DialogTitle>
              <DialogDescription>
                Só os donos da empresa veem esta parte. Não é folha de pagamento: anote quanto a
                pessoa custa por mês.
              </DialogDescription>
            </DialogHeader>
            <CostsBody
              key={person.membershipId ?? person.employeeId}
              companyId={companyId}
              person={person}
              initialMonth={initialMonth ?? currentMonth()}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CostsBody({
  companyId,
  person,
  initialMonth,
}: {
  companyId: string;
  person: CostsPerson;
  initialMonth: string;
}) {
  const [month, setMonth] = useState(initialMonth);
  // Quem tem acesso e nada anotado ganha o cadastro ao salvar a função ou o primeiro custo.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const employeeId = person.employeeId ?? createdId;
  const costs = useEmployeeCosts(companyId, employeeId, month);
  const add = useAddEmployeeCost(companyId);
  const [target, setTarget] = useState<ExpenseTarget | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const deleted = useDeletedCosts(companyId, employeeId, showDeleted);

  const body = (view: EmployeeCostsView | null) => {
    const lines = view?.lines ?? [];
    const hasSalary = lines.some((l) => l.kind === "SALARY" && !l.ended);
    return (
      <div className="space-y-4">
        {person.membershipId && (
          <ProfileForm
            key={view?.employee.id ?? "novo"}
            companyId={companyId}
            membershipId={person.membershipId}
            view={view}
            onSaved={setCreatedId}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <MonthPicker month={month} onChange={setMonth} />
          <div className="flex flex-wrap gap-2">
            {!hasSalary && (
              <ActionButton size="sm" onClick={() => setTarget({ kind: "SALARY" })}>
                <PlusIcon /> Lançar salário
              </ActionButton>
            )}
            <ActionButton
              size="sm"
              variant="outline"
              onClick={() => setTarget({ kind: "EMPLOYEE_COST" })}
            >
              <PlusIcon /> Adicionar custo
            </ActionButton>
          </div>
        </div>

        {view?.employee.payType === "DAILY" && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            Esta pessoa recebe por diária: o que você paga por dia é lançado em Diárias, na loja. Aqui
            entra só o que for fixo por mês, como vale-transporte.
          </p>
        )}

        {lines.length > 0 ? (
          <ExpenseLines companyId={companyId} month={month} lines={lines} />
        ) : (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Nenhum custo em {formatMonth(month)}.
          </p>
        )}

        {view && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              {view.store
                ? `Pesa na loja ${view.store.name}.`
                : "Custo da empresa: trabalha em mais de uma loja, então não pesa em nenhuma."}
              {view.employee.endMonth &&
                ` Saiu da equipe em ${formatMonth(view.employee.endMonth)}: conta até esse mês.`}
            </span>
            <span className="font-medium">
              Total do mês: <Money value={view.total} />
            </span>
          </div>
        )}

        {employeeId && (
          <DeletedExpenses
            companyId={companyId}
            show={showDeleted}
            onShowChange={setShowDeleted}
            query={deleted}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {employeeId ? <QueryBoundary query={costs}>{body}</QueryBoundary> : body(null)}
      <ExpenseDialog
        target={target}
        month={month}
        pending={add.isPending}
        onClose={() => setTarget(null)}
        onSubmit={({ name, ...value }) =>
          target &&
          target.kind !== "BILL" &&
          add.mutate(
            {
              employeeId,
              membershipId: person.membershipId,
              body: { ...value, kind: target.kind, name },
            },
            {
              onSuccess: (result) => {
                toast.success(target.kind === "SALARY" ? "Salário lançado." : "Custo lançado.");
                if (!employeeId) setCreatedId(result.employeeId);
                setTarget(null);
              },
            },
          )
        }
      />
    </>
  );
}

/** Função e forma de pagamento de quem tem acesso ao sistema. */
function ProfileForm({
  companyId,
  membershipId,
  view,
  onSaved,
}: {
  companyId: string;
  membershipId: string;
  view: EmployeeCostsView | null;
  onSaved: (employeeId: string) => void;
}) {
  const save = useSaveMemberEmployee(companyId);
  const [jobTitle, setJobTitle] = useState(view?.employee.jobTitle ?? "");
  const [payType, setPayType] = useState<EmployeePayType>(view?.employee.payType ?? "MONTHLY");
  const [dailyRate, setDailyRate] = useState<number | undefined>(
    view?.employee.dailyRate ?? undefined,
  );

  return (
    <form
      className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          {
            membershipId,
            body: {
              jobTitle: jobTitle.trim() || null,
              payType,
              dailyRate: payType === "DAILY" ? (dailyRate ?? null) : null,
            },
          },
          {
            onSuccess: (employee) => {
              toast.success("Cadastro atualizado.");
              onSaved(employee.id);
            },
          },
        );
      }}
    >
      <FormField label="Função" htmlFor="costs-job">
        <SuggestInput
          id="costs-job"
          maxLength={60}
          placeholder="Ex.: Atendente"
          suggestions={JOB_TITLE_SUGGESTIONS}
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
        />
      </FormField>
      <FormField label="Como recebe" htmlFor="costs-pay">
        <SelectField<EmployeePayType>
          id="costs-pay"
          value={payType}
          onChange={setPayType}
          options={PAY_TYPE_OPTIONS}
        />
      </FormField>
      <ActionButton type="submit" variant="outline" disabled={save.isPending}>
        Salvar
      </ActionButton>
      {payType === "DAILY" && (
        <FormField
          label="Valor combinado da diária"
          htmlFor="costs-rate"
          hint="Opcional. Já vem preenchido ao lançar a diária."
          className="sm:col-span-2"
        >
          <MoneyInput id="costs-rate" value={dailyRate} onChange={setDailyRate} />
        </FormField>
      )}
    </form>
  );
}
