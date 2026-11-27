import { describe, expect, it } from "vitest";
import { choosablePlans, planFit, planLimits, planUsageText } from "./plans";

describe("planLimits", () => {
  it("descreve lojas e funcionários, com ilimitado e singular", () => {
    expect(planLimits({ maxStores: 1, maxEmployees: 7 })).toBe("1 loja · até 7 funcionários");
    expect(planLimits({ maxStores: 10, maxEmployees: 1 })).toBe("até 10 lojas · 1 funcionário");
    expect(planLimits({ maxStores: null, maxEmployees: null })).toBe(
      "lojas ilimitadas · funcionários ilimitados",
    );
  });
});

describe("planUsageText", () => {
  it("mostra o uso contra o limite", () => {
    expect(planUsageText({ maxStores: 3, maxEmployees: 25 }, { stores: 2, employees: 5 })).toBe(
      "2 de 3 lojas · 5 de 25 funcionários",
    );
    expect(planUsageText({ maxStores: 1, maxEmployees: null }, { stores: 1, employees: 1 })).toBe(
      "1 de 1 loja · 1 funcionário",
    );
  });
});

describe("planFit", () => {
  it("cabe quando lojas e funcionários estão dentro do limite (ou é ilimitado)", () => {
    expect(planFit({ maxStores: 3, maxEmployees: 25 }, { stores: 3, employees: 25 })).toBeNull();
    expect(planFit({ maxStores: null, maxEmployees: null }, { stores: 40, employees: 900 })).toBeNull();
  });

  it("não cabe com mais lojas que o plano", () => {
    expect(planFit({ maxStores: 1, maxEmployees: 7 }, { stores: 2, employees: 0 })).toBe(
      "Permite 1 loja(s) e você tem 2.",
    );
  });

  it("não cabe com mais funcionários que o plano", () => {
    expect(planFit({ maxStores: 2, maxEmployees: 15 }, { stores: 2, employees: 16 })).toBe(
      "Permite 15 funcionário(s) e sua equipe tem 16.",
    );
  });
});

describe("choosablePlans", () => {
  it("tira o plano gratuito (o do teste) e ordena pelo preço", () => {
    const plan = (name: string, priceInCents: number) => ({
      id: name,
      name,
      priceInCents,
      maxStores: null,
      maxEmployees: null,
      purchasePriceInCents: null,
    });
    expect(
      choosablePlans([plan("Rede", 99900), plan("Trial", 0), plan("Essencial", 9900)]).map(
        (p) => p.name,
      ),
    ).toEqual(["Essencial", "Rede"]);
  });
});
