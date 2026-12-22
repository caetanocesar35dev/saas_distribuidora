import { describe, expect, it } from "vitest";
import { effectiveMinStock, isLowStock, minStockBody, minStockSource } from "./low-stock";

describe("estoque baixo", () => {
  it("vale o mínimo do produto e, sem ele, o da loja; igual ao mínimo já é baixo", () => {
    expect(effectiveMinStock(null, 20)).toBe(20);
    expect(effectiveMinStock(3, 20)).toBe(3);
    expect(effectiveMinStock(0, 20)).toBe(0);
    expect(isLowStock(20, null, 20)).toBe(true);
    expect(isLowStock(21, null, 20)).toBe(false);
    expect(isLowStock(5, 3, 20)).toBe(false); // whisky com mínimo 3
    expect(isLowStock(40, 48, 20)).toBe(true); // Skol lata com mínimo 48
  });

  it("explica de onde vem o mínimo", () => {
    expect(minStockSource(1500, 20)).toBe("Mínimo deste produto: 1.500");
    expect(minStockSource(null, 20)).toBe("Vale o mínimo da loja: 20");
    expect(minStockSource(null, undefined)).toBe("Vale o mínimo da loja");
  });

  it("campo vazio volta ao mínimo da loja", () => {
    expect(minStockBody(undefined)).toBeNull();
    expect(minStockBody(0)).toBe(0);
    expect(minStockBody(12)).toBe(12);
  });
});
