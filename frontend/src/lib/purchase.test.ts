import { describe, expect, it } from "vitest";
import {
  purchasablePlans,
  purchaseOffer,
  purchaseTermsLabel,
  purchaseWhatsappMessage,
} from "./purchase";

const plan = (id: string, purchasePriceInCents: number | null) => ({
  id,
  name: id,
  purchasePriceInCents,
});

describe("purchaseOffer", () => {
  it("sem compra: o preço único do plano", () => {
    expect(purchaseOffer(plan("Básico", 644_400), null)).toEqual({
      amountInCents: 644_400,
      isUpgrade: false,
    });
  });

  it("quem comprou paga só a diferença para um plano mais caro", () => {
    expect(purchaseOffer(plan("Avançado", 896_400), plan("Básico", 644_400))).toEqual({
      amountInCents: 252_000,
      isUpgrade: true,
    });
  });

  it("não vende o mesmo plano, plano mais barato nem plano sem preço único", () => {
    expect(purchaseOffer(plan("Básico", 644_400), plan("Básico", 644_400))).toEqual({
      problem: "É o plano que você comprou.",
    });
    expect(purchaseOffer(plan("Essencial", 356_400), plan("Básico", 644_400))).toEqual({
      problem: "Na compra não existe descer de plano.",
    });
    expect(purchaseOffer(plan("Trial", null), null)).toEqual({
      problem: "Não está à venda para compra.",
    });
  });
});

describe("purchasablePlans", () => {
  it("só os que têm preço único, do mais barato ao mais caro", () => {
    expect(
      purchasablePlans([plan("Rede", 3_596_400), plan("Trial", null), plan("Essencial", 356_400)]).map(
        (p) => p.id,
      ),
    ).toEqual(["Essencial", "Rede"]);
  });
});

describe("purchaseWhatsappMessage", () => {
  it("leva o plano, o valor e a empresa", () => {
    const text = purchaseWhatsappMessage("Distribuidora X", "Básico", 644_400, false);
    expect(text).toContain("comprar o plano Básico");
    expect(text).toContain("Empresa: Distribuidora X");
    expect(text).toMatch(/R\$\s?6\.444,00/);
    expect(purchaseWhatsappMessage("X", "Rede", 100, true)).toContain("pagando a diferença");
  });
});

describe("purchaseTermsLabel", () => {
  it("mostra a versão aceita e quando", () => {
    const label = purchaseTermsLabel({
      termsAcceptedAt: "2026-12-18T13:30:00.000Z",
      termsVersion: "2026-12-16",
    });
    expect(label).toMatch(/^Aceitou os termos \(versão de 16\/12\/2026\) em 18\/12\/2026/);
  });

  it("pedido de antes da regra: sem aceite", () => {
    expect(purchaseTermsLabel({ termsAcceptedAt: null, termsVersion: null })).toBe(
      "Sem aceite dos termos (pedido de antes da regra)",
    );
  });
});
