import type { SupplierBody } from "@/lib/api/types";
import { isValidCnpj, isValidPhone, normalizeCnpj, onlyDigits } from "@/lib/format";

/** O que está digitado no diálogo do fornecedor (com máscara). */
export interface SupplierDraft {
  name: string;
  cnpj: string;
  phone: string;
  contactName: string;
  notes: string;
}

/** Problemas que impedem salvar, por campo. Vazio = pode salvar. */
export function supplierProblems(
  draft: SupplierDraft,
): Partial<Record<keyof SupplierDraft, string>> {
  const problems: Partial<Record<keyof SupplierDraft, string>> = {};
  if (draft.name.trim() === "") problems.name = "Informe o nome do fornecedor.";
  if (draft.cnpj.trim() !== "" && !isValidCnpj(draft.cnpj)) problems.cnpj = "CNPJ inválido.";
  if (draft.phone.trim() !== "" && !isValidPhone(onlyDigits(draft.phone)))
    problems.phone = "Telefone inválido. Use DDD e número, ex.: (81) 3333-4444.";
  return problems;
}

/**
 * Corpo da API. Novo: só manda o que foi preenchido. Edição: manda tudo, e o campo vazio vai como
 * texto vazio, que apaga o que estava salvo.
 */
export function supplierBody(draft: SupplierDraft, editing: boolean): SupplierBody {
  const optional = (value: string) => (value || editing ? value : undefined);
  return {
    name: draft.name.trim(),
    cnpj: optional(draft.cnpj.trim() ? normalizeCnpj(draft.cnpj) : ""),
    phone: optional(onlyDigits(draft.phone)),
    contactName: optional(draft.contactName.trim()),
    notes: optional(draft.notes.trim()),
  };
}
