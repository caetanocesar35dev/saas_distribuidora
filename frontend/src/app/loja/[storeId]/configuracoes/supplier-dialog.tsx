"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCnpjAutofill } from "@/hooks/use-cnpj-autofill";
import { errorMessage } from "@/lib/api/client";
import { useRestoreSupplier, useSaveSupplier } from "@/lib/api/hooks/bottles";
import { extractRestorableId } from "@/lib/api/hooks/catalog";
import type { Supplier } from "@/lib/api/types";
import { formatCnpj, formatPhone, maskCnpj, maskPhone } from "@/lib/format";
import { supplierBody, supplierProblems, type SupplierDraft } from "./supplier-form";

type Field = "name" | "phone";

const CNPJ_HINTS = {
  idle: "Opcional. Ao completar um CNPJ válido, buscamos o nome e o telefone.",
  "not-found": "CNPJ não encontrado na consulta pública. Preencha o resto à mão.",
  unavailable: "Não foi possível consultar o CNPJ agora. Preencha o resto à mão.",
};

/**
 * Cadastro completo do fornecedor (decidido pelo usuário, 2026-12-18): nome obrigatório; CNPJ,
 * telefone/WhatsApp, contato e observação opcionais. O CNPJ completo consulta os dados públicos e
 * sugere o nome e o telefone, sem apagar o que foi digitado.
 */
export function SupplierDialog({
  companyId,
  supplier,
  onClose,
}: {
  companyId: string;
  /** null = novo fornecedor. */
  supplier: Supplier | null;
  onClose: () => void;
}) {
  const save = useSaveSupplier(companyId);
  const restore = useRestoreSupplier(companyId);
  const [draft, setDraft] = useState<SupplierDraft>(() => ({
    name: supplier?.name ?? "",
    cnpj: supplier?.cnpj ? formatCnpj(supplier.cnpj) : "",
    phone: supplier?.phone ? formatPhone(supplier.phone) : "",
    contactName: supplier?.contactName ?? "",
    notes: supplier?.notes ?? "",
  }));
  // A consulta do CNPJ termina depois: lê o valor atual pelo ref, não o da renderização antiga.
  const latest = useRef(draft);
  const [error, setError] = useState<string | null>(null);
  const [restorableId, setRestorableId] = useState<string | null>(null);
  const set = (patch: Partial<SupplierDraft>) => {
    latest.current = { ...latest.current, ...patch };
    setDraft(latest.current);
  };

  const cnpjLookup = useCnpjAutofill<Field>({
    get: (name) => latest.current[name],
    set: (name, value) => set({ [name]: value }),
    pick: (data) => ({ name: data.nomeFantasia ?? data.razaoSocial, phone: data.phone }),
    hints: CNPJ_HINTS,
  });
  const problems = supplierProblems(draft);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? `Editar ${supplier.name}` : "Novo fornecedor"}</DialogTitle>
          <DialogDescription>
            Só o nome é obrigatório. O fornecedor não tem acesso ao sistema: o cadastro serve para
            anotar com quem a loja troca cascos e como falar com ele.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (Object.keys(problems).length > 0) return;
            setError(null);
            setRestorableId(null);
            save.mutate(
              { id: supplier?.id, ...supplierBody(draft, supplier !== null) },
              {
                onSuccess: () => {
                  toast.success(supplier ? "Fornecedor atualizado." : "Fornecedor cadastrado.");
                  onClose();
                },
                onError: (err) => {
                  const message = errorMessage(err);
                  setError(message);
                  setRestorableId(extractRestorableId(message));
                },
              },
            );
          }}
        >
          <FormField
            label="CNPJ (opcional)"
            htmlFor="supplier-cnpj"
            error={draft.cnpj ? problems.cnpj : undefined}
            hint={<span aria-live="polite">{cnpjLookup.hint}</span>}
          >
            <Input
              id="supplier-cnpj"
              inputMode="text"
              autoComplete="off"
              value={draft.cnpj}
              onChange={(e) => {
                const value = maskCnpj(e.target.value);
                set({ cnpj: value });
                cnpjLookup.onCnpjChange(value);
              }}
            />
          </FormField>
          <FormField
            label="Nome"
            htmlFor="supplier-name"
            error={problems.name && draft.name !== "" ? problems.name : undefined}
          >
            <Input
              id="supplier-name"
              placeholder="Ex.: Ambev"
              maxLength={80}
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
              autoFocus={supplier === null}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Telefone ou WhatsApp (opcional)"
              htmlFor="supplier-phone"
              error={draft.phone ? problems.phone : undefined}
            >
              <Input
                id="supplier-phone"
                inputMode="tel"
                placeholder="(81) 99999-0000"
                value={draft.phone}
                onChange={(e) => set({ phone: maskPhone(e.target.value) })}
              />
            </FormField>
            <FormField label="Contato (opcional)" htmlFor="supplier-contact">
              <Input
                id="supplier-contact"
                placeholder="Nome do vendedor ou representante"
                maxLength={80}
                value={draft.contactName}
                onChange={(e) => set({ contactName: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Observação (opcional)" htmlFor="supplier-notes">
            <Textarea
              id="supplier-notes"
              rows={2}
              maxLength={500}
              placeholder="Ex.: entrega às terças; pedido mínimo de 50 caixas."
              value={draft.notes}
              onChange={(e) => set({ notes: e.target.value })}
            />
          </FormField>

          {error && (
            <div
              role="alert"
              className="space-y-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <p>{error}</p>
              {restorableId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate(restorableId, {
                      onSuccess: (s) => {
                        toast.success(`Fornecedor ${s.name} reativado.`);
                        onClose();
                      },
                    })
                  }
                >
                  Reativar o fornecedor excluído
                </Button>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={Object.keys(problems).length > 0 || save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
