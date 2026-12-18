"use client";

import { PencilIcon, RotateCcwIcon, Trash2Icon, UserRoundPlusIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, QueryBoundary } from "@/components/app/common";
import {
  EmployeeCostsDialog,
  PAY_TYPE_OPTIONS,
  type CostsPerson,
} from "@/components/app/employee-costs-dialog";
import { FormField } from "@/components/app/form";
import { ActionButton, RequireCompanyOwner } from "@/components/app/guards";
import { HistoryButton } from "@/components/app/history-dialog";
import { MoneyInput, PersonNameInput, SelectField } from "@/components/app/inputs";
import { SuggestInput } from "@/components/app/suggest-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useDeleteEmployee,
  useEmployees,
  useRestoreEmployee,
  useSaveEmployee,
} from "@/lib/api/hooks/expenses";
import type { Employee, EmployeePayType } from "@/lib/api/types";
import { JOB_TITLE_SUGGESTIONS } from "@/lib/expenses";
import { formatDate, formatMoney, isValidPersonName } from "@/lib/format";
import { useCompany } from "@/lib/session/context";

/** Valor da opção "mais de uma loja" na escolha da loja (a API recebe null). */
const SEVERAL_STORES = "several";

/** Cadastro de quem trabalha sem acesso ao sistema (faxineira, entregador...). */
export function EmployeeDialog({
  companyId,
  employee,
  open,
  onClose,
}: {
  companyId: string;
  employee: Employee | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {employee ? `Editar ${employee.name}` : "Cadastrar funcionário sem acesso"}
          </DialogTitle>
          <DialogDescription>
            Para quem trabalha na empresa e não usa o sistema, como faxineira ou entregador. Conta
            no limite de funcionários do plano.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <EmployeeForm
            key={employee?.id ?? "novo"}
            companyId={companyId}
            employee={employee}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EmployeeForm({
  companyId,
  employee,
  onClose,
}: {
  companyId: string;
  employee: Employee | null;
  onClose: () => void;
}) {
  const { stores } = useCompany();
  const save = useSaveEmployee(companyId);
  const [name, setName] = useState(employee?.name ?? "");
  const [jobTitle, setJobTitle] = useState(employee?.jobTitle ?? "");
  const [payType, setPayType] = useState<EmployeePayType>(employee?.payType ?? "MONTHLY");
  const [dailyRate, setDailyRate] = useState<number | undefined>(employee?.dailyRate ?? undefined);
  const [store, setStore] = useState(
    employee ? (employee.storeId ?? SEVERAL_STORES) : stores.length === 1 ? stores[0].storeId : "",
  );
  const valid = isValidPersonName(name) && store !== "";

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        save.mutate(
          {
            id: employee?.id,
            body: {
              name: name.trim(),
              jobTitle: jobTitle.trim() || null,
              payType,
              dailyRate: payType === "DAILY" ? (dailyRate ?? null) : null,
              storeId: store === SEVERAL_STORES ? null : store,
            },
          },
          {
            onSuccess: () => {
              toast.success(employee ? "Cadastro atualizado." : "Funcionário cadastrado.");
              onClose();
            },
          },
        );
      }}
    >
      <FormField label="Nome" htmlFor="employee-name">
        <PersonNameInput
          id="employee-name"
          autoFocus
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </FormField>
      <FormField label="Função (opcional)" htmlFor="employee-job">
        <SuggestInput
          id="employee-job"
          maxLength={60}
          placeholder="Ex.: Faxineira"
          suggestions={JOB_TITLE_SUGGESTIONS}
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
        />
      </FormField>
      <FormField
        label="Onde trabalha"
        htmlFor="employee-store"
        hint="Em uma loja só, o custo mensal pesa nela. Em mais de uma, é custo da empresa."
      >
        <SelectField
          id="employee-store"
          value={store}
          onChange={setStore}
          options={[
            ...stores.map((s) => ({ value: s.storeId, label: s.storeName })),
            { value: SEVERAL_STORES, label: "Mais de uma loja" },
          ]}
        />
      </FormField>
      <FormField label="Como recebe" htmlFor="employee-pay">
        <SelectField<EmployeePayType>
          id="employee-pay"
          value={payType}
          onChange={setPayType}
          options={PAY_TYPE_OPTIONS}
        />
      </FormField>
      {payType === "DAILY" && (
        <FormField
          label="Valor combinado da diária (opcional)"
          htmlFor="employee-rate"
          hint="Já vem preenchido ao lançar a diária, no menu da loja."
        >
          <MoneyInput id="employee-rate" value={dailyRate} onChange={setDailyRate} />
        </FormField>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid || save.isPending}>
          {save.isPending ? "Salvando..." : "Salvar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function payText(employee: Employee): string {
  if (employee.payType === "MONTHLY") return "Recebe por mês";
  return employee.dailyRate
    ? `Recebe por diária (${formatMoney(employee.dailyRate)})`
    : "Recebe por diária";
}

/** Lista de quem trabalha sem acesso ao sistema (dono e gerente geral). */
export function EmployeesSection({
  companyId,
  onInvite,
}: {
  companyId: string;
  /** Dar acesso: abre o convite já ligado a este cadastro. */
  onInvite: (employee: Employee) => void;
}) {
  const { stores } = useCompany();
  const employees = useEmployees(companyId);
  const [showRemoved, setShowRemoved] = useState(false);
  const removed = useEmployees(companyId, true, showRemoved);
  const remove = useDeleteEmployee(companyId);
  const restore = useRestoreEmployee(companyId);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [removing, setRemoving] = useState<Employee | null>(null);
  const [person, setPerson] = useState<CostsPerson | null>(null);

  return (
    <section className="mt-8 space-y-3">
      <div>
        <h2 className="font-semibold">Sem acesso ao sistema</h2>
        <p className="text-sm text-muted-foreground">
          Quem trabalha na empresa e não entra no sistema, como faxineira, entregador ou ajudante.
        </p>
      </div>
      <QueryBoundary query={employees}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title="Ninguém sem acesso"
              description="Use Cadastrar funcionário sem acesso para anotar quanto essas pessoas custam."
              className="p-6"
            />
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {list.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <div className="min-w-48 flex-1">
                    <p className="font-medium">
                      {e.name}
                      {e.jobTitle && (
                        <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                          {e.jobTitle}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {e.storeName ?? "Mais de uma loja"} · {payText(e)}
                    </p>
                  </div>
                  <RequireCompanyOwner>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPerson({ employeeId: e.id, membershipId: null, name: e.name })
                      }
                    >
                      <WalletIcon /> Salário e custos
                    </Button>
                  </RequireCompanyOwner>
                  <ActionButton
                    variant="outline"
                    size="sm"
                    title="Convidar para usar o sistema, mantendo salário e diárias"
                    onClick={() => onInvite(e)}
                  >
                    <UserRoundPlusIcon /> Dar acesso
                  </ActionButton>
                  <HistoryButton
                    size="xs"
                    label=""
                    target={{ scope: "company", scopeId: companyId, entity: "employees", id: e.id }}
                    title={`Histórico de ${e.name}`}
                  />
                  <ActionButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Editar ${e.name}`}
                    onClick={() => setEditing(e)}
                  >
                    <PencilIcon />
                  </ActionButton>
                  <ActionButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remover ${e.name}`}
                    onClick={() => setRemoving(e)}
                  >
                    <Trash2Icon />
                  </ActionButton>
                </li>
              ))}
            </ul>
          )
        }
      </QueryBoundary>

      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={showRemoved} onCheckedChange={setShowRemoved} />
        Mostrar os removidos sem acesso
      </label>
      {showRemoved && (
        <QueryBoundary query={removed}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState title="Ninguém removido" className="p-6" />
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {list.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                    <div className="min-w-48 flex-1">
                      <p className="font-medium">{e.name}</p>
                      <p className="text-sm text-muted-foreground">
                        Removido em {e.deletedAt ? formatDate(e.deletedAt) : ""}
                      </p>
                    </div>
                    <ActionButton
                      variant="outline"
                      size="sm"
                      disabled={restore.isPending}
                      onClick={() =>
                        restore.mutate(e.id, {
                          onSuccess: () => toast.success(`${e.name} voltou à equipe.`),
                        })
                      }
                    >
                      <RotateCcwIcon /> Reativar
                    </ActionButton>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryBoundary>
      )}

      <EmployeeDialog
        companyId={companyId}
        employee={editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
      <EmployeeCostsDialog
        companyId={companyId}
        person={person}
        stores={stores}
        onClose={() => setPerson(null)}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remover ${removing?.name ?? ""} da equipe?`}
        description="O salário e os encargos contam até este mês, e os meses passados não mudam. Dá para reativar em Mostrar os removidos sem acesso."
        confirmLabel="Remover"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing.id, {
            onSuccess: () => {
              toast.success("Funcionário removido.");
              setRemoving(null);
            },
          })
        }
      />
    </section>
  );
}
