"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { QueryBoundary } from "@/components/app/common";
import { ContactChannels } from "@/components/app/contact-channels";
import { ActionButton } from "@/components/app/guards";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { LEGAL_DEADLINES } from "@/content/legal";
import { usePlans } from "@/lib/api/hooks/admin";
import { useCancelMyPurchase, useRequestPurchase } from "@/lib/api/hooks/purchases";
import type { OrganizationPurchase, OrganizationSummary, Plan } from "@/lib/api/types";
import { formatCents, formatDate } from "@/lib/format";
import { planFit, planLimits } from "@/lib/plans";
import { purchasablePlans, purchaseOffer, purchaseWhatsappMessage } from "@/lib/purchase";
import { cn } from "@/lib/utils";

/**
 * Comprar o sistema em vez de assinar (decidido pelo usuário, 2026-11-27): pagamento único, para
 * sempre. Quem já comprou sobe de plano pagando só a diferença (preços de hoje). Enquanto o
 * pagamento pela internet não existe, o dono faz o pedido aqui, paga pelo WhatsApp e a plataforma
 * confirma. Só o responsável pela assinatura vê esta parte.
 */
export function PurchaseSection({
  org,
  purchase,
}: {
  org: OrganizationSummary;
  purchase: OrganizationPurchase;
}) {
  const plans = usePlans();
  const request = useRequestPurchase(org.id);
  const cancel = useCancelMyPurchase(org.id);
  const [chosen, setChosen] = useState<{ plan: Plan; amountInCents: number } | null>(null);
  /** "Li e aceito" os termos (decidido pelo usuário, 2026-12-18): sem ele, o pedido não sai. */
  const [accepted, setAccepted] = useState(false);
  const purchased = purchase.purchasedPlan;
  const pending = purchase.pending;

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-semibold">
          {purchased ? "Subir de plano pagando a diferença" : "Comprar o sistema (sem mensalidade)"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {purchased
            ? `Você comprou o plano ${purchased.name}: sem mensalidade, para sempre. Para crescer, pague só a diferença entre o preço de hoje do plano maior e o do seu.`
            : "Prefere não pagar mensalidade? Pague uma vez e use o plano para sempre. Se precisar crescer depois, paga só a diferença para o plano maior."}
        </p>
      </div>

      {pending && (
        <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          <p>
            <span className="font-medium">Pedido esperando pagamento:</span>{" "}
            {pending.fromPlan ? "subir para o plano" : "plano"} {pending.plan.name} por{" "}
            <span className="font-medium tabular-nums">{formatCents(pending.amountInCents)}</span>,
            feito em {formatDate(pending.createdAt)}.
          </p>
          <p className="text-muted-foreground">
            O pagamento pela internet ainda não está disponível: chame o suporte para combinar o
            pagamento. Assim que ele for confirmado, o plano passa a valer, sem mensalidade.
          </p>
          <ContactChannels
            message={purchaseWhatsappMessage(
              org.name,
              pending.plan.name,
              pending.amountInCents,
              pending.fromPlan !== null,
            )}
          />
          <ActionButton
            variant="outline"
            size="sm"
            allowWhenReadOnly
            disabled={cancel.isPending}
            onClick={() =>
              cancel.mutate(pending.id, {
                onSuccess: () => toast.success("Pedido cancelado."),
              })
            }
          >
            Cancelar pedido
          </ActionButton>
        </div>
      )}

      <QueryBoundary query={plans}>
        {(list) => {
          const offers = purchasablePlans(list);
          if (offers.length === 0) {
            return (
              <p className="text-sm text-muted-foreground">
                Nenhum plano está à venda para compra agora. Fale com o suporte.
              </p>
            );
          }
          return (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {offers.map((plan) => {
                const offer = purchaseOffer(plan, purchased);
                const isPurchased = purchased?.id === plan.id;
                const isPending = pending?.plan.id === plan.id;
                const blocked =
                  "problem" in offer ? (isPurchased ? null : offer.problem) : planFit(plan, org.usage);
                return (
                  <li
                    key={plan.id}
                    className={cn(
                      "flex flex-col rounded-xl border bg-card p-4",
                      isPurchased && "border-primary ring-1 ring-primary",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold">{plan.name}</p>
                      {isPurchased && <Badge>Comprado</Badge>}
                      {isPending && <Badge variant="outline">Pedido feito</Badge>}
                    </div>
                    {"amountInCents" in offer ? (
                      <p className="mt-1 text-lg font-semibold tabular-nums">
                        {formatCents(offer.amountInCents)}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {offer.isUpgrade
                            ? `diferença (preço do plano: ${formatCents(plan.purchasePriceInCents ?? 0)})`
                            : "pagamento único, para sempre"}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatCents(plan.purchasePriceInCents ?? 0)}
                      </p>
                    )}
                    <p className="mt-1 flex-1 text-sm text-muted-foreground">{planLimits(plan)}</p>
                    {!isPurchased && (
                      <div className="mt-3 space-y-1">
                        <ActionButton
                          variant="outline"
                          size="sm"
                          className="w-full"
                          allowWhenReadOnly
                          disabled={blocked !== null || request.isPending || !("amountInCents" in offer)}
                          onClick={() => {
                            if (!("amountInCents" in offer)) return;
                            // cada pedido pede o aceite de novo
                            setAccepted(false);
                            setChosen({ plan, amountInCents: offer.amountInCents });
                          }}
                        >
                          {purchased ? "Pagar a diferença" : "Quero comprar"}
                        </ActionButton>
                        {blocked && <p className="text-xs text-muted-foreground">{blocked}</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          );
        }}
      </QueryBoundary>

      {purchase.paid.length > 0 && (
        <div className="rounded-xl border bg-card p-4 text-sm">
          <p className="font-medium">Compras pagas</p>
          <ul className="mt-2 space-y-1 text-muted-foreground">
            {purchase.paid.map((p) => (
              <li key={p.id}>
                {p.paidAt ? formatDate(p.paidAt) : ""}:{" "}
                {p.fromPlan ? `de ${p.fromPlan.name} para ${p.plan.name}` : `plano ${p.plan.name}`},{" "}
                <span className="tabular-nums">{formatCents(p.amountInCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={chosen !== null}
        onOpenChange={(open) => !open && setChosen(null)}
        title={
          chosen
            ? purchased
              ? `Pedir para subir para o plano ${chosen.plan.name} por ${formatCents(chosen.amountInCents)}?`
              : `Pedir a compra do plano ${chosen.plan.name} por ${formatCents(chosen.amountInCents)}?`
            : ""
        }
        description={
          chosen
            ? `O pedido fica esperando o pagamento, que você combina pelo WhatsApp do suporte. Quando ele for confirmado, sua conta passa a ter o plano ${chosen.plan.name} (${planLimits(chosen.plan)}) para sempre, sem mensalidade.${pending ? " O pedido que estava esperando é cancelado." : ""}`
            : ""
        }
        confirmLabel="Fazer o pedido"
        pending={request.isPending}
        confirmDisabled={!accepted}
        onConfirm={() =>
          chosen &&
          accepted &&
          request.mutate(
            { planId: chosen.plan.id, acceptTerms: true },
            {
              onSuccess: () => {
                toast.success("Pedido feito. Chame o suporte para combinar o pagamento.");
                setChosen(null);
              },
            },
          )
        }
      >
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Você pode desistir em até {LEGAL_DEADLINES.purchaseWithdrawalDays} dias da confirmação
            do pagamento e receber o valor inteiro de volta. Mensalidades já pagas não são
            descontadas, e não existe troca para um plano menor.
          </p>
          <label className="flex cursor-pointer items-start gap-2">
            <Checkbox
              className="mt-0.5"
              checked={accepted}
              onCheckedChange={(checked) => setAccepted(checked === true)}
            />
            <span>
              Li e aceito os{" "}
              <Link href="/termos#compra" target="_blank" className="text-primary underline">
                Termos de uso
              </Link>
              , inclusive as regras da compra do sistema.
            </span>
          </label>
        </div>
      </ConfirmDialog>
    </section>
  );
}
