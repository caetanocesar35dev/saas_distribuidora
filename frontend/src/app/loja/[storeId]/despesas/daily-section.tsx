"use client";

import { PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon, UsersIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, Money, QueryBoundary } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { HistoryButton } from "@/components/app/history-dialog";
import { MoneyInput, PersonNameInput, SelectField } from "@/components/app/inputs";
import { SuggestInput } from "@/components/app/suggest-input";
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
  useCancelDailyPayment,
  useCreateDailyPayment,
  useDailyPayments,
  useDailyWorkers,
  useDeleteDailyWorker,
  useRestoreDailyPayment,
  useRestoreDailyWorker,
  useSaveDailyWorker,
} from "@/lib/api/hooks/expenses";
import type { DailyPayment, DailyWorker } from "@/lib/api/types";
import { JOB_TITLE_SUGGESTIONS } from "@/lib/expenses";
import { formatDayString, formatMoney, isValidPersonName, roundMoney, todayString } from "@/lib/format";
import { currentMonth, formatMonth } from "@/lib/months";
import { useStore } from "@/lib/session/context";

/** Diárias pagas na loja no mês (gerente ou dono). */
export function DailySection({ month }: { month: string }) {
  const { storeId } = useStore();
  const [showCanceled, setShowCanceled] = useState(false);
  const payments = useDailyPayments(storeId, month);
  const canceled = useDailyPayments(storeId, month, true, showCanceled);
  const [paying, setPaying] = useState(false);
  const [managing, setManaging] = useState(false);
  const total = roundMoney((payments.data ?? []).reduce((sum, p) => sum + p.amount, 0));

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-medium">Diárias pagas</h2>
          <p className="text-sm text-muted-foreground">
            De quem recebe por dia. Conta no mês do dia trabalhado, nesta loja.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Money value={total} className="mr-1 font-semibold" />
          <Button variant="outline" onClick={() => setManaging(true)}>
            <UsersIcon /> Diaristas
          </Button>
          <ActionButton onClick={() => setPaying(true)}>
            <PlusIcon /> Lançar diária
          </ActionButton>
        </div>
      </div>

      <QueryBoundary query={payments}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title={`Nenhuma diária em ${formatMonth(month)}`}
              description="Pagou alguém pelo dia de trabalho? Lance aqui o valor e o dia."
              className="p-6"
            />
          ) : (
            <PaymentList payments={list} />
          )
        }
      </QueryBoundary>

      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={showCanceled} onCheckedChange={setShowCanceled} />
        Mostrar as canceladas
      </label>
      {showCanceled && (
        <QueryBoundary query={canceled}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState title="Nenhuma diária cancelada neste mês" className="p-6" />
            ) : (
              <PaymentList payments={list} canceled />
            )
          }
        </QueryBoundary>
      )}

      <PaymentDialog
        open={paying}
        month={month}
        payments={payments.data ?? []}
        onClose={() => setPaying(false)}
        onManage={() => {
          setPaying(false);
          setManaging(true);
        }}
      />
      <WorkersDialog open={managing} onClose={() => setManaging(false)} />
    </section>
  );
}

function PaymentList({
  payments,
  canceled = false,
}: {
  payments: DailyPayment[];
  canceled?: boolean;
}) {
  const { storeId } = useStore();
  const cancel = useCancelDailyPayment(storeId);
  const restore = useRestoreDailyPayment(storeId);
  const [canceling, setCanceling] = useState<DailyPayment | null>(null);

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {payments.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <span className="w-24 text-sm tabular-nums">{formatDayString(p.day)}</span>
            <div className="min-w-40 flex-1">
              <p className="text-sm font-medium">
                {p.employeeName}
                {p.jobTitle && (
                  <span className="ml-1.5 font-normal text-muted-foreground">{p.jobTitle}</span>
                )}
                {p.paidFromCash && (
                  <Badge
                    variant="secondary"
                    className="ml-2"
                    title="Pago com o dinheiro do caixa: a sangria foi lançada junto"
                  >
                    Saiu do caixa
                  </Badge>
                )}
              </p>
              {p.note && <p className="text-xs text-muted-foreground">{p.note}</p>}
            </div>
            <Money
              value={p.amount}
              className={canceled ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}
            />
            <div className="flex items-center gap-1">
              <HistoryButton
                size="xs"
                label=""
                target={{ scope: "store", scopeId: storeId, entity: "daily-payments", id: p.id }}
                title={`Histórico da diária de ${p.employeeName}`}
              />
              {canceled ? (
                <ActionButton
                  variant="outline"
                  size="sm"
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate(p.id, {
                      onSuccess: () => toast.success("Diária reativada."),
                    })
                  }
                >
                  <RotateCcwIcon /> Reativar
                </ActionButton>
              ) : (
                <ActionButton
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Cancelar a diária de ${p.employeeName} em ${formatDayString(p.day)}`}
                  title="Cancelar a diária"
                  onClick={() => setCanceling(p)}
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
        title={`Cancelar a diária de ${canceling?.employeeName ?? ""}?`}
        description={
          canceling
            ? `${formatMoney(canceling.amount)} de ${formatDayString(canceling.day)} deixa de contar como despesa.${
                canceling.paidFromCash ? " O valor volta para o caixa de agora, como entrada." : ""
              } Dá para reativar em Mostrar as canceladas.`
            : ""
        }
        confirmLabel="Cancelar a diária"
        cancelLabel="Voltar"
        destructive
        pending={cancel.isPending}
        onConfirm={() =>
          canceling &&
          cancel.mutate(canceling.id, {
            onSuccess: () => {
              toast.success("Diária cancelada.");
              setCanceling(null);
            },
          })
        }
      />
    </>
  );
}

// ---- Lançar diária ---------------------------------------------------------------------------

function PaymentDialog({
  open,
  month,
  payments,
  onClose,
  onManage,
}: {
  open: boolean;
  month: string;
  payments: DailyPayment[];
  onClose: () => void;
  onManage: () => void;
}) {
  const { storeId } = useStore();
  const workers = useDailyWorkers(storeId, false, open);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Lançar diária</DialogTitle>
          <DialogDescription>
            O valor que você pagou pelo dia de trabalho. Conta como despesa desta loja.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <QueryBoundary query={workers}>
            {(list) =>
              list.length === 0 ? (
                <EmptyState
                  title="Nenhum diarista nesta loja"
                  description="Cadastre quem recebe por dia. Quem já está na Equipe recebe por diária quando o dono escolhe isso em Salário e custos."
                  action={<Button onClick={onManage}>Cadastrar diarista</Button>}
                  className="p-6"
                />
              ) : (
                <PaymentForm workers={list} month={month} payments={payments} onClose={onClose} />
              )
            }
          </QueryBoundary>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({
  workers,
  month,
  payments,
  onClose,
}: {
  workers: DailyWorker[];
  month: string;
  payments: DailyPayment[];
  onClose: () => void;
}) {
  const { storeId } = useStore();
  const create = useCreateDailyPayment(storeId);
  const today = todayString();
  const [employeeId, setEmployeeId] = useState(workers.length === 1 ? workers[0].id : "");
  const [day, setDay] = useState(month >= currentMonth() ? today : `${month}-01`);
  const [amount, setAmount] = useState<number | undefined>(
    workers.length === 1 ? (workers[0].dailyRate ?? undefined) : undefined,
  );
  const [note, setNote] = useState("");
  const [paidFromCash, setPaidFromCash] = useState(false);

  const repeated = payments.some((p) => p.employeeId === employeeId && p.day === day);
  const valid = employeeId !== "" && day !== "" && day <= today && !!amount && amount > 0;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        create.mutate(
          { employeeId, day, amount: amount!, note: note.trim() || null, paidFromCash },
          {
            onSuccess: () => {
              toast.success("Diária lançada.");
              onClose();
            },
          },
        );
      }}
    >
      <FormField label="Quem trabalhou" htmlFor="daily-worker">
        <SelectField
          id="daily-worker"
          value={employeeId}
          onChange={(id) => {
            setEmployeeId(id);
            const rate = workers.find((w) => w.id === id)?.dailyRate;
            setAmount(rate ?? undefined);
          }}
          options={workers.map((w) => ({
            value: w.id,
            label: w.jobTitle ? `${w.name} (${w.jobTitle})` : w.name,
          }))}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Dia trabalhado"
          htmlFor="daily-day"
          error={day > today ? "O dia não pode ser no futuro." : undefined}
        >
          <Input
            id="daily-day"
            type="date"
            max={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </FormField>
        <FormField label="Valor pago" htmlFor="daily-amount">
          <MoneyInput id="daily-amount" value={amount} onChange={setAmount} />
        </FormField>
      </div>
      {repeated && (
        <p
          role="alert"
          className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          Já existe uma diária desta pessoa neste dia. Confira antes de lançar outra.
        </p>
      )}
      <FormField label="Observação (opcional)" htmlFor="daily-note">
        <Input
          id="daily-note"
          maxLength={200}
          placeholder="Ex.: meio período"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <Checkbox checked={paidFromCash} onCheckedChange={setPaidFromCash} className="mt-0.5" />
        <span>
          Paguei com dinheiro do caixa
          <span className="block text-xs text-muted-foreground">
            Lança a saída (sangria) no caixa aberto agora, para o fechamento bater.
          </span>
        </span>
      </label>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid || create.isPending}>
          {create.isPending ? "Salvando..." : "Lançar diária"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---- Diaristas -------------------------------------------------------------------------------

function WorkersDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { storeId, companyId } = useStore();
  const workers = useDailyWorkers(storeId, false, open);
  const [showRemoved, setShowRemoved] = useState(false);
  const removed = useDailyWorkers(storeId, true, open && showRemoved);
  const remove = useDeleteDailyWorker(storeId, companyId);
  const restore = useRestoreDailyWorker(storeId, companyId);
  // null = fechado; "new" = cadastrando
  const [editing, setEditing] = useState<DailyWorker | "new" | null>(null);
  const [removing, setRemoving] = useState<DailyWorker | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        setEditing(null);
        onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Diaristas da loja</DialogTitle>
          <DialogDescription>
            Quem recebe por dia. Não precisa ter acesso ao sistema, mas conta no limite de funcionários
            do plano.
          </DialogDescription>
        </DialogHeader>

        {editing ? (
          <WorkerForm
            key={editing === "new" ? "new" : editing.id}
            worker={editing === "new" ? null : editing}
            onDone={() => setEditing(null)}
          />
        ) : (
          <div className="space-y-3">
            <ActionButton onClick={() => setEditing("new")}>
              <PlusIcon /> Cadastrar diarista
            </ActionButton>
            <QueryBoundary query={workers}>
              {(list) =>
                list.length === 0 ? (
                  <EmptyState title="Nenhum diarista cadastrado" className="p-6" />
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {list.map((w) => (
                      <li key={w.id} className="flex items-center gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {w.name}
                            {w.jobTitle && (
                              <span className="ml-1.5 font-normal text-muted-foreground">
                                {w.jobTitle}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {w.dailyRate ? `Diária de ${formatMoney(w.dailyRate)}` : "Sem valor combinado"}
                            {!w.canEdit &&
                              (w.membershipId
                                ? " · tem acesso ao sistema: muda na Equipe"
                                : " · trabalha em mais de uma loja: muda na Equipe")}
                          </p>
                        </div>
                        {w.canEdit && (
                          <>
                            <ActionButton
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Editar ${w.name}`}
                              onClick={() => setEditing(w)}
                            >
                              <PencilIcon />
                            </ActionButton>
                            <ActionButton
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remover ${w.name}`}
                              onClick={() => setRemoving(w)}
                            >
                              <Trash2Icon />
                            </ActionButton>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )
              }
            </QueryBoundary>
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={showRemoved} onCheckedChange={setShowRemoved} />
              Mostrar os removidos
            </label>
            {showRemoved && (
              <QueryBoundary query={removed}>
                {(list) =>
                  list.length === 0 ? (
                    <EmptyState title="Nenhum diarista removido" className="p-6" />
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {list.map((w) => (
                        <li key={w.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                          <span className="min-w-0 flex-1 truncate font-medium">{w.name}</span>
                          <ActionButton
                            variant="outline"
                            size="sm"
                            disabled={restore.isPending}
                            onClick={() =>
                              restore.mutate(w.id, {
                                onSuccess: () => toast.success(`${w.name} voltou à equipe.`),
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
          </div>
        )}

        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(next) => !next && setRemoving(null)}
          title={`Remover ${removing?.name ?? ""} da equipe?`}
          description="As diárias já pagas continuam valendo. Dá para reativar em Mostrar os removidos."
          confirmLabel="Remover"
          destructive
          pending={remove.isPending}
          onConfirm={() =>
            removing &&
            remove.mutate(removing.id, {
              onSuccess: () => {
                toast.success("Diarista removido.");
                setRemoving(null);
              },
            })
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function WorkerForm({ worker, onDone }: { worker: DailyWorker | null; onDone: () => void }) {
  const { storeId, companyId } = useStore();
  const save = useSaveDailyWorker(storeId, companyId);
  const [name, setName] = useState(worker?.name ?? "");
  const [jobTitle, setJobTitle] = useState(worker?.jobTitle ?? "");
  const [dailyRate, setDailyRate] = useState<number | undefined>(worker?.dailyRate ?? undefined);
  const valid = isValidPersonName(name);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        save.mutate(
          {
            id: worker?.id,
            body: {
              name: name.trim(),
              jobTitle: jobTitle.trim() || null,
              dailyRate: dailyRate ?? null,
            },
          },
          {
            onSuccess: () => {
              toast.success(worker ? "Cadastro atualizado." : "Diarista cadastrado.");
              onDone();
            },
          },
        );
      }}
    >
      <FormField label="Nome" htmlFor="worker-name">
        <PersonNameInput
          id="worker-name"
          autoFocus
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </FormField>
      <FormField label="Função (opcional)" htmlFor="worker-job">
        <SuggestInput
          id="worker-job"
          maxLength={60}
          placeholder="Ex.: Ajudante"
          suggestions={JOB_TITLE_SUGGESTIONS}
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
        />
      </FormField>
      <FormField
        label="Valor combinado da diária (opcional)"
        htmlFor="worker-rate"
        hint="Já vem preenchido ao lançar a diária; dá para mudar na hora."
      >
        <MoneyInput id="worker-rate" value={dailyRate} onChange={setDailyRate} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Voltar
        </Button>
        <Button type="submit" disabled={!valid || save.isPending}>
          {save.isPending ? "Salvando..." : "Salvar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
