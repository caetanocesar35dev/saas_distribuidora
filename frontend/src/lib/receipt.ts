import type {
  CashMovement,
  CashRegister,
  Company,
  CustomerPayment,
  PaymentSummaryLine,
  Quote,
  Sale,
  Store,
} from "@/lib/api/types";
import {
  formatAddress,
  formatCnpj,
  formatDate,
  formatDateTime,
  formatInt,
  formatItemQuantity,
  formatMoney,
  formatPhone,
  onlyDigits,
  PAYMENT_METHOD_LABEL,
  packLabel,
  roundMoney,
} from "@/lib/format";
import { itemTotal } from "@/lib/pack-pricing";

/**
 * Comprovante NÃO fiscal (venda, pagamento de fiado e fechamento de caixa), para a impressora de
 * cupom ou para o WhatsApp. Montado só com o que a API já devolve e sempre sem custo nem lucro: o
 * papel vai para a mão do cliente.
 */

/** Quem emite: aparece no topo do cupom. */
export interface ReceiptStore {
  name: string;
  companyName: string;
  cnpj: string;
  address: string;
  phone: string;
}

export type ReceiptLine =
  | { kind: "text"; text: string; center?: boolean; bold?: boolean; small?: boolean; big?: boolean }
  | { kind: "row"; left: string; right: string; bold?: boolean; big?: boolean; small?: boolean }
  | { kind: "divider" }
  | { kind: "signature"; label: string };

export interface Receipt {
  /** Nome do documento (título da janela de impressão). */
  title: string;
  lines: ReceiptLine[];
}

export const NON_FISCAL = "NÃO É DOCUMENTO FISCAL";

const divider: ReceiptLine = { kind: "divider" };
const center = (text: string, extra: object = {}): ReceiptLine => ({
  kind: "text",
  text,
  center: true,
  ...extra,
});

/** Dados do topo: o CNPJ da loja, ou o da empresa quando a loja não tem. */
export function receiptStore(
  store: Pick<
    Store,
    | "name"
    | "cnpj"
    | "phone"
    | "street"
    | "number"
    | "complement"
    | "neighborhood"
    | "city"
    | "state"
    | "zipCode"
  >,
  company: Pick<Company, "cnpj" | "razaoSocial" | "nomeFantasia">,
): ReceiptStore {
  return {
    name: store.name,
    companyName: company.nomeFantasia || company.razaoSocial,
    cnpj: formatCnpj(store.cnpj || company.cnpj),
    address: formatAddress(store),
    phone: formatPhone(store.phone),
  };
}

function header(store: ReceiptStore): ReceiptLine[] {
  const lines: ReceiptLine[] = [center(store.companyName, { bold: true, big: true })];
  if (store.name !== store.companyName) lines.push(center(store.name));
  if (store.cnpj) lines.push(center(`CNPJ ${store.cnpj}`, { small: true }));
  if (store.address) lines.push(center(store.address, { small: true }));
  if (store.phone) lines.push(center(`Tel. ${store.phone}`, { small: true }));
  return lines;
}

const footer = (...texts: string[]): ReceiptLine[] => [
  divider,
  ...texts.map((t) => center(t)),
  center(NON_FISCAL, { bold: true, small: true }),
];

const shortId = (id: string) => id.slice(0, 8).toUpperCase();

/** "2 x R$ 5,00", ou a linha de cada parte quando há embalagem. */
function itemDetail(item: Sale["items"][number] | Quote["items"][number]): string {
  const { packName } = item.storeProduct.product;
  if (!item.packs || !item.packSize)
    return `${formatInt(item.quantity)} x ${formatMoney(item.price)}`;
  const quantity = formatItemQuantity(item.quantity, item.packs, item.packSize, packName);
  const pack = formatMoney(item.packPrice ?? roundMoney(item.price * item.packSize));
  const loose = item.quantity - item.packs * item.packSize;
  return loose > 0
    ? `${quantity} (${packLabel(packName)} ${pack}, un. ${formatMoney(item.price)})`
    : `${quantity} (${packLabel(packName)} ${pack})`;
}

const BOTTLE_TEXT: Partial<Record<string, (quantity: number) => string>> = {
  CUSTOMER_BORROW: (q) => `${formatInt(q)} emprestado(s)`,
  CUSTOMER_RETURN: (q) => `${formatInt(q)} devolvido(s)`,
  CUSTOMER_PURCHASE: (q) => `${formatInt(q)} casco(s) comprado(s)`,
};

/**
 * Comprovante da venda. `received` (dinheiro entregue) só existe na hora da venda: na segunda via não
 * há troco. Venda fiada leva a linha de assinatura do cliente.
 */
export function saleReceipt(
  sale: Sale,
  store: ReceiptStore,
  options: { received?: number } = {},
): Receipt {
  const subtotal = roundMoney(sale.items.reduce((sum, i) => sum + itemTotal(i), 0));
  const fiado = sale.paymentMethod === "CREDIT_STORE";
  const change =
    sale.paymentMethod === "MONEY" && options.received !== undefined
      ? roundMoney(options.received - sale.total)
      : 0;

  const lines: ReceiptLine[] = [
    ...header(store),
    divider,
    center("COMPROVANTE DE VENDA", { bold: true }),
  ];
  if (sale.status === "CANCELED") lines.push(center("*** VENDA CANCELADA ***", { bold: true }));
  lines.push(
    { kind: "row", left: `Venda ${shortId(sale.id)}`, right: formatDateTime(sale.createdAt), small: true },
    { kind: "text", text: `Vendedor: ${sale.user.name}`, small: true },
  );
  if (sale.customer)
    lines.push({ kind: "text", text: `Cliente: ${sale.customer.name}`, small: true });
  lines.push(divider);

  for (const item of sale.items) {
    lines.push(
      { kind: "text", text: item.storeProduct.product.name },
      {
        kind: "row",
        left: itemDetail(item),
        right: formatMoney(itemTotal(item)),
        small: true,
      },
    );
  }
  lines.push(divider);
  if (sale.discount > 0 || sale.bottlesTotal > 0)
    lines.push({ kind: "row", left: "Subtotal", right: formatMoney(subtotal) });
  if (sale.discount > 0)
    lines.push({ kind: "row", left: "Desconto", right: `- ${formatMoney(sale.discount)}` });
  if (sale.bottlesTotal > 0)
    lines.push({ kind: "row", left: "Cascos comprados", right: formatMoney(sale.bottlesTotal) });
  lines.push(
    { kind: "row", left: "TOTAL", right: formatMoney(sale.total), bold: true, big: true },
    { kind: "row", left: "Pagamento", right: PAYMENT_METHOD_LABEL[sale.paymentMethod] },
  );
  if (options.received !== undefined && change > 0)
    lines.push(
      { kind: "row", left: "Recebido", right: formatMoney(options.received) },
      { kind: "row", left: "Troco", right: formatMoney(change) },
    );

  const bottles = sale.bottleMovements.filter((m) => BOTTLE_TEXT[m.type]);
  if (bottles.length > 0) {
    lines.push(divider, { kind: "text", text: "Vasilhames", bold: true, small: true });
    for (const m of bottles)
      lines.push({
        kind: "row",
        left: m.bottleType.name,
        right: BOTTLE_TEXT[m.type]!(Math.abs(m.quantity)),
        small: true,
      });
  }
  if (fiado && sale.status === "COMPLETED") {
    lines.push(
      divider,
      center("Comprei e vou pagar depois o valor acima.", { small: true }),
      // Sem o nome do cliente: quem assina pode não ser ele (o cliente "Bar do Zé", quem assina é o
      // Roberto). O nome já está no topo, em "Cliente:".
      { kind: "signature", label: "Assinatura do cliente" },
    );
  }
  lines.push(...footer("Obrigado pela preferência!"));
  return { title: `Venda ${shortId(sale.id)}`, lines };
}

/**
 * Orçamento para o cliente (impresso ou pelo WhatsApp): número, validade, produtos com o preço
 * prometido e o total. Nunca custo. Sempre com "NÃO É DOCUMENTO FISCAL".
 */
export function quoteReceipt(quote: Quote, store: ReceiptStore): Receipt {
  const lines: ReceiptLine[] = [
    ...header(store),
    divider,
    center("ORÇAMENTO", { bold: true }),
    {
      kind: "row",
      left: `Orçamento nº ${quote.number}`,
      right: formatDateTime(quote.createdAt),
      small: true,
    },
    { kind: "text", text: `Válido até ${formatDate(quote.validUntil)}`, bold: true, small: true },
  ];
  if (quote.user) lines.push({ kind: "text", text: `Atendente: ${quote.user.name}`, small: true });
  const client = quote.customer?.name ?? quote.contactName;
  if (client) lines.push({ kind: "text", text: `Cliente: ${client}`, small: true });
  lines.push(divider);
  for (const item of quote.items) {
    lines.push(
      { kind: "text", text: item.storeProduct.product.name },
      { kind: "row", left: itemDetail(item), right: formatMoney(item.total), small: true },
    );
  }
  lines.push(divider);
  if (quote.discount > 0)
    lines.push(
      { kind: "row", left: "Subtotal", right: formatMoney(quote.subtotal) },
      { kind: "row", left: "Desconto", right: `- ${formatMoney(quote.discount)}` },
    );
  lines.push({
    kind: "row",
    left: "TOTAL",
    right: formatMoney(quote.total),
    bold: true,
    big: true,
  });
  if (quote.note) lines.push(divider, { kind: "text", text: `Obs.: ${quote.note}`, small: true });
  lines.push(
    divider,
    center("Preços válidos até a data acima, sujeitos ao estoque.", { small: true }),
    center(NON_FISCAL, { bold: true, small: true }),
  );
  return { title: `Orçamento ${quote.number}`, lines };
}

/**
 * Comprovante do pagamento de fiado. `remaining` (quanto ainda deve) só na hora do recebimento e só
 * quando a pessoa pode ver a dívida inteira: na segunda via a dívida já mudou.
 */
export function paymentReceipt(
  payment: CustomerPayment,
  customerName: string,
  store: ReceiptStore,
  options: { change?: number; remaining?: number | null } = {},
): Receipt {
  const lines: ReceiptLine[] = [
    ...header(store),
    divider,
    center("RECIBO DE PAGAMENTO", { bold: true }),
    {
      kind: "row",
      left: `Recibo ${shortId(payment.id)}`,
      right: formatDateTime(payment.createdAt),
      small: true,
    },
    { kind: "text", text: `Cliente: ${customerName}` },
    divider,
    { kind: "row", left: "VALOR PAGO", right: formatMoney(payment.amount), bold: true, big: true },
    { kind: "row", left: "Pagamento", right: PAYMENT_METHOD_LABEL[payment.paymentMethod] },
  ];
  if (options.change && options.change > 0)
    lines.push({ kind: "row", left: "Troco", right: formatMoney(options.change) });
  if (payment.allocations.length > 1) {
    lines.push(divider, { kind: "text", text: "Abateu a dívida em", bold: true, small: true });
    for (const a of payment.allocations)
      lines.push({ kind: "row", left: a.store.name, right: formatMoney(a.amount), small: true });
  }
  if (options.remaining !== undefined && options.remaining !== null)
    lines.push(
      divider,
      options.remaining > 0
        ? { kind: "row", left: "Ainda deve", right: formatMoney(options.remaining), bold: true }
        : center("Dívida quitada.", { bold: true }),
    );
  lines.push(...footer("Obrigado!"));
  return { title: `Recibo ${shortId(payment.id)}`, lines };
}

/** Fechamento de caixa: saldos, vendas por forma de pagamento, entradas e saídas e assinatura. */
export function cashReceipt(
  cash: CashRegister & { summary: PaymentSummaryLine[]; movements: CashMovement[] },
  store: ReceiptStore,
): Receipt {
  const closed = cash.status === "CLOSED";
  const count = cash.summary.reduce((sum, l) => sum + l.count, 0);
  const total = roundMoney(cash.summary.reduce((sum, l) => sum + l.total, 0));
  const manual = [...cash.movements]
    .filter((m) => m.type !== "SALE")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const lines: ReceiptLine[] = [
    ...header(store),
    divider,
    center(closed ? "FECHAMENTO DE CAIXA" : "PARCIAL DO CAIXA", { bold: true }),
    { kind: "row", left: "Aberto em", right: formatDateTime(cash.openedAt), small: true },
  ];
  if (cash.closedAt)
    lines.push({ kind: "row", left: "Fechado em", right: formatDateTime(cash.closedAt), small: true });
  if (cash.autoClosed)
    lines.push({ kind: "text", text: "Fechado sozinho no horário da loja.", small: true });

  lines.push(divider, { kind: "text", text: "Vendas por forma de pagamento", bold: true });
  if (cash.summary.length === 0) lines.push({ kind: "text", text: "Nenhuma venda." });
  for (const line of cash.summary)
    lines.push({
      kind: "row",
      left: `${PAYMENT_METHOD_LABEL[line.paymentMethod]} (${formatInt(line.count)})`,
      right: formatMoney(line.total),
    });
  if (cash.summary.length > 0)
    lines.push({
      kind: "row",
      left: `Total (${formatInt(count)})`,
      right: formatMoney(total),
      bold: true,
    });

  if (manual.length > 0) {
    lines.push(divider, { kind: "text", text: "Entradas e saídas", bold: true });
    for (const m of manual)
      lines.push({
        kind: "row",
        left: m.description || (m.type === "OUT" ? "Saída" : "Entrada"),
        right: `${m.type === "OUT" ? "-" : "+"} ${formatMoney(m.amount)}`,
        small: true,
      });
  }

  lines.push(divider, {
    kind: "row",
    left: "Saldo inicial",
    right: formatMoney(cash.initialBalance),
  });
  if (closed)
    lines.push(
      {
        kind: "row",
        left: "SALDO FINAL",
        right: formatMoney(cash.finalBalance),
        bold: true,
        big: true,
      },
      {
        kind: "text",
        text: "O saldo soma dinheiro, PIX e cartão. Para conferir a gaveta, use o total em dinheiro.",
        small: true,
      },
      { kind: "signature", label: "Responsável pelo caixa" },
    );
  lines.push(...footer());
  return { title: closed ? "Fechamento de caixa" : "Parcial do caixa", lines };
}

// ---- Saídas ----------------------------------------------------------------------------------

export type PaperWidth = 58 | 80;

/** Área que a impressora de fato imprime em cada bobina, em mm. */
const PRINTABLE: Record<PaperWidth, number> = { 58: 48, 80: 72 };

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function lineHtml(line: ReceiptLine): string {
  if (line.kind === "divider") return '<hr>';
  if (line.kind === "signature")
    return `<div class="sign"><span></span>${escapeHtml(line.label)}</div>`;
  const classes = [
    line.kind,
    line.bold && "bold",
    line.big && "big",
    line.small && "small",
    line.kind === "text" && line.center && "center",
  ]
    .filter(Boolean)
    .join(" ");
  return line.kind === "row"
    ? `<div class="${classes}"><span>${escapeHtml(line.left)}</span><span>${escapeHtml(line.right)}</span></div>`
    : `<div class="${classes}">${escapeHtml(line.text)}</div>`;
}

/**
 * Página do cupom, sozinha (não usa o CSS do sistema): preto no branco, na largura que a impressora
 * imprime. Todo texto passa por `escapeHtml`.
 */
export function receiptHtml(receipt: Receipt, width: PaperWidth): string {
  const printable = PRINTABLE[width];
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapeHtml(receipt.title)}</title>
<style>
@page { margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { width: ${width}mm; padding: 2mm ${(width - printable) / 2}mm 6mm; font: ${width === 80 ? 12 : 10}px/1.35 Arial, Helvetica, sans-serif; }
hr { border: 0; border-top: 1px dashed #000; margin: 1.5mm 0; }
.center { text-align: center; }
.bold { font-weight: 700; }
.big { font-size: 1.25em; }
.small { font-size: 0.9em; }
.text { overflow-wrap: anywhere; }
.row { display: flex; justify-content: space-between; gap: 2mm; }
.row span:first-child { min-width: 0; overflow-wrap: anywhere; }
.row span:last-child { white-space: nowrap; text-align: right; }
.sign { margin-top: 12mm; text-align: center; font-size: 0.9em; }
.sign span { display: block; border-top: 1px solid #000; margin: 0 4mm 1mm; }
</style>
</head>
<body>
${receipt.lines.map(lineHtml).join("\n")}
</body>
</html>`;
}

/** Texto para o WhatsApp: negrito com asteriscos e sem a linha de assinatura. */
export function receiptText(receipt: Receipt): string {
  // Um asterisco do texto quebraria o negrito do WhatsApp.
  const clean = (text: string) => text.replace(/\*/g, "").trim();
  const bold = (text: string, on?: boolean) => (on ? `*${clean(text)}*` : clean(text));
  return receipt.lines
    .filter((line) => line.kind !== "signature")
    .map((line) => {
      if (line.kind === "divider") return "----------------";
      if (line.kind === "row") return bold(`${line.left}: ${line.right}`, line.bold);
      return bold(line.kind === "text" ? line.text : "", line.kind === "text" && line.bold);
    })
    .join("\n");
}

/**
 * Abre o WhatsApp com o comprovante escrito. Com o telefone do cliente, já na conversa dele; sem, a
 * pessoa escolhe o contato.
 */
export function receiptWhatsappUrl(receipt: Receipt, phone?: string | null): string {
  const digits = onlyDigits(phone ?? "");
  const target = digits.length === 10 || digits.length === 11 ? `55${digits}` : "";
  return `https://wa.me/${target}?text=${encodeURIComponent(receiptText(receipt))}`;
}
