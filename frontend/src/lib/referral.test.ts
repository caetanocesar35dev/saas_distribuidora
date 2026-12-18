import { describe, expect, it } from "vitest";
import {
  discountText,
  normalizeReferralCode,
  referralLink,
  referralMessage,
  referredDiscountText,
  referrerDiscountText,
  whatsappShareUrl,
} from "./referral";

describe("indicação", () => {
  it("normaliza o código como o backend", () => {
    expect(normalizeReferralCode(" joão-rep ")).toBe("JOAO-REP");
    expect(normalizeReferralCode("distri 7k2")).toBe("DISTRI7K2");
  });

  it("monta o link de cadastro com o código", () => {
    expect(referralLink("https://app.com/", "DISTRI-7K2")).toBe(
      "https://app.com/cadastro?ref=DISTRI-7K2",
    );
    // o link do representante já marca a resposta de como conheceu o sistema
    expect(referralLink("https://app.com", "RAFAEL-REP", "representante")).toBe(
      "https://app.com/cadastro?ref=RAFAEL-REP&via=representante",
    );
  });

  const rules = {
    referredPercent: 30,
    referredMonths: 1,
    referrerPercent: 30,
    referrerMonths: 1,
    maxMonths: 12,
  };

  it("monta a mensagem e o link do WhatsApp", () => {
    const message = referralMessage("https://app.com/cadastro?ref=A-1", "A-1", rules);
    expect(message).toContain("30% de desconto na primeira mensalidade depois do teste grátis");
    expect(message).toContain("https://app.com/cadastro?ref=A-1");
    expect(whatsappShareUrl("a b&c")).toBe("https://wa.me/?text=a%20b%26c");
  });

  it("descreve o desconto de quem indicou", () => {
    expect(referrerDiscountText(rules)).toBe("30% de desconto em 1 mensalidade");
    expect(referrerDiscountText({ ...rules, referrerPercent: 20, referrerMonths: 2 })).toBe(
      "20% de desconto em 2 mensalidades",
    );
  });

  it("descreve o desconto de quem se cadastra com código", () => {
    expect(referredDiscountText(rules)).toBe("30% de desconto na primeira mensalidade");
    expect(referredDiscountText({ ...rules, referredPercent: 20, referredMonths: 2 })).toBe(
      "20% de desconto nas 2 primeiras mensalidades",
    );
  });

  it("descreve os meses de desconto, juntando os do mesmo percentual", () => {
    expect(discountText([])).toBeNull();
    expect(discountText([{ remaining: 0, percent: 20 }])).toBeNull();
    expect(discountText([{ remaining: 1, percent: 20 }])).toBe("1 mês com 20% de desconto");
    expect(
      discountText([
        { remaining: 2, percent: 20 },
        { remaining: 2, percent: 20 },
      ]),
    ).toBe("4 meses com 20% de desconto");
    expect(
      discountText([
        { remaining: 1, percent: 30 },
        { remaining: 2, percent: 20 },
        { remaining: 0, percent: 10 },
      ]),
    ).toBe("1 mês com 30% e 2 meses com 20% de desconto");
  });
});
