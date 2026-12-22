"use client";

import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { toast } from "sonner";
import { Money, PageHeader, QueryBoundary } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { MaskedInput, MoneyInput } from "@/components/app/inputs";
import { CustomerPicker, type PickedCustomer } from "@/components/app/pos/customer-picker";
import { ProductSearch } from "@/components/app/pos/product-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api/client";
import { useCreateQuote, useQuote, useUpdateQuote } from "@/lib/api/hooks/sales";
import type { Quote, SaveQuoteBody, StoreProduct } from "@/lib/api/types";
import { maskPhone, onlyDigits, roundMoney, todayString } from "@/lib/format";
import {
  DEFAULT_QUOTE_DAYS,
  dayFromToday,
  QUOTE_STATUS_LABEL,
  quoteCart,
  quoteDay,
  quoteDayError,
  quoteIsOpen,
} from "@/lib/quotes";
import { useAccess, useStore } from "@/lib/session/context";
import { cartReducer, cartSubtotal } from "../pdv/cart";
import { CartLines } from "../pdv/cart-lines";

/** Telefone digitado: vazio, ou DDD + 8 ou 9 dígitos. */
function phoneError(phone: string): string | null {
  const digits = onlyDigits(phone);
  return digits.length === 0 || digits.length === 10 || digits.length === 11
    ? null
    : "Telefone incompleto. Use DDD + número, ex.: (81) 99999-0000.";
}

/**
 * Montar ou alterar um orçamento: a mesma busca e o mesmo carrinho do PDV, mas salva em vez de
 * cobrar. Não baixa nem reserva estoque. Os preços são os de hoje (o backend lê do banco ao salvar).
 */
function QuoteEditor({ quote }: { quote?: Quote }) {
  const { storeId, companyId } = useStore();
  const { readOnly } = useAccess();
  const router = useRouter();
  const create = useCreateQuote(storeId);
  const update = useUpdateQuote(storeId);
  const saving = create.isPending || update.isPending;
  const searchRef = useRef<HTMLInputElement>(null);

  // Ao editar, o carrinho começa com os produtos do orçamento, já com os preços de hoje.
  const initial = useMemo(
    () => (quote ? quoteCart(quote, { promisedPrices: false }) : { lines: [], missing: [] }),
    [quote],
  );
  const [cart, dispatch] = useReducer(cartReducer, initial.lines);
  const [customer, setCustomer] = useState<PickedCustomer | null>(quote?.customer ?? null);
  const [contactName, setContactName] = useState(quote?.contactName ?? "");
  const [contactPhone, setContactPhone] = useState(maskPhone(quote?.contactPhone ?? ""));
  const [validUntil, setValidUntil] = useState(
    quote && !quote.expired ? quoteDay(quote.validUntil) : dayFromToday(DEFAULT_QUOTE_DAYS),
  );
  const [discount, setDiscount] = useState<number | undefined>(quote?.discount || undefined);
  const [note, setNote] = useState(quote?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const subtotal = cartSubtotal(cart);
  const discountValue = discount ?? 0;
  const total = roundMoney(subtotal - discountValue);
  const dayError = quoteDayError(validUntil);
  const phoneProblem = phoneError(contactPhone);
  const discountTooHigh = discountValue > subtotal;
  const invalid = cart.length === 0 || !!dayError || !!phoneProblem || discountTooHigh;

  const add = useCallback(
    (item: StoreProduct, asPack: boolean) => dispatch({ type: asPack ? "addPack" : "add", item }),
    [],
  );

  // F2 foca a busca, como no PDV.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "F2") return;
      e.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function save() {
    if (invalid || readOnly) return;
    setError(null);
    const body: SaveQuoteBody = {
      items: cart.map((l) => ({
        storeProductId: l.item.id,
        quantity: l.quantity,
        ...(l.packs ? { packs: l.packs } : {}),
      })),
      customerId: customer?.id,
      // Com cliente cadastrado, o nome e o telefone dele já valem.
      contactName: customer ? undefined : contactName.trim() || undefined,
      contactPhone: customer ? undefined : onlyDigits(contactPhone) || undefined,
      validUntil,
      discount: discountValue > 0 ? discountValue : undefined,
      note: note.trim() || undefined,
    };
    const handlers = {
      onSuccess: (saved: Quote) => {
        toast.success(quote ? "Orçamento alterado." : `Orçamento nº ${saved.number} salvo.`);
        router.push(`/loja/${storeId}/orcamentos/${saved.id}`);
      },
      onError: (e: Error) => setError(errorMessage(e)),
    };
    if (quote) update.mutate({ id: quote.id, body }, handlers);
    else create.mutate(body, handlers);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_26rem]">
      <section aria-label="Produtos">
        <ProductSearch
          storeId={storeId}
          onPick={(item) => add(item, false)}
          onPickPack={(item) => add(item, true)}
          inputRef={searchRef}
          disabled={readOnly}
        />
      </section>

      <aside
        aria-label="Orçamento"
        className="h-fit space-y-4 rounded-xl border bg-card p-4 lg:sticky lg:top-20"
      >
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">Produtos do orçamento</h2>
            {cart.length > 0 && (
              <Button variant="ghost" size="xs" onClick={() => dispatch({ type: "clear" })}>
                Limpar
              </Button>
            )}
          </div>
          {initial.missing.length > 0 && (
            <p className="mb-2 text-xs text-destructive">
              Saíram do orçamento, porque não estão mais à venda: {initial.missing.join(", ")}.
            </p>
          )}
          {cart.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum produto ainda. Busque e toque no produto para pôr no orçamento.
            </p>
          ) : (
            <CartLines cart={cart} dispatch={dispatch} limitStock={false} />
          )}
        </div>

        <div className="space-y-3 border-t pt-3">
          <FormField label="Cliente cadastrado">
            <CustomerPicker
              companyId={companyId}
              value={customer}
              onChange={setCustomer}
              disabled={readOnly}
            />
          </FormField>
          {!customer && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label="Nome de quem pediu (opcional)"
                htmlFor="quote-contact-name"
                hint="Para quem não tem cadastro."
              >
                <Input
                  id="quote-contact-name"
                  value={contactName}
                  maxLength={100}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </FormField>
              <FormField
                label="Telefone (opcional)"
                htmlFor="quote-contact-phone"
                error={phoneProblem ?? undefined}
              >
                <MaskedInput
                  id="quote-contact-phone"
                  mask={maskPhone}
                  inputMode="tel"
                  placeholder="(81) 99999-0000"
                  value={contactPhone}
                  aria-invalid={!!phoneProblem}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </FormField>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Válido até"
              htmlFor="quote-valid-until"
              error={dayError ?? undefined}
              hint={`Até essa data, o cliente paga o preço do orçamento. Padrão: ${DEFAULT_QUOTE_DAYS} dias.`}
            >
              <Input
                id="quote-valid-until"
                type="date"
                min={todayString()}
                value={validUntil}
                aria-invalid={!!dayError}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </FormField>
            <FormField
              label="Desconto (R$)"
              htmlFor="quote-discount"
              error={discountTooHigh ? "O desconto passa do valor dos produtos." : undefined}
            >
              <MoneyInput
                id="quote-discount"
                value={discount}
                onChange={setDiscount}
                aria-invalid={discountTooHigh}
              />
            </FormField>
          </div>
          <FormField label="Observação (opcional)" htmlFor="quote-note">
            <Textarea
              id="quote-note"
              rows={2}
              maxLength={500}
              placeholder="Ex.: entrega no sábado, gelada"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </FormField>
        </div>

        <div className="border-t pt-3">
          {discountValue > 0 && (
            <div className="flex items-baseline justify-between text-sm text-muted-foreground">
              <span>Produtos</span>
              <Money value={subtotal} />
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Total do orçamento</span>
            <Money value={total} className="text-2xl font-semibold" />
          </div>
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          <ActionButton
            size="lg"
            className="mt-3 h-12 w-full text-base"
            disabled={invalid || saving}
            onClick={save}
          >
            {saving ? "Salvando..." : quote ? "Salvar alterações" : "Salvar orçamento"}
          </ActionButton>
          <p className="mt-2 text-xs text-muted-foreground">
            O orçamento não baixa nem reserva o estoque. Os preços são os de hoje.
          </p>
        </div>
      </aside>
    </div>
  );
}

/** Novo orçamento (sem `quoteId`) ou alterar um aberto. */
export function QuoteEditorView({ quoteId }: { quoteId?: string }) {
  const { storeId } = useStore();
  const quote = useQuote(storeId, quoteId ?? null);
  const back = quoteId ? `/loja/${storeId}/orcamentos/${quoteId}` : `/loja/${storeId}/orcamentos`;

  return (
    <div>
      <Link
        href={back}
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeftIcon className="size-4" /> {quoteId ? "Voltar ao orçamento" : "Orçamentos"}
      </Link>
      <PageHeader
        title={
          quoteId
            ? `Alterar orçamento${quote.data ? ` nº ${quote.data.number}` : ""}`
            : "Novo orçamento"
        }
        description="Busque os produtos como no PDV. O orçamento guarda o preço de hoje até a data de validade."
        help="orcamentos-criar"
      />
      {quoteId ? (
        <QueryBoundary query={quote}>
          {(data) =>
            quoteIsOpen(data) ? (
              <QuoteEditor quote={data} />
            ) : (
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                Este orçamento está como &quot;{QUOTE_STATUS_LABEL[data.displayStatus]}&quot; e não
                pode ser alterado.
                {data.status === "REJECTED" && " Reabra o orçamento antes de alterar."}
              </p>
            )
          }
        </QueryBoundary>
      ) : (
        <QuoteEditor />
      )}
    </div>
  );
}
