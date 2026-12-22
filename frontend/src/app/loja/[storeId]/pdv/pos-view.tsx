"use client";

import { CheckCircle2Icon, FileTextIcon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { toast } from "sonner";
import { Money, PageHeader } from "@/components/app/common";
import { FormField } from "@/components/app/form";
import { ActionButton } from "@/components/app/guards";
import { LinkButton } from "@/components/app/link-button";
import { CheckoutDialog, type CheckoutPayload } from "@/components/app/pos/checkout-dialog";
import { ReceiptButtons } from "@/components/app/receipt-actions";
import { ProductSearch } from "@/components/app/pos/product-search";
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
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api/client";
import { useCurrentCash } from "@/lib/api/hooks/cash";
import { useAutoPrint } from "@/lib/api/hooks/receipt";
import { useCreateLateSale, useCreateSale, useQuote } from "@/lib/api/hooks/sales";
import type { CreateSaleBody, Quote, Sale, StoreProduct } from "@/lib/api/types";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  roundMoney,
  fromDatetimeLocal,
  PAYMENT_METHOD_LABEL,
  saleBottleSummary,
  toDatetimeLocal,
} from "@/lib/format";
import { QUOTE_STATUS_LABEL, quoteCart, quotePriceChanges } from "@/lib/quotes";
import { lateSaleDateError } from "@/lib/late-sale";
import { saleReceipt, type ReceiptStore } from "@/lib/receipt";
import { useAccess, useStore } from "@/lib/session/context";
import { cartBottles, cartReducer, cartSubtotal, lineUnits, packSizeOf } from "./cart";
import { CartLines } from "./cart-lines";

/**
 * Sem caixa aberto, o PDV não bloqueia mais (decisão do usuário): a primeira venda abre o caixa
 * sozinha, com o troco inicial igual ao saldo do último fechamento. Só avisa.
 */
function CashAutoOpenNote() {
  return (
    <p className="mb-4 flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
      <ShoppingCartIcon className="size-4 shrink-0" />O caixa está fechado: ele abre sozinho na
      primeira venda, com o saldo do último fechamento.
    </p>
  );
}

/**
 * Aviso do orçamento que está virando venda: número, validade e, se venceu, os preços que mudaram
 * (a venda sai com os de hoje). Produto que saiu de venda não entra no carrinho.
 */
function QuoteNote({ quote, missing }: { quote: Quote; missing: string[] }) {
  const { storeId } = useStore();
  const changes = quote.expired ? quotePriceChanges(quote) : [];
  return (
    <div className="mb-4 space-y-1 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
      <p className="flex flex-wrap items-center gap-x-2 font-medium">
        <FileTextIcon className="size-4 shrink-0" />
        Transformando em venda o{" "}
        <Link href={`/loja/${storeId}/orcamentos/${quote.id}`} className="text-primary underline">
          orçamento nº {quote.number}
        </Link>
      </p>
      {quote.expired ? (
        <p className="text-amber-700 dark:text-amber-400">
          O orçamento venceu em {formatDate(quote.validUntil)}: a venda sai com os preços de hoje.
          {changes.length > 0 &&
            " Mudaram: " +
              changes
                .map((c) => `${c.name} (${formatMoney(c.promised)} → ${formatMoney(c.current)})`)
                .join(", ") +
              "."}
        </p>
      ) : (
        <p className="text-muted-foreground">
          Os produtos do orçamento saem com o preço dele (vale até {formatDate(quote.validUntil)}).
          Dá para tirar, pôr ou mudar a quantidade antes de finalizar.
        </p>
      )}
      {missing.length > 0 && (
        <p className="text-destructive">
          Fora do carrinho, porque não estão mais à venda: {missing.join(", ")}.
        </p>
      )}
    </div>
  );
}

/** O orçamento do endereço não pode virar venda (não achou, já virou venda ou foi recusado). */
function QuoteProblem({
  quoteId,
  quote,
  error,
}: {
  quoteId: string;
  quote: Quote | undefined;
  error: boolean;
}) {
  const { storeId } = useStore();
  if (!quote && !error)
    return <p className="mb-4 text-sm text-muted-foreground">Carregando o orçamento...</p>;
  return (
    <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {quote ? (
        <>
          {`O orçamento nº ${quote.number} está como "${QUOTE_STATUS_LABEL[quote.displayStatus]}" e não pode virar venda. `}
          <Link href={`/loja/${storeId}/orcamentos/${quoteId}`} className="underline">
            Ver o orçamento
          </Link>
        </>
      ) : (
        "Orçamento não encontrado nesta loja."
      )}
    </p>
  );
}

/** Venda concluída, com o dinheiro entregue pelo cliente (só para o troco do comprovante). */
interface DoneSale {
  sale: Sale;
  received?: number;
}

function SaleDoneDialog({
  sale,
  received,
  late,
  onClose,
}: DoneSale & {
  late: boolean;
  onClose: () => void;
}) {
  const { storeId } = useStore();
  const build = (store: ReceiptStore) => saleReceipt(sale, store, { received });
  // Venda antiga foi feita em outro dia: não imprime sozinha.
  useAutoPrint(late ? null : sale.id, build);
  const change =
    sale.paymentMethod === "MONEY" && received !== undefined
      ? roundMoney(received - sale.total)
      : 0;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2Icon className="size-7" />
          </div>
          <DialogTitle className="text-center text-lg">
            {late ? "Venda antiga lançada" : "Venda concluída"}
          </DialogTitle>
          <DialogDescription className="text-center">
            {PAYMENT_METHOD_LABEL[sale.paymentMethod]}
            {sale.customer && ` · ${sale.customer.name}`}
            {late && ` · venda de ${formatDateTime(sale.createdAt)}`}
          </DialogDescription>
        </DialogHeader>
        <p className="text-center text-3xl font-semibold tabular-nums">
          <Money value={sale.total} />
        </p>
        {change > 0 && (
          <p className="text-center text-sm">
            Troco: <Money value={change} className="font-semibold" />
          </p>
        )}
        <ReceiptButtons build={build} phone={sale.customer?.phone} />
        {sale.bottleMovements.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm">
            {sale.bottleMovements.map((m) => (
              <li key={m.id} className="flex justify-between gap-3">
                <span>{m.bottleType.name}</span>
                <span className="tabular-nums">{saleBottleSummary(m)}</span>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <LinkButton variant="outline" href={`/loja/${storeId}/vendas/${sale.id}`}>
            Ver venda
          </LinkButton>
          <Button autoFocus onClick={onClose}>
            {late ? "Lançar outra" : "Nova venda"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * PDV. Com `late`, vira "Lançar venda antiga" (só gerente e dono): a mesma venda, com a data e
 * hora em que aconteceu (ex.: a internet caiu e a venda foi anotada no papel). O estoque baixa
 * agora e o dinheiro entra no caixa aberto agora.
 */
export function PosView({ late = false, quoteId }: { late?: boolean; quoteId?: string }) {
  const { storeId, companyId } = useStore();
  const router = useRouter();
  const { readOnly } = useAccess();
  const cash = useCurrentCash(storeId);
  const createNow = useCreateSale(storeId);
  const createLate = useCreateLateSale(storeId);
  const createSale = late ? createLate : createNow;
  const [soldAt, setSoldAt] = useState("");
  const soldAtError = late ? lateSaleDateError(soldAt) : null;

  const [cart, dispatch] = useReducer(cartReducer, []);
  const [checkout, setCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [done, setDone] = useState<DoneSale | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Orçamento que vira venda (`?orcamento=`): o carrinho já vem com os produtos, o cliente e o
  // desconto dele. Carrega uma vez só por orçamento (`handledQuoteId`): depois da venda, os dados
  // ainda em cache não enchem o carrinho de novo.
  const quote = useQuote(storeId, quoteId ?? null);
  const [loadedQuote, setLoadedQuote] = useState<{ quote: Quote; missing: string[] } | null>(null);
  const [handledQuoteId, setHandledQuoteId] = useState<string | null>(null);
  if (quote.data && quote.data.status === "OPEN" && quote.data.id !== handledQuoteId) {
    const { lines, missing } = quoteCart(quote.data, { promisedPrices: !quote.data.expired });
    setHandledQuoteId(quote.data.id);
    dispatch({ type: "load", lines });
    setLoadedQuote({ quote: quote.data, missing });
  }
  const activeQuote = loadedQuote?.quote ?? null;

  const subtotal = cartSubtotal(cart);
  const bottles = useMemo(() => cartBottles(cart), [cart]);
  const cashOpen = !!cash.data;
  const blocked = readOnly;

  /** Adiciona 1 unidade ou 1 fardo (venda em lote), conferindo o estoque em unidades. */
  const addToCart = useCallback(
    (item: StoreProduct, asPack: boolean) => {
      const line = cart.find((l) => l.item.id === item.id);
      const inCart = line ? lineUnits(line) : 0;
      const adding = asPack ? packSizeOf(item) : 1;
      // Mensagem curta (pedido do usuário); o estoque disponível aparece no cartão do produto.
      if (inCart + adding > item.stock) {
        toast.error("Estoque insuficiente");
        return;
      }
      dispatch({ type: asPack ? "addPack" : "add", item });
    },
    [cart],
  );
  const addItem = useCallback((item: StoreProduct) => addToCart(item, false), [addToCart]);
  const addPack = useCallback((item: StoreProduct) => addToCart(item, true), [addToCart]);

  const openCheckout = useCallback(() => {
    if (cart.length === 0 || blocked || soldAtError) return;
    setCheckoutError(null);
    setCheckout(true);
  }, [cart.length, blocked, soldAtError]);

  // Atalhos: F2 foca a busca, F9 finaliza a venda.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        openCheckout();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCheckout]);

  function submit(payload: CheckoutPayload) {
    setCheckoutError(null);
    const body: CreateSaleBody = {
      paymentMethod: payload.paymentMethod,
      channelId: payload.channelId,
      customerId: payload.customerId,
      discount: payload.discount > 0 ? payload.discount : undefined,
      items: cart.map((l) => ({
        storeProductId: l.item.id,
        quantity: l.quantity,
        ...(l.packs ? { packs: l.packs } : {}),
      })),
      bottleReturns: payload.bottleReturns.length > 0 ? payload.bottleReturns : undefined,
      bottlePurchases: payload.bottlePurchases.length > 0 ? payload.bottlePurchases : undefined,
      allowOverCreditLimit: payload.allowOverCreditLimit,
      managerApproval: payload.managerApproval,
      quoteId: activeQuote?.id,
    };
    const handlers = {
      onSuccess: (sale: Sale) => {
        setCheckout(false);
        dispatch({ type: "clear" });
        setDone({ sale, received: payload.received });
        // A próxima venda é normal: tira o orçamento do endereço.
        if (activeQuote) {
          setLoadedQuote(null);
          router.replace(`/loja/${storeId}/pdv`);
        }
      },
      // Estoque insuficiente, caixa fechado... a mensagem do backend aparece e o carrinho fica.
      onError: (error: Error) => setCheckoutError(errorMessage(error)),
    };
    const lateDate = fromDatetimeLocal(soldAt);
    if (late && lateDate) createLate.mutate({ ...body, soldAt: lateDate }, handlers);
    else createNow.mutate(body, handlers);
  }

  return (
    <div>
      {late ? (
        <PageHeader
          title="Lançar venda antiga"
          description="Para vendas que aconteceram sem o sistema (internet caiu, venda anotada no papel). O estoque baixa agora e o dinheiro entra no caixa aberto agora."
          help="vendas-lancar-antiga"
        />
      ) : (
        <PageHeader
          title="Vender"
          description="Passe o leitor de código de barras ou busque o produto. F2 busca, F9 finaliza."
          help="vendas-vender"
        />
      )}

      {late && (
        <div className="mb-4 max-w-sm">
          <FormField
            label="Data e hora em que a venda aconteceu"
            htmlFor="late-sold-at"
            error={soldAt ? (soldAtError ?? undefined) : undefined}
            hint="A venda aparece nos relatórios nesse dia. Pode ser qualquer data passada."
          >
            <Input
              id="late-sold-at"
              type="datetime-local"
              value={soldAt}
              max={toDatetimeLocal(new Date().toISOString())}
              onChange={(e) => setSoldAt(e.target.value)}
              aria-invalid={!!soldAt && !!soldAtError}
            />
          </FormField>
        </div>
      )}

      {quoteId && !activeQuote && !done && (
        <QuoteProblem quoteId={quoteId} quote={quote.data} error={quote.isError} />
      )}
      {activeQuote && <QuoteNote quote={activeQuote} missing={loadedQuote?.missing ?? []} />}

      {cash.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          {!cashOpen && <CashAutoOpenNote />}
          <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
            <section aria-label="Produtos">
              <ProductSearch
                storeId={storeId}
                onPick={addItem}
                onPickPack={addPack}
                inputRef={searchRef}
                disabled={readOnly}
              />
            </section>

            <aside
              aria-label="Carrinho"
              className="h-fit rounded-xl border bg-card p-4 lg:sticky lg:top-20"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Carrinho</h2>
                {cart.length > 0 && (
                  <Button variant="ghost" size="xs" onClick={() => dispatch({ type: "clear" })}>
                    Limpar
                  </Button>
                )}
              </div>

              {cart.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum item ainda. Passe o leitor ou toque num produto.
                </p>
              ) : (
                <CartLines cart={cart} dispatch={dispatch} />
              )}

              <div className="mt-3 border-t pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted-foreground">Subtotal</span>
                  <Money value={subtotal} className="text-2xl font-semibold" />
                </div>
                <ActionButton
                  size="lg"
                  className="mt-3 h-12 w-full text-base"
                  disabled={cart.length === 0 || !!soldAtError}
                  onClick={openCheckout}
                >
                  {late ? "Lançar venda (F9)" : "Finalizar venda (F9)"}
                </ActionButton>
                {late && soldAtError && cart.length > 0 && (
                  <p className="mt-2 text-xs text-destructive">{soldAtError}</p>
                )}
                {readOnly && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Sistema somente para consulta: não é possível vender agora.
                  </p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}

      {checkout && (
        <CheckoutDialog
          companyId={companyId}
          title={late ? "Lançar venda antiga" : "Finalizar venda"}
          subtotal={subtotal}
          bottleLines={bottles}
          initialCustomer={activeQuote?.customer ?? null}
          initialDiscount={activeQuote?.discount || undefined}
          pending={createSale.isPending}
          error={checkoutError}
          onSubmit={submit}
          onClose={() => setCheckout(false)}
        />
      )}
      {done && (
        <SaleDoneDialog
          sale={done.sale}
          received={done.received}
          late={late}
          onClose={() => {
            setDone(null);
            searchRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
