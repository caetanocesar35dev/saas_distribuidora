import type { ReferralRules, RepresentativeReferral } from "@/lib/api/types";
import { formatDate } from "@/lib/format";

/**
 * Portal do representante (pedido do usuário, 2026-11-27): textos da situação de cada indicação e
 * da comissão, e a mensagem de divulgação. Regras no backend: `representative-portal.service.ts`.
 */

export type SituationTone = "info" | "success" | "warning" | "muted";

export interface Situation {
  label: string;
  /** Linha de baixo, menor (data do teste, plano). */
  detail: string | null;
  tone: SituationTone;
}

/** Situação da indicação vista pelo representante. */
export function referralSituation(ref: RepresentativeReferral, now = new Date()): Situation {
  if (ref.status === "CANCELED")
    return { label: "Cancelada", detail: "Não gera comissão", tone: "muted" };
  if (ref.status === "CONFIRMED")
    return {
      label: ref.via === "PURCHASE" ? "Comprou o sistema" : "Assinou",
      detail: ref.planName ? `Plano ${ref.planName}` : null,
      tone: "success",
    };
  if (ref.trialEndsAt) {
    return new Date(ref.trialEndsAt) > now
      ? { label: "Em teste grátis", detail: `Até ${formatDate(ref.trialEndsAt)}`, tone: "info" }
      : {
          label: "Teste acabou, ainda não pagou",
          detail: `Acabou em ${formatDate(ref.trialEndsAt)}`,
          tone: "warning",
        };
  }
  return { label: "Ainda não pagou", detail: null, tone: "warning" };
}

/** Situação da comissão da indicação (o valor aparece à parte). */
export function commissionSituation(ref: RepresentativeReferral): Situation {
  if (ref.status === "CANCELED") return { label: "—", detail: null, tone: "muted" };
  if (ref.status === "PENDING")
    return { label: "Quando pagar", detail: "A comissão vale no 1º pagamento", tone: "muted" };
  if (!ref.commissionInCents) return { label: "Sem comissão", detail: null, tone: "muted" };
  if (ref.commissionPaidAt)
    return { label: "Paga", detail: `Pix em ${formatDate(ref.commissionPaidAt)}`, tone: "success" };
  return { label: "A receber", detail: null, tone: "warning" };
}

/** Mensagem pronta para o representante mandar no WhatsApp. */
export function representativeMessage(link: string, code: string, rules: ReferralRules): string {
  return (
    "Conheça o Minha Distribuidora Online, sistema para distribuidora de bebidas controlar " +
    "vendas, caixa, estoque, fiado e vasilhames. Cadastre-se pelo link, teste de graça e ganhe " +
    `${rules.discountPercent}% de desconto nos ${rules.discountMonths} primeiros meses: ${link} ` +
    `(código ${code}).`
  );
}

/** A chave Pix foi trocada pelo representante há pouco (a plataforma confere antes de pagar). */
export function isRecentPixChange(changedAt: string | null, now = new Date(), days = 30): boolean {
  if (!changedAt) return false;
  return now.getTime() - new Date(changedAt).getTime() <= days * 86_400_000;
}
