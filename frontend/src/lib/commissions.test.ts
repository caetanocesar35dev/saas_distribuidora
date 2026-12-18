import { describe, expect, it } from "vitest";
import type { PlatformPlan } from "@/lib/api/types";
import { commissionChanges, commissionPlans, commissionShare, reaisToCents } from "./commissions";

const plan = (over: Partial<PlatformPlan>): PlatformPlan => ({
  id: over.name ?? "p",
  name: "Plano",
  priceInCents: 9900,
  maxStores: 1,
  maxEmployees: 7,
  purchasePriceInCents: 356400,
  subscriptionCommissionInCents: 4950,
  purchaseCommissionInCents: 4950,
  createdAt: "2026-11-27T00:00:00.000Z",
  ...over,
});

describe("comissões por plano", () => {
  it("tira o plano gratuito e ordena pelo preço", () => {
    const list = commissionPlans([
      plan({ name: "Rede", priceInCents: 99900 }),
      plan({ name: "Trial", priceInCents: 0 }),
      plan({ name: "Essencial", priceInCents: 9900 }),
    ]);
    expect(list.map((p) => p.name)).toEqual(["Essencial", "Rede"]);
  });

  it("converte reais em centavos; vazio é zero", () => {
    expect(reaisToCents(89.5)).toBe(8950);
    expect(reaisToCents(0.1 + 0.2)).toBe(30);
    expect(reaisToCents(undefined)).toBe(0);
  });

  it("mostra quanto a comissão é do que o indicado paga", () => {
    expect(commissionShare(4950, 9900)).toBe("50%");
    expect(commissionShare(4950, 356400)).toBe("1,4%");
    expect(commissionShare(0, 9900)).toBeNull();
    expect(commissionShare(4950, null)).toBeNull();
  });

  it("só manda o que mudou", () => {
    const p = plan({});
    expect(commissionChanges(p, 4950, 4950)).toBeNull();
    expect(commissionChanges(p, 5000, 4950)).toEqual({ subscriptionCommissionInCents: 5000 });
    expect(commissionChanges(p, 4950, 0)).toEqual({ purchaseCommissionInCents: 0 });
  });
});
