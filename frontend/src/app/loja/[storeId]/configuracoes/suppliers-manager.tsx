"use client";

import { PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState, QueryBoundary } from "@/components/app/common";
import { HistoryButton } from "@/components/app/history-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useDeleteSupplier, useRestoreSupplier, useSuppliers } from "@/lib/api/hooks/bottles";
import type { Supplier } from "@/lib/api/types";
import { formatCnpj, formatPhone } from "@/lib/format";
import { SupplierDialog } from "./supplier-dialog";

/**
 * Fornecedores da empresa: escolhidos no envio e no recebimento de vasilhames. Cadastro completo
 * (nome, CNPJ, telefone, contato e observação) no diálogo; excluir e reativar aqui.
 */
export function SuppliersManager({ companyId }: { companyId: string }) {
  const [showDeleted, setShowDeleted] = useState(false);
  const suppliers = useSuppliers(companyId, showDeleted);
  const remove = useDeleteSupplier(companyId);
  const restore = useRestoreSupplier(companyId);
  /** undefined = fechado; null = novo. */
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Supplier | null>(null);

  return (
    <div className="grid gap-4">
      {!showDeleted && (
        <div>
          <Button type="button" onClick={() => setEditing(null)}>
            <PlusIcon /> Novo fornecedor
          </Button>
        </div>
      )}

      <QueryBoundary query={suppliers}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title={showDeleted ? "Nenhum fornecedor excluído" : "Nenhum fornecedor cadastrado"}
            />
          ) : (
            <ul className="divide-y rounded-lg border">
              {list.map((supplier) => (
                <li key={supplier.id} className="flex items-center gap-1 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{supplier.name}</p>
                    <SupplierDetails supplier={supplier} />
                  </div>
                  {showDeleted ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={restore.isPending}
                      onClick={() =>
                        restore.mutate(supplier.id, {
                          onSuccess: (s) => toast.success(`Fornecedor ${s.name} reativado.`),
                        })
                      }
                    >
                      <RotateCcwIcon /> Reativar
                    </Button>
                  ) : (
                    <>
                      <HistoryButton
                        size="xs"
                        label=""
                        target={{
                          scope: "company",
                          scopeId: companyId,
                          entity: "suppliers",
                          id: supplier.id,
                        }}
                        title={`Histórico de ${supplier.name}`}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar ${supplier.name}`}
                        onClick={() => setEditing(supplier)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Excluir ${supplier.name}`}
                        onClick={() => setDeleting(supplier)}
                      >
                        <Trash2Icon />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </QueryBoundary>

      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox
          checked={showDeleted}
          onCheckedChange={(checked) => {
            setShowDeleted(checked);
          }}
        />
        Mostrar só os excluídos
      </label>

      {editing !== undefined && (
        <SupplierDialog
          key={editing?.id ?? "novo"}
          companyId={companyId}
          supplier={editing}
          onClose={() => setEditing(undefined)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Excluir o fornecedor ${deleting?.name ?? ""}?`}
        description="Ele deixa de aparecer no envio e no recebimento de vasilhames. As movimentações já feitas continuam com ele. Para trazê-lo de volta, marque Mostrar só os excluídos e clique em Reativar."
        confirmLabel="Excluir fornecedor"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => toast.success("Fornecedor excluído."),
            onSettled: () => setDeleting(null),
          })
        }
      />
    </div>
  );
}

/** CNPJ, telefone, contato e observação, quando houver. */
function SupplierDetails({ supplier }: { supplier: Supplier }) {
  const parts = [
    supplier.cnpj && `CNPJ ${formatCnpj(supplier.cnpj)}`,
    supplier.phone && formatPhone(supplier.phone),
    supplier.contactName && `Contato: ${supplier.contactName}`,
  ].filter(Boolean);
  if (parts.length === 0 && !supplier.notes) return null;
  return (
    <div className="text-xs text-muted-foreground">
      {parts.length > 0 && <p className="truncate">{parts.join(" · ")}</p>}
      {supplier.notes && <p className="line-clamp-2">{supplier.notes}</p>}
    </div>
  );
}
