"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Money, QueryBoundary } from "@/components/app/common";
import { EmployeeAdvancesPanel, type StoreOption } from "@/components/app/advances";
import { ExpenseDialog } from "@/components/app/expense-dialog";
import { DeletedExpenses, ExpenseLines } from "@/components/app/expense-lines";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { HistoryButton } from "@/components/app/history-dialog";
import { MoneyInput, SelectField } from "@/components/app/inputs";
import { MonthPicker } from "@/components/app/month-picker";
import { SuggestInput } from "@/components/app/suggest-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  useAddEmployeeCost,
  useDeletedCosts,
  useEmployeeCosts,
  useSaveFixedCosts,
  useSaveMemberEmployee,
} from "@/lib/api/hooks/expenses";
import type { EmployeeCostsView, EmployeePayType, ExpenseLine } from "@/lib/api/types";
import { EMPLOYEE_COST_SUGGESTIONS, JOB_TITLE_SUGGESTIONS } from "@/lib/expenses";
import {
  FIXED_COST_SHORTCUTS,
  fixedCostsBody,
  formFromLines,
  formTotal,
  newRow,
  rowInReais,
  type CostRow,
  type CostUnit,
} from "@/lib/fixed-costs";
import { formatMoney } from "@/lib/format";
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
  stores,
  defaultStoreId,
  onClose,
}: {
  companyId: string;
  person: CostsPerson | null;
  initialMonth?: string;
  /** Lojas da empresa (para lançar vale); `defaultStoreId` = a loja aberta, se houver. */
  stores: StoreOption[];
  defaultStoreId?: string;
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
              stores={stores}
              defaultStoreId={defaultStoreId}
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
  stores,
  defaultStoreId,
}: {
  companyId: string;
  person: CostsPerson;
  initialMonth: string;
  stores: StoreOption[];
  defaultStoreId?: string;
}) {
  const [month, setMonth] = useState(initialMonth);
  // Quem tem acesso e nada anotado ganha o cadastro ao salvar a função ou o primeiro custo.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const employeeId = person.employeeId ?? createdId;
  const costs = useEmployeeCosts(companyId, employeeId, month);
  const add = useAddEmployeeCost(companyId);
  const [addingOneOff, setAddingOneOff] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const deleted = useDeletedCosts(companyId, employeeId, showDeleted);

  const body = (view: EmployeeCostsView | null) => {
    const lines = view?.lines ?? [];
    const oneOffs = lines.filter((l) => l.oneOff);
    const daily = view?.employee.payType === "DAILY";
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

        <MonthPicker month={month} onChange={setMonth} />

        <FixedCostsSection
          key={`${month}-${view?.employee.id ?? "novo"}-${lines.map((l) => `${l.valueId}:${l.amount}`).join()}`}
          companyId={companyId}
          person={person}
          employeeId={employeeId}
          month={month}
          lines={lines}
          daily={daily}
          onCreated={setCreatedId}
        />

        <section className="space-y-3 rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium">Pagamentos só de {formatMonth(month)}</h3>
              <p className="text-xs text-muted-foreground">
                O que não repete todo mês: 13º pago, bônus, horas extras. Se o 13º e as férias já
                estão nos custos fixos, não lance de novo quando pagar.
              </p>
            </div>
            <ActionButton size="sm" variant="outline" onClick={() => setAddingOneOff(true)}>
              <PlusIcon /> Lançar pagamento deste mês
            </ActionButton>
          </div>
          {oneOffs.length > 0 && (
            <ExpenseLines companyId={companyId} month={month} lines={oneOffs} />
          )}
        </section>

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

        {!view?.employee.endMonth && stores.length > 0 && (
          <EmployeeAdvancesPanel
            companyId={companyId}
            employeeId={employeeId}
            membershipId={person.membershipId}
            name={person.name}
            jobTitle={view?.employee.jobTitle ?? null}
            stores={stores}
            initialStoreId={
              (defaultStoreId && stores.some((s) => s.storeId === defaultStoreId)
                ? defaultStoreId
                : view?.store?.id) ?? stores[0].storeId
            }
            month={month}
            onCreated={setCreatedId}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {employeeId ? <QueryBoundary query={costs}>{body}</QueryBoundary> : body(null)}
      <ExpenseDialog
        target={addingOneOff ? { kind: "EMPLOYEE_COST", oneOff: true } : null}
        month={month}
        pending={add.isPending}
        onClose={() => setAddingOneOff(false)}
        onSubmit={({ name, ...value }) =>
          add.mutate(
            {
              employeeId,
              membershipId: person.membershipId,
              body: { ...value, onlyThisMonth: true, kind: "EMPLOYEE_COST", name },
            },
            {
              onSuccess: (result) => {
                toast.success("Pagamento lançado.");
                if (!employeeId) setCreatedId(result.employeeId);
                setAddingOneOff(false);
              },
            },
          )
        }
      />
    </>
  );
}

/**
 * Salário e todos os custos que repetem todo mês num formulário só, com um Salvar (pedido do
 * usuário, 2026-12-09). Regras em `lib/fixed-costs.ts`.
 */
function FixedCostsSection({
  companyId,
  person,
  employeeId,
  month,
  lines,
  daily,
  onCreated,
}: {
  companyId: string;
  person: CostsPerson;
  employeeId: string | null;
  month: string;
  lines: ExpenseLine[];
  daily: boolean;
  onCreated: (employeeId: string) => void;
}) {
  const save = useSaveFixedCosts(companyId);
  const [initial] = useState(() => formFromLines(lines));
  const [salary, setSalary] = useState(initial.salary);
  const [rows, setRows] = useState<CostRow[]>(initial.rows);
  const [error, setError] = useState<string | null>(null);
  const nextKey = useRef(0);
  const form = { salary, rows };
  const showSalary = !daily || initial.salary !== undefined;
  const used = new Set(rows.map((r) => r.name.trim().toLowerCase()));
  const shortcuts = FIXED_COST_SHORTCUTS.filter((name) => !used.has(name.toLowerCase()));
  const result = fixedCostsBody(month, initial, form);
  const changed = "error" in result || result.body !== null;

  const update = (key: string, patch: Partial<CostRow>) => {
    setError(null);
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const addRow = (name = "") => {
    setError(null);
    setRows((list) => [...list, newRow(`novo-${nextKey.current++}`, name)]);
  };

  return (
    <form
      className="space-y-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if ("error" in result) return setError(result.error);
        if (!result.body) return;
        save.mutate(
          { employeeId, membershipId: person.membershipId, body: result.body },
          {
            onSuccess: (saved) => {
              toast.success("Custos salvos.");
              if (!employeeId) onCreated(saved.employeeId);
            },
          },
        );
      }}
    >
      <div>
        <h3 className="text-sm font-medium">Custos fixos (todo mês)</h3>
        <p className="text-xs text-muted-foreground">
          Repetem todo mês até você mudar. Ao salvar, valem de {formatMonth(month)} em diante; os
          meses anteriores não mudam.
        </p>
      </div>

      {daily && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          Esta pessoa recebe por diária: o que você paga por dia é lançado em Diárias, na loja. Aqui
          entra só o que for fixo por mês, como vale-transporte.
        </p>
      )}

      {showSalary && (
        <FormField label="Salário" htmlFor="fixed-salary" className="sm:max-w-56">
          <MoneyInput
            id="fixed-salary"
            value={salary}
            onChange={(value) => {
              setError(null);
              setSalary(value);
            }}
          />
        </FormField>
      )}

      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => {
            const inReais = row.unit === "percent" ? rowInReais(row, salary) : undefined;
            return (
              <li
                key={row.key}
                className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_8rem_auto]"
              >
                {row.id ? (
                  <span
                    className="col-span-2 truncate text-sm font-medium sm:col-span-1"
                    title={row.name}
                  >
                    {row.name}
                  </span>
                ) : (
                  <div className="col-span-2 sm:col-span-1">
                    <SuggestInput
                      aria-label="Nome do custo"
                      maxLength={60}
                      placeholder="Ex.: Vale-refeição"
                      suggestions={EMPLOYEE_COST_SUGGESTIONS.map((s) => s.name)}
                      value={row.name}
                      onChange={(e) => update(row.key, { name: e.target.value })}
                    />
                  </div>
                )}
                <div className="col-start-3 row-start-1 flex justify-end sm:col-start-4">
                  {row.id && (
                    <HistoryButton
                      size="xs"
                      label=""
                      target={{
                        scope: "company",
                        scopeId: companyId,
                        entity: "expense-values",
                        id: lines.find((l) => l.id === row.id)?.valueId ?? row.id,
                      }}
                      title={`Histórico de ${row.name}`}
                    />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Tirar ${row.name || "custo"}`}
                    title={row.id ? `Deixa de contar de ${formatMonth(month)} em diante` : "Tirar"}
                    onClick={() => {
                      setError(null);
                      setRows((list) => list.filter((r) => r.key !== row.key));
                    }}
                  >
                    <XIcon />
                  </Button>
                </div>
                <SelectField<CostUnit>
                  aria-label={`Como é o valor de ${row.name || "custo"}`}
                  value={row.unit}
                  onChange={(unit) => update(row.key, { unit })}
                  options={[
                    { value: "money", label: "Em R$" },
                    { value: "percent", label: "% do salário" },
                  ]}
                />
                {row.unit === "money" ? (
                  <MoneyInput
                    aria-label={`Valor de ${row.name || "custo"}`}
                    value={row.amount}
                    onChange={(amount) => update(row.key, { amount })}
                  />
                ) : (
                  <div className="relative">
                    <Input
                      aria-label={`Porcentagem de ${row.name || "custo"}`}
                      inputMode="decimal"
                      autoComplete="off"
                      className="pr-7 tabular-nums"
                      value={row.percentText}
                      title={inReais !== undefined ? `= ${formatMoney(inReais)}` : undefined}
                      onChange={(e) => {
                        if (/^[\d.,]*$/.test(e.target.value))
                          update(row.key, { percentText: e.target.value });
                      }}
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground">
                      %
                    </span>
                  </div>
                )}
                {row.unit === "percent" && inReais !== undefined && (
                  <span className="col-span-3 -mt-1 text-xs text-muted-foreground sm:col-span-4 sm:text-right">
                    {row.name || "Custo"}: {formatMoney(inReais)} com o salário de{" "}
                    {formatMoney(salary ?? 0)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap gap-1.5">
        {shortcuts.map((name) => (
          <Button key={name} type="button" variant="outline" size="xs" onClick={() => addRow(name)}>
            <PlusIcon /> {name}
          </Button>
        ))}
        <Button type="button" variant="outline" size="xs" onClick={() => addRow()}>
          <PlusIcon /> Outro custo
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <span className="text-sm">
          Fixo por mês: <Money value={formTotal(form)} className="font-semibold" />
        </span>
        <div className="flex gap-2">
          {changed && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError(null);
                setSalary(initial.salary);
                setRows(initial.rows);
              }}
            >
              Desfazer
            </Button>
          )}
          <ActionButton type="submit" disabled={!changed || save.isPending}>
            {save.isPending ? "Salvando..." : "Salvar custos fixos"}
          </ActionButton>
        </div>
      </div>
    </form>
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
