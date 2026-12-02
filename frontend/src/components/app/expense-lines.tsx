"use client";

import { PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, Money, QueryBoundary } from "@/components/app/common";
import { ExpenseDialog } from "@/components/app/expense-dialog";
import { ActionButton } from "@/components/app/guards";
import { HistoryButton } from "@/components/app/history-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  useDeleteExpense,
  useRestoreExpense,
  useSetExpenseValue,
} from "@/lib/api/hooks/expenses";
import type { DeletedExpense, ExpenseLine } from "@/lib/api/types";
import { formatPercent, valueOrigin } from "@/lib/expenses";
import { formatDate, formatMoney } from "@/lib/format";
import { formatMonth } from "@/lib/months";
import type { UseQueryResult } from "@tanstack/react-query";

/**
 * Despesas de um mês (contas da loja ou custos de um funcionário): mudar o valor, encerrar, excluir
 * e ver o histórico.
 */
export function ExpenseLines({
  companyId,
  month,
  lines,
}: {
  companyId: string;
  month: string;
  lines: ExpenseLine[];
}) {
  const setValue = useSetExpenseValue(companyId);
  const remove = useDeleteExpense(companyId);
  const [editing, setEditing] = useState<ExpenseLine | null>(null);
  const [ending, setEnding] = useState<ExpenseLine | null>(null);
  const [deleting, setDeleting] = useState<ExpenseLine | null>(null);

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {lines.map((line) => (
          <li key={line.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <div className="min-w-32 flex-1">
              <p className="text-sm font-medium">
                {line.name}
                {line.percent !== null && (
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    {formatPercent(line.percent)} do salário
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">{valueOrigin(line, month)}</p>
            </div>
            <Money value={line.amount} className="text-sm font-medium" />
            <div className="flex items-center gap-1">
              <ActionButton
                variant="ghost"
                size="icon-sm"
                aria-label={`Mudar o valor de ${line.name}`}
                title="Mudar o valor"
                onClick={() => setEditing(line)}
              >
                <PencilIcon />
              </ActionButton>
              <HistoryButton
                size="xs"
                label=""
                target={{
                  scope: "company",
                  scopeId: companyId,
                  entity: "expense-values",
                  id: line.valueId,
                }}
                title={`Histórico de ${line.name}`}
              />
              {!line.ended && (
                <ActionButton
                  variant="ghost"
                  size="sm"
                  aria-label={`Encerrar ${line.name}`}
                  title="Deixa de contar deste mês em diante"
                  onClick={() => setEnding(line)}
                >
                  Encerrar
                </ActionButton>
              )}
              <ActionButton
                variant="ghost"
                size="icon-sm"
                aria-label={`Excluir ${line.name}`}
                title="Excluir de todos os meses"
                onClick={() => setDeleting(line)}
              >
                <Trash2Icon />
              </ActionButton>
            </div>
          </li>
        ))}
      </ul>

      <ExpenseDialog
        target={editing ? { kind: editing.kind, line: editing } : null}
        month={month}
        pending={setValue.isPending}
        onClose={() => setEditing(null)}
        onSubmit={({ month: valueMonth, amount, percent, onlyThisMonth }) =>
          editing &&
          setValue.mutate(
            {
              id: editing.id,
              body: { month: valueMonth, amount, percent, onlyThisMonth },
            },
            {
              onSuccess: () => {
                toast.success("Valor atualizado.");
                setEditing(null);
              },
            },
          )
        }
      />
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(open) => !open && setEnding(null)}
        title={`Encerrar ${ending?.name ?? ""}?`}
        description={`Deixa de contar de ${formatMonth(month)} em diante. Os meses anteriores não mudam.`}
        confirmLabel="Encerrar"
        pending={setValue.isPending}
        onConfirm={() =>
          ending &&
          setValue.mutate(
            { id: ending.id, body: { month, amount: 0 } },
            {
              onSuccess: () => {
                toast.success("Despesa encerrada.");
                setEnding(null);
              },
            },
          )
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Excluir ${deleting?.name ?? ""} de todos os meses?`}
        description="Use só se foi lançada por engano: o resultado dos meses passados também muda. Para parar de contar daqui para a frente, use Encerrar. Dá para reativar em Mostrar as excluídas."
        confirmLabel="Excluir de todos os meses"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success("Despesa excluída.");
              setDeleting(null);
            },
          })
        }
      />
    </>
  );
}

/** "Mostrar as excluídas", com Reativar. */
export function DeletedExpenses({
  companyId,
  show,
  onShowChange,
  query,
}: {
  companyId: string;
  show: boolean;
  onShowChange: (show: boolean) => void;
  query: UseQueryResult<DeletedExpense[]>;
}) {
  const restore = useRestoreExpense(companyId);
  return (
    <div className="space-y-2">
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={show} onCheckedChange={onShowChange} />
        Mostrar as excluídas
      </label>
      {show && (
        <QueryBoundary query={query}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState title="Nenhuma despesa excluída" className="p-6" />
            ) : (
              <ul className="divide-y rounded-lg border">
                {list.map((expense) => (
                  <li key={expense.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{expense.name}</span>{" "}
                      <span className="text-muted-foreground">
                        {expense.percent !== null
                          ? `${formatPercent(expense.percent)} do salário`
                          : formatMoney(expense.amount)}
                        , excluída em {formatDate(expense.deletedAt)}
                      </span>
                    </span>
                    <ActionButton
                      variant="outline"
                      size="sm"
                      disabled={restore.isPending}
                      onClick={() =>
                        restore.mutate(expense.id, {
                          onSuccess: () => toast.success("Despesa reativada."),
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
  );
}
