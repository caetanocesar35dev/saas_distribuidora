import { describe, expect, it } from "vitest";
import type { StoreProduct } from "@/lib/api/types";
import {
  addToTransfer,
  type EmptyBottleLine,
  fullBottlesOf,
  lineUnits,
  toTransferBody,
  transferProblems,
  transferSummary,
} from "./stock-transfer";

function product(over: Partial<StoreProduct> & { packQuantity?: number; bottle?: string } = {}) {
  const { packQuantity = 1, bottle, ...rest } = over;
  return {
    id: "sp1",
    storeId: "a",
    productId: "p1",
    price: 5,
    packPrice: null,
    costPrice: 3,
    stock: 30,
    isActive: true,
    product: {
      code: "1",
      name: "Skol lata",
      packQuantity,
      packName: null,
      bottleTypeId: bottle ? "b1" : null,
      bottleType: bottle ? { id: "b1", name: bottle } : null,
      categoryId: null,
      category: null,
    },
    ...rest,
  } as StoreProduct;
}

const noBottles: EmptyBottleLine[] = [];

describe("lista da transferência", () => {
  it("soma unidade e fardo na mesma linha, e conta em unidades", () => {
    const skol = product({ packQuantity: 12 });
    let lines = addToTransfer([], skol, "unit");
    lines = addToTransfer(lines, skol, "pack");
    lines = addToTransfer(lines, skol, "unit");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ units: 2, packs: 1 });
    expect(lineUnits(lines[0])).toBe(14);
  });

  it("aponta o que falta: destino, itens e quantidade acima do estoque", () => {
    expect(transferProblems(undefined, [], noBottles)).toEqual([
      "Escolha a loja de destino.",
      "Adicione pelo menos um produto ou casco vazio.",
    ]);
    const over = [{ item: product({ stock: 10, packQuantity: 12 }), units: 0, packs: 1 }];
    expect(transferProblems("b", over, noBottles)).toEqual([
      "Skol lata: a loja tem 10 e você pôs 12.",
    ]);
    const bottles = [{ bottleTypeId: "b1", name: "Litrão", available: 2, quantity: 5 }];
    expect(transferProblems("b", [], bottles)).toEqual([
      "Cascos vazios de Litrão: a loja tem 2 e você pôs 5.",
    ]);
    expect(transferProblems("b", [{ item: product(), units: 5, packs: 0 }], noBottles)).toEqual([]);
  });

  it("monta o corpo só com ids e quantidades, sem custo nem preço", () => {
    const body = toTransferBody(
      "b",
      [{ item: product({ packQuantity: 12 }), units: 3, packs: 2 }],
      [
        { bottleTypeId: "b1", name: "Litrão", available: 9, quantity: 4 },
        { bottleTypeId: "b2", name: "600", available: 9, quantity: 0 },
      ],
      "  reposição  ",
    );
    expect(body).toEqual({
      toStoreId: "b",
      items: [{ storeProductId: "sp1", quantity: 3, packs: 2 }],
      bottles: [{ bottleTypeId: "b1", quantity: 4 }],
      note: "reposição",
    });
    expect(toTransferBody("b", [{ item: product(), units: 1, packs: 0 }], noBottles, "")).toEqual({
      toStoreId: "b",
      items: [{ storeProductId: "sp1", quantity: 1 }],
    });
  });

  it("resume a transferência e mostra os cascos que vão junto", () => {
    const lines = [
      { item: product({ bottle: "Litrão" }), units: 6, packs: 0 },
      { item: product({ id: "sp2" }), units: 1, packs: 0 },
    ];
    const bottles = [{ bottleTypeId: "b1", name: "Litrão", available: 9, quantity: 1 }];
    expect(transferSummary(lines, bottles)).toBe("2 produtos (7 unidades) e 1 casco vazio");
    expect(fullBottlesOf(lines)).toEqual([{ name: "Litrão", quantity: 6 }]);
  });
});
