import { describe, expect, it } from "vitest";
import type { CashMovement, CustomerPayment, Quote, Sale } from "@/lib/api/types";
import {
  cashReceipt,
  NON_FISCAL,
  paymentReceipt,
  quoteReceipt,
  receiptHtml,
  receiptStore,
  receiptText,
  receiptWhatsappUrl,
  saleReceipt,
  type ReceiptStore,
} from "./receipt";

const store: ReceiptStore = {
  name: "Loja Centro",
  companyName: "Bebidas do Zé",
  cnpj: "12.345.678/0001-95",
  address: "Rua A, 10 · Centro · Recife/PE",
  phone: "(81) 99999-0000",
};

const item = (extra: Partial<Sale["items"][number]> = {}): Sale["items"][number] => ({
  id: "i1",
  storeProductId: "sp1",
  quantity: 2,
  packs: 0,
  packSize: null,
  packPrice: null,
  price: 5,
  costPrice: 3.33,
  storeProduct: { product: { code: "789", name: "Cerveja Lata", packName: null } },
  ...extra,
});

const sale = (extra: Partial<Sale> = {}): Sale => ({
  id: "abcdef12-0000",
  storeId: "s1",
  total: 10,
  totalCost: 6.66,
  discount: 0,
  bottlesTotal: 0,
  paymentMethod: "MONEY",
  status: "COMPLETED",
  createdAt: "2026-12-02T15:30:00.000Z",
  registeredAt: null,
  userId: "u1",
  user: { id: "u1", name: "Ana" },
  creditApprovedBy: null,
  customerId: null,
  customer: null,
  commandTabId: null,
  quoteId: null,
  quote: null,
  channel: null,
  items: [item()],
  bottleMovements: [],
  ...extra,
});

/** Espaços do formato de dinheiro (não separáveis) viram espaço comum. */
const text = (value: string) => value.replace(/ /g, " ");

describe("comprovante da venda", () => {
  it("traz a loja, os itens, o total e avisa que não é fiscal", () => {
    const out = text(receiptText(saleReceipt(sale(), store)));
    for (const part of [
      "*Bebidas do Zé*",
      "CNPJ 12.345.678/0001-95",
      "Venda ABCDEF12",
      "02/12/2026",
      "Cerveja Lata",
      "2 x R$ 5,00: R$ 10,00",
      "*TOTAL: R$ 10,00*",
      "Pagamento: Dinheiro",
      NON_FISCAL,
    ])
      expect(out).toContain(part);
  });

  it("nunca mostra custo nem lucro", () => {
    const receipt = saleReceipt(sale(), store);
    const all = receiptText(receipt) + receiptHtml(receipt, 80);
    expect(all).not.toMatch(/3,33|6,66|custo|lucro/i);
  });

  it("troco só na hora da venda em dinheiro", () => {
    const out = text(receiptText(saleReceipt(sale(), store, { received: 50 })));
    expect(out).toContain("Recebido: R$ 50,00");
    expect(out).toContain("Troco: R$ 40,00");
    expect(receiptText(saleReceipt(sale(), store))).not.toContain("Troco");
    expect(
      receiptText(saleReceipt(sale({ paymentMethod: "PIX" }), store, { received: 50 })),
    ).not.toContain("Troco");
  });

  it("desconto, cascos comprados e vasilhames", () => {
    const out = text(
      receiptText(
        saleReceipt(
          sale({
            discount: 1,
            bottlesTotal: 4,
            total: 13,
            bottleMovements: [
              {
                id: "m1",
                type: "CUSTOMER_BORROW",
                quantity: -2,
                unitPrice: null,
                bottleTypeId: "b1",
                bottleType: { name: "Litrão" },
                description: null,
              },
              {
                id: "m2",
                type: "CUSTOMER_PURCHASE",
                quantity: -1,
                unitPrice: 4,
                bottleTypeId: "b1",
                bottleType: { name: "Litrão" },
                description: null,
              },
            ],
          }),
          store,
        ),
      ),
    );
    expect(out).toContain("Subtotal: R$ 10,00");
    expect(out).toContain("Desconto: - R$ 1,00");
    expect(out).toContain("Cascos comprados: R$ 4,00");
    expect(out).toContain("Litrão: 2 emprestado(s)");
    expect(out).toContain("Litrão: 1 casco(s) comprado(s)");
  });

  it("embalagem com unidades avulsas", () => {
    const out = text(
      receiptText(
        saleReceipt(
          sale({
            items: [item({ quantity: 27, packs: 2, packSize: 12, packPrice: 50 })],
            total: 115,
          }),
          store,
        ),
      ),
    );
    expect(out).toContain("2 fardos de 12 + 3 un. (fardo R$ 50,00, un. R$ 5,00): R$ 115,00");
  });

  it("fiado leva a assinatura no papel (não no WhatsApp); cancelada é avisada", () => {
    const fiado = saleReceipt(
      sale({ paymentMethod: "CREDIT_STORE", customer: { id: "c", name: "Bar do Zé", phone: null } }),
      store,
    );
    // Embaixo da linha não vai o nome do cliente: quem assina pode ser outra pessoa.
    expect(fiado.lines.find((l) => l.kind === "signature")).toEqual({
      kind: "signature",
      label: "Assinatura do cliente",
    });
    expect(receiptHtml(fiado, 80)).toContain('class="sign"');
    const canceled = saleReceipt(
      sale({ paymentMethod: "CREDIT_STORE", status: "CANCELED" }),
      store,
    );
    expect(receiptText(canceled)).toContain("VENDA CANCELADA");
    expect(canceled.lines.some((l) => l.kind === "signature")).toBe(false);
  });
});

describe("orçamento", () => {
  const quote = (extra: Partial<Quote> = {}): Quote =>
    ({
      id: "q1",
      storeId: "s1",
      number: 12,
      customerId: null,
      customer: null,
      contactName: "João",
      contactPhone: "81999990000",
      user: { id: "u1", name: "Ana" },
      validUntil: "2026-12-30T02:59:59.999Z",
      subtotal: 34,
      discount: 4,
      total: 30,
      note: "Entrega no sábado",
      status: "OPEN",
      displayStatus: "OPEN",
      expired: false,
      rejectedAt: null,
      rejectReason: null,
      createdAt: "2026-12-22T15:30:00.000Z",
      updatedAt: "2026-12-22T15:30:00.000Z",
      items: [
        {
          id: "qi1",
          storeProductId: "sp1",
          quantity: 14,
          packs: 1,
          packSize: 12,
          price: 1,
          packPrice: 32,
          total: 34,
          storeProduct: {
            product: { name: "Cerveja Lata", packName: null },
          } as Quote["items"][number]["storeProduct"],
        },
      ],
      sales: [],
      ...extra,
    }) as Quote;

  it("traz número, validade, cliente, itens, desconto, total e avisa que não é fiscal", () => {
    const out = text(receiptText(quoteReceipt(quote(), store)));
    for (const part of [
      "ORÇAMENTO",
      "Orçamento nº 12",
      "Válido até 29/12/2026",
      "Cliente: João",
      "Atendente: Ana",
      "Cerveja Lata",
      "Desconto",
      "- R$ 4,00",
      "R$ 30,00",
      "Obs.: Entrega no sábado",
      NON_FISCAL,
    ])
      expect(out).toContain(part);
    expect(out).not.toMatch(/custo|lucro/i);
  });

  it("o cliente cadastrado vem antes do nome digitado", () => {
    const out = receiptText(
      quoteReceipt(quote({ customer: { id: "c1", name: "Bar do Zé", phone: null } }), store),
    );
    expect(out).toContain("Cliente: Bar do Zé");
    expect(out).not.toContain("João");
  });
});

describe("recibo de pagamento de fiado", () => {
  const payment: CustomerPayment = {
    id: "99999999-x",
    customerId: "c1",
    storeId: "s1",
    store: { name: "Loja Centro" },
    amount: 80,
    paymentMethod: "MONEY",
    createdAt: "2026-12-02T15:30:00.000Z",
    allocations: [{ storeId: "s1", amount: 80, store: { name: "Loja Centro" } }],
  };

  it("na hora mostra o troco e quanto ainda deve; na segunda via não", () => {
    const now = text(
      receiptText(paymentReceipt(payment, "Bar do Zé", store, { change: 20, remaining: 35.5 })),
    );
    expect(now).toContain("*VALOR PAGO: R$ 80,00*");
    expect(now).toContain("Troco: R$ 20,00");
    expect(now).toContain("*Ainda deve: R$ 35,50*");
    const copy = receiptText(paymentReceipt(payment, "Bar do Zé", store));
    expect(copy).not.toContain("Ainda deve");
    expect(receiptText(paymentReceipt(payment, "Z", store, { remaining: 0 }))).toContain(
      "Dívida quitada.",
    );
    // o atendente não vê a dívida total: não sai no papel
    expect(receiptText(paymentReceipt(payment, "Z", store, { remaining: null }))).not.toMatch(
      /Ainda deve|quitada/,
    );
  });

  it("com mais de uma loja, diz quanto abateu em cada uma", () => {
    const out = text(
      receiptText(
        paymentReceipt(
          {
            ...payment,
            allocations: [
              { storeId: "s1", amount: 50, store: { name: "Loja Centro" } },
              { storeId: "s2", amount: 30, store: { name: "Loja Norte" } },
            ],
          },
          "Bar do Zé",
          store,
        ),
      ),
    );
    expect(out).toContain("Loja Norte: R$ 30,00");
  });
});

describe("fechamento de caixa", () => {
  const movement = (extra: Partial<CashMovement>): CashMovement => ({
    id: "m",
    type: "IN",
    amount: 10,
    description: null,
    createdAt: "2026-12-02T10:00:00.000Z",
    ...extra,
  });
  const cash = {
    id: "k",
    storeId: "s1",
    openedAt: "2026-12-02T10:00:00.000Z",
    closedAt: "2026-12-02T22:00:00.000Z",
    initialBalance: 100,
    finalBalance: 350,
    status: "CLOSED" as const,
    autoClosed: false,
    summary: [
      { paymentMethod: "MONEY" as const, count: 3, total: 200 },
      { paymentMethod: "PIX" as const, count: 1, total: 60 },
    ],
    movements: [
      movement({ type: "SALE", description: "Venda", amount: 200 }),
      movement({ type: "OUT", description: "Sangria", amount: 10 }),
    ],
  };

  it("vendas por forma, entradas e saídas à mão, saldos e assinatura", () => {
    const receipt = cashReceipt(cash, store);
    const out = text(receiptText(receipt));
    expect(out).toContain("Dinheiro (3): R$ 200,00");
    expect(out).toContain("*Total (4): R$ 260,00*");
    expect(out).toContain("Sangria: - R$ 10,00");
    expect(out).toContain("*SALDO FINAL: R$ 350,00*");
    expect(out).not.toContain("Venda:");
    expect(receipt.lines.some((l) => l.kind === "signature")).toBe(true);
  });

  it("caixa ainda aberto sai como parcial, sem saldo final", () => {
    const out = receiptText(
      cashReceipt({ ...cash, status: "OPEN", closedAt: null, finalBalance: null }, store),
    );
    expect(out).toContain("PARCIAL DO CAIXA");
    expect(out).not.toContain("SALDO FINAL");
  });
});

describe("saídas", () => {
  it("o texto digitado não vira código na página do cupom", () => {
    const html = receiptHtml(
      saleReceipt(
        sale({
          items: [
            item({
              storeProduct: {
                product: { code: "1", name: '<img src=x onerror="alert(1)">', packName: null },
              },
            }),
          ],
        }),
        store,
      ),
      80,
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("largura da bobina", () => {
    const receipt = saleReceipt(sale(), store);
    expect(receiptHtml(receipt, 80)).toContain("width: 80mm");
    expect(receiptHtml(receipt, 58)).toContain("width: 58mm");
  });

  it("WhatsApp: com telefone abre a conversa do cliente; sem, escolhe o contato", () => {
    const receipt = saleReceipt(sale(), store);
    expect(receiptWhatsappUrl(receipt, "(81) 99999-0000")).toMatch(
      /^https:\/\/wa\.me\/5581999990000\?text=/,
    );
    expect(receiptWhatsappUrl(receipt, null)).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(receiptWhatsappUrl(receipt, "123")).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });

  it("topo: CNPJ da loja, ou o da empresa", () => {
    const address = {
      name: "Loja Centro",
      phone: null,
      street: null,
      number: null,
      complement: null,
      neighborhood: null,
      city: null,
      state: null,
      zipCode: null,
    };
    const company = { cnpj: "12345678000195", razaoSocial: "Zé LTDA", nomeFantasia: null };
    expect(receiptStore({ ...address, cnpj: null }, company)).toMatchObject({
      companyName: "Zé LTDA",
      cnpj: "12.345.678/0001-95",
      address: "",
    });
    expect(receiptStore({ ...address, cnpj: "05648257000178" }, company).cnpj).toBe(
      "05.648.257/0001-78",
    );
  });
});
