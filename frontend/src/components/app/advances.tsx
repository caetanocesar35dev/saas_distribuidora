"use client";

import { HandCoinsIcon, PlusIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, Money, QueryBoundary } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { HistoryButton } from "@/components/app/history-dialog";
import { MoneyInput, SelectField } from "@/components/app/inputs";
import { Badge } from "@/components/ui/badge";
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
import { Input } from "@/components/ui/input";
import {
  useAdvancePeople,
  useAdvances,
  useCancelAdvance,
  useCreateAdvance,
  useEmployeeAdvances,
  useRestoreAdvance,
} from "@/lib/api/hooks/expenses";
import type { AdvancePerson, EmployeeAdvance, EmployeeAdvanceKind } from "@/lib/api/types";
import {
  ADVANCE_DONE,
  ADVANCE_KIND_LABEL,
  ADVANCE_KIND_OPTIONS,
  advanceError,
  cashOptionLabel,
  isDebt,
  signedAmount,
} from "@/lib/advances";
import { formatDayString, formatMoney, todayString } from "@/lib/format";
import { currentMonth, formatMonth } from "@/lib/months";

/** Pessoa que pode receber o lançamento (chave: o cadastro ou o vínculo de quem ainda não tem). */
const personKey = (p: Pick<AdvancePerson, "employeeId" | "membershipId">) =>
  p.employeeId ?? `m:${p.membershipId}`;

export interface StoreOption {
  storeId: string;
  storeName: string;
}

// ---- Lançar ----------------------------------------------------------------------------------

/**
 * Lança vale, empréstimo, desconto no salário ou devolução. Na loja escolhe a pessoa; na tela de
 * custos do funcionário a pessoa é fixa e escolhe a loja (onde o dinheiro passou).
 */
export function AdvanceDialog({
  open,
  onClose,
  people,
  stores,
  initialStoreId,
  initialKey,
  initialKind = "ADVANCE",
  onCreated,
  month,
}: {
  open: boolean;
  onClose: () => void;
  people: AdvancePerson[];
  stores: StoreOption[];
  initialStoreId: string;
  initialKey?: string;
  initialKind?: EmployeeAdvanceKind;
  onCreated?: (employeeId: string) => void;
  month: string;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Lançar vale ou desconto</DialogTitle>
          <DialogDescription>
            Não é despesa: o custo da pessoa continua sendo o salário. Aqui fica quanto ela deve.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <AdvanceForm
            people={people}
            stores={stores}
            initialStoreId={initialStoreId}
            initialKey={initialKey}
            initialKind={initialKind}
            onCreated={onCreated}
            month={month}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AdvanceForm({
  people,
  stores,
  initialStoreId,
  initialKey,
  initialKind,
  month,
  onClose,
  onCreated,
}: {
  people: AdvancePerson[];
  stores: StoreOption[];
  initialStoreId: string;
  initialKey?: string;
  initialKind: EmployeeAdvanceKind;
  month: string;
  onClose: () => void;
  onCreated?: (employeeId: string) => void;
}) {
  const create = useCreateAdvance();
  const today = todayString();
  const [storeId, setStoreId] = useState(initialStoreId);
  const [key, setKey] = useState(initialKey ?? (people.length === 1 ? personKey(people[0]) : ""));
  const [kind, setKind] = useState<EmployeeAdvanceKind>(initialKind);
  const [day, setDay] = useState(month >= currentMonth() ? today : `${month}-01`);
  const [amount, setAmount] = useState<number | undefined>();
  const [note, setNote] = useState("");
  const [cash, setCash] = useState(false);
  const person = people.find((p) => personKey(p) === key);
  const balance = person?.balance ?? 0;
  const error = person ? advanceError(kind, amount, balance) : null;
  const cashLabel = cashOptionLabel(kind);
  const valid = !!person && day !== "" && day <= today && error === null;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || !person) return;
        create.mutate(
          {
            storeId,
            body: {
              ...(person.employeeId
                ? { employeeId: person.employeeId }
                : { membershipId: person.membershipId! }),
              kind,
              day,
              amount: amount!,
              note: note.trim() || null,
              cash: cashLabel !== null && cash,
            },
          },
          {
            onSuccess: (row) => {
              toast.success(ADVANCE_DONE[kind]);
              onCreated?.(row.employeeId);
              onClose();
            },
          },
        );
      }}
    >
      {people.length > 1 && (
        <FormField label="Quem" htmlFor="advance-person">
          <SelectField
            id="advance-person"
            value={key}
            onChange={setKey}
            options={people.map((p) => ({
              value: personKey(p),
              label: p.jobTitle ? `${p.name} (${p.jobTitle})` : p.name,
            }))}
          />
        </FormField>
      )}
      {stores.length > 1 && (
        <FormField
          label="Loja"
          htmlFor="advance-store"
          hint="Onde o dinheiro saiu ou entrou. A pessoa precisa trabalhar nela."
        >
          <SelectField
            id="advance-store"
            value={storeId}
            onChange={setStoreId}
            options={stores.map((s) => ({ value: s.storeId, label: s.storeName }))}
          />
        </FormField>
      )}
      {person && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          {person.name} deve hoje: <Money value={balance} className="font-semibold" />
        </p>
      )}
      <FormField label="O que foi" htmlFor="advance-kind">
        <SelectField<EmployeeAdvanceKind>
          id="advance-kind"
          value={kind}
          onChange={setKind}
          options={ADVANCE_KIND_OPTIONS}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Dia"
          htmlFor="advance-day"
          error={day > today ? "O dia não pode ser no futuro." : undefined}
        >
          <Input
            id="advance-day"
            type="date"
            max={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </FormField>
        <FormField
          label="Valor"
          htmlFor="advance-amount"
          error={
            amount !== undefined && error !== "Informe o valor." ? (error ?? undefined) : undefined
          }
        >
          <MoneyInput id="advance-amount" value={amount} onChange={setAmount} />
        </FormField>
      </div>
      {!isDebt(kind) && balance > 0 && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="-mt-2 h-auto p-0"
          onClick={() => setAmount(balance)}
        >
          Usar tudo o que deve ({formatMoney(balance)})
        </Button>
      )}
      <FormField label="Observação (opcional)" htmlFor="advance-note">
        <Input
          id="advance-note"
          maxLength={200}
          placeholder={isDebt(kind) ? "Ex.: desconta em 3 vezes" : "Ex.: salário de dezembro"}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
      {cashLabel && (
        <label className="flex cursor-pointer items-start gap-2 text-sm">
          <Checkbox checked={cash} onCheckedChange={setCash} className="mt-0.5" />
          <span>
            {cashLabel}
            <span className="block text-xs text-muted-foreground">
              {isDebt(kind)
                ? "Lança a saída (sangria) no caixa aberto agora, para o fechamento bater."
                : "Lança a entrada no caixa aberto agora, para o fechamento bater."}
            </span>
          </span>
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid || create.isPending}>
          {create.isPending ? "Salvando..." : "Lançar"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---- Lista -----------------------------------------------------------------------------------

function AdvanceEntries({
  entries,
  canceled = false,
  showStore = false,
}: {
  entries: EmployeeAdvance[];
  canceled?: boolean;
  showStore?: boolean;
}) {
  const cancel = useCancelAdvance();
  const restore = useRestoreAdvance();
  const [canceling, setCanceling] = useState<EmployeeAdvance | null>(null);

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {entries.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <span className="w-24 text-sm tabular-nums">{formatDayString(a.day)}</span>
            <div className="min-w-40 flex-1">
              <p className="text-sm font-medium">
                {showStore ? ADVANCE_KIND_LABEL[a.kind] : a.employeeName}
                {!showStore && (
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    {ADVANCE_KIND_LABEL[a.kind]}
                  </span>
                )}
                {a.cash && (
                  <Badge variant="secondary" className="ml-2">
                    {isDebt(a.kind) ? "Saiu do caixa" : "Entrou no caixa"}
                  </Badge>
                )}
              </p>
              {(a.note || showStore) && (
                <p className="text-xs text-muted-foreground">
                  {[showStore ? a.storeName : null, a.note].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
            <span
              className={
                canceled
                  ? "text-sm text-muted-foreground tabular-nums line-through"
                  : "text-sm font-medium tabular-nums"
              }
            >
              {signedAmount(a.kind, formatMoney(a.amount))}
            </span>
            <div className="flex items-center gap-1">
              <HistoryButton
                size="xs"
                label=""
                target={{
                  scope: "store",
                  scopeId: a.storeId,
                  entity: "employee-advances",
                  id: a.id,
                }}
                title={`Histórico: ${ADVANCE_KIND_LABEL[a.kind]} de ${a.employeeName}`}
              />
              {canceled ? (
                <ActionButton
                  variant="outline"
                  size="sm"
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate(
                      { storeId: a.storeId, id: a.id },
                      { onSuccess: () => toast.success("Lançamento reativado.") },
                    )
                  }
                >
                  <RotateCcwIcon /> Reativar
                </ActionButton>
              ) : (
                <ActionButton
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Cancelar ${ADVANCE_KIND_LABEL[a.kind]} de ${a.employeeName} em ${formatDayString(a.day)}`}
                  title="Cancelar"
                  onClick={() => setCanceling(a)}
                >
                  <XIcon />
                </ActionButton>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={canceling !== null}
        onOpenChange={(open) => !open && setCanceling(null)}
        title={
          canceling
            ? `Cancelar ${ADVANCE_KIND_LABEL[canceling.kind].toLowerCase()} de ${canceling.employeeName}?`
            : ""
        }
        description={
          canceling
            ? `${formatMoney(canceling.amount)} de ${formatDayString(canceling.day)} deixa de contar no que a pessoa deve.${
                canceling.cash
                  ? isDebt(canceling.kind)
                    ? " O valor volta para o caixa de agora, como entrada."
                    : " O valor sai do caixa de agora."
                  : ""
              } Dá para reativar em Mostrar os cancelados.`
            : ""
        }
        confirmLabel="Cancelar o lançamento"
        cancelLabel="Voltar"
        destructive
        pending={cancel.isPending}
        onConfirm={() =>
          canceling &&
          cancel.mutate(
            { storeId: canceling.storeId, id: canceling.id },
            {
              onSuccess: () => {
                toast.success("Lançamento cancelado.");
                setCanceling(null);
              },
            },
          )
        }
      />
    </>
  );
}

// ---- Na loja (Despesas do dono, Diárias e vales do gerente) ----------------------------------

export function AdvancesSection({
  storeId,
  storeName,
  month,
}: {
  storeId: string;
  storeName: string;
  month: string;
}) {
  const people = useAdvancePeople(storeId);
  const entries = useAdvances(storeId, month);
  const [showCanceled, setShowCanceled] = useState(false);
  const canceled = useAdvances(storeId, month, true, showCanceled);
  const [launch, setLaunch] = useState<{ key?: string; kind?: EmployeeAdvanceKind } | null>(null);
  const owing = (people.data ?? []).filter((p) => p.balance > 0);

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-medium">Vales e empréstimos</h2>
          <p className="text-sm text-muted-foreground">
            Dinheiro adiantado ou emprestado a quem trabalha na loja. Não é despesa: volta
            descontado no salário ou devolvido.
          </p>
        </div>
        <ActionButton onClick={() => setLaunch({})}>
          <PlusIcon /> Lançar vale ou desconto
        </ActionButton>
      </div>

      {owing.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Quem deve</h3>
          <ul className="divide-y rounded-lg border">
            {owing.map((p) => (
              <li
                key={personKey(p)}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
              >
                <span className="min-w-40 flex-1 text-sm font-medium">
                  {p.name}
                  {p.jobTitle && (
                    <span className="ml-1.5 font-normal text-muted-foreground">{p.jobTitle}</span>
                  )}
                </span>
                <Money value={p.balance} className="text-sm font-semibold" />
                <ActionButton
                  size="sm"
                  variant="outline"
                  onClick={() => setLaunch({ key: personKey(p), kind: "SALARY_DEDUCTION" })}
                >
                  <HandCoinsIcon /> Descontar ou devolver
                </ActionButton>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="text-sm font-medium">Lançamentos de {formatMonth(month)}</h3>
      <QueryBoundary query={entries}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title={`Nenhum vale ou desconto em ${formatMonth(month)}`}
              description="Adiantou dinheiro a alguém? Lance aqui para lembrar de descontar."
              className="p-6"
            />
          ) : (
            <AdvanceEntries entries={list} />
          )
        }
      </QueryBoundary>

      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={showCanceled} onCheckedChange={setShowCanceled} />
        Mostrar os cancelados
      </label>
      {showCanceled && (
        <QueryBoundary query={canceled}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState title="Nenhum lançamento cancelado neste mês" className="p-6" />
            ) : (
              <AdvanceEntries entries={list} canceled />
            )
          }
        </QueryBoundary>
      )}

      <AdvanceDialog
        key={launch ? `${launch.key ?? ""}-${launch.kind ?? ""}` : "fechado"}
        open={launch !== null && people.data !== undefined}
        onClose={() => setLaunch(null)}
        people={people.data ?? []}
        stores={[{ storeId, storeName }]}
        initialStoreId={storeId}
        initialKey={launch?.key}
        initialKind={launch?.kind}
        month={month}
      />
    </section>
  );
}

// ---- Na tela de custos do funcionário (só o dono) --------------------------------------------

export function EmployeeAdvancesPanel({
  companyId,
  employeeId,
  membershipId,
  name,
  jobTitle,
  stores,
  initialStoreId,
  month,
  onCreated,
}: {
  companyId: string;
  employeeId: string | null;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  stores: StoreOption[];
  initialStoreId: string;
  month: string;
  /** Quem tem acesso e nada anotado ganha o cadastro no 1º vale. */
  onCreated: (employeeId: string) => void;
}) {
  const summary = useEmployeeAdvances(companyId, employeeId);
  const [launching, setLaunching] = useState(false);
  const balance = summary.data?.balance ?? 0;
  const entries = summary.data?.entries ?? [];
  const person: AdvancePerson = { employeeId, membershipId, name, jobTitle, balance };

  return (
    <section className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">Vales e empréstimos</h3>
          <p className="text-xs text-muted-foreground">
            Não é despesa: o que a pessoa deve e volta descontado no salário ou devolvido.
          </p>
        </div>
        <ActionButton
          size="sm"
          variant="outline"
          disabled={stores.length === 0}
          onClick={() => setLaunching(true)}
        >
          <PlusIcon /> Lançar vale ou desconto
        </ActionButton>
      </div>
      <p className="text-sm">
        Deve hoje: <Money value={balance} className="font-semibold" />
      </p>
      {entries.length > 0 && <AdvanceEntries entries={entries.slice(0, 20)} showStore />}
      <AdvanceDialog
        open={launching && (employeeId === null || summary.data !== undefined)}
        onClose={() => setLaunching(false)}
        people={[person]}
        stores={stores}
        initialStoreId={initialStoreId}
        initialKey={personKey(person)}
        month={month}
        onCreated={(id) => employeeId === null && onCreated(id)}
      />
    </section>
  );
}
