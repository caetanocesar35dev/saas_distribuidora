import { describe, expect, it } from "vitest";
import type { Quote } from "@/lib/api/types";
import {
  dayFromToday,
  quoteCart,
  quoteClientName,
  quoteClientPhone,
  quoteDay,
  quoteDayError,
  quotePriceChanges,
} from "./quotes";

type Item = Quote["items"][number];

const item = (extra: Partial<Item> = {}, sp: Partial<Item["storeProduct"]> = {}): Item => ({
  id: "qi1",
  storeProductId: "sp1",
  quantity: 2,
  packs: 0,
  packSize: null,
  price: 5,
  packPrice: null,
  total: 10,
  storeProduct: {
    id: "sp1",
    storeId: "s1",
    productId: "p1",
    price: 5,
    packPrice: null,
    stock: 100,
    isActive: true,
    minStock: null,
    deletedAt: null,
    product: {
      code: "1",
      name: "Cerveja",
      packQuantity: 12,
      packName: null,
      bottleTypeId: null,
      bottleType: null,
      categoryId: null,
      category: null,
      deletedAt: null,
    },
    ...sp,
  },
  ...extra,
});

const quote = (items: Item[], extra: Partial<Quote> = {}) =>
  ({ items, customer: null, contactName: null, contactPhone: null, ...extra }) as Quote;

describe("orçamentos", () => {
  it("validade: dia no fuso da loja e conferência da data digitada", () => {
    const now = new Date("2026-12-22T15:00:00Z");
    expect(dayFromToday(7, now)).toBe("2026-12-29");
    // 02:59 UTC do dia 30 ainda é dia 29 em São Paulo.
    expect(quoteDay("2026-12-30T02:59:59.999Z")).toBe("2026-12-29");
    expect(quoteDayError("", now)).toMatch(/Informe/);
    expect(quoteDayError("2026-12-21", now)).toMatch(/antes de hoje/);
    expect(quoteDayError("2026-12-22", now)).toBeNull();
  });

  it("cliente: o cadastrado vem antes do nome e do telefone digitados", () => {
    const walkIn = quote([], { contactName: "João", contactPhone: "81999990000" });
    expect(quoteClientName(walkIn)).toBe("João");
    expect(quoteClientPhone(walkIn)).toBe("81999990000");
    const registered = quote([], {
      contactName: "João",
      customer: { id: "c1", name: "Maria", phone: "81988887777" },
    });
    expect(quoteClientName(registered)).toBe("Maria");
    expect(quoteClientPhone(registered)).toBe("81988887777");
  });

  it("carrinho: dentro da validade usa o preço prometido; vencido, o de hoje", () => {
    const q = quote([item({ price: 4, packPrice: 40 }, { price: 6, packPrice: 60 })]);
    expect(quoteCart(q, { promisedPrices: true }).lines[0].item).toMatchObject({
      price: 4,
      packPrice: 40,
    });
    expect(quoteCart(q, { promisedPrices: false }).lines[0].item).toMatchObject({
      price: 6,
      packPrice: 60,
    });
  });

  it("carrinho: separa embalagens e avulsas; embalagem que mudou de tamanho vira unidades", () => {
    const same = quoteCart(quote([item({ quantity: 26, packs: 2, packSize: 12 })]), {
      promisedPrices: true,
    });
    expect(same.lines[0]).toMatchObject({ quantity: 2, packs: 2 });

    const changed = quoteCart(quote([item({ quantity: 26, packs: 2, packSize: 13 })]), {
      promisedPrices: true,
    });
    expect(changed.lines[0]).toMatchObject({ quantity: 26, packs: 0 });
  });

  it("carrinho: produto pausado ou excluído fica de fora e é avisado", () => {
    const { lines, missing } = quoteCart(
      quote([
        item(),
        item({ id: "qi2", storeProductId: "sp2" }, { id: "sp2", isActive: false }),
        item({ id: "qi3", storeProductId: "sp3" }, { id: "sp3", deletedAt: "2026-12-01" }),
      ]),
      { promisedPrices: true },
    );
    expect(lines).toHaveLength(1);
    expect(missing).toEqual(["Cerveja", "Cerveja"]);
  });

  it("preços que mudaram desde o orçamento", () => {
    const changes = quotePriceChanges(
      quote([item({ price: 5 }, { price: 6 }), item({ id: "qi2", price: 3 }, { price: 3 })]),
    );
    expect(changes).toEqual([{ name: "Cerveja", promised: 5, current: 6 }]);
  });
});
