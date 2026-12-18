import { describe, expect, it } from "vitest";
import type { RepresentativeReferral } from "@/lib/api/types";
import {
  commissionSituation,
  isRecentPixChange,
  referralSituation,
  representativeMessage,
} from "./representative";

const now = new Date("2026-11-27T12:00:00Z");

function referral(over: Partial<RepresentativeReferral> = {}): RepresentativeReferral {
  return {
    id: "r1",
    organizationName: "Bar do Zé",
    createdAt: "2026-11-20T12:00:00Z",
    status: "PENDING",
    confirmedAt: null,
    canceledAt: null,
    via: null,
    planName: null,
    commissionInCents: null,
    commissionPaidAt: null,
    trialEndsAt: null,
    ...over,
  };
}

describe("portal do representante", () => {
  it("situação da indicação: teste, teste vencido, sem pagar, assinou, comprou e cancelada", () => {
    expect(referralSituation(referral({ trialEndsAt: "2026-12-04T15:00:00Z" }), now)).toMatchObject(
      {
        label: "Em teste grátis",
        detail: "Até 04/12/2026",
        tone: "info",
      },
    );
    expect(referralSituation(referral({ trialEndsAt: "2026-11-25T15:00:00Z" }), now)).toMatchObject(
      {
        label: "Teste acabou, ainda não pagou",
        tone: "warning",
      },
    );
    expect(referralSituation(referral(), now).label).toBe("Ainda não pagou");
    expect(
      referralSituation(
        referral({ status: "CONFIRMED", via: "SUBSCRIPTION", planName: "Básico" }),
        now,
      ),
    ).toMatchObject({ label: "Assinou", detail: "Plano Básico", tone: "success" });
    expect(
      referralSituation(referral({ status: "CONFIRMED", via: "PURCHASE", planName: "Rede" }), now)
        .label,
    ).toBe("Comprou o sistema");
    expect(referralSituation(referral({ status: "CANCELED" }), now)).toMatchObject({
      label: "Cancelada",
      tone: "muted",
    });
  });

  it("situação da comissão: só vale no 1º pagamento; R$ 0 não paga", () => {
    expect(commissionSituation(referral()).label).toBe("Quando pagar");
    expect(
      commissionSituation(referral({ status: "CONFIRMED", commissionInCents: 8950 })),
    ).toMatchObject({ label: "A receber", tone: "warning" });
    expect(
      commissionSituation(
        referral({
          status: "CONFIRMED",
          commissionInCents: 8950,
          commissionPaidAt: "2026-11-26T15:00:00Z",
        }),
      ),
    ).toMatchObject({ label: "Paga", detail: "Pix em 26/11/2026", tone: "success" });
    expect(commissionSituation(referral({ status: "CONFIRMED", commissionInCents: 0 })).label).toBe(
      "Sem comissão",
    );
    expect(commissionSituation(referral({ status: "CANCELED" })).label).toBe("—");
  });

  it("mensagem de divulgação com o link, o código e o desconto", () => {
    const message = representativeMessage("https://app.com/cadastro?ref=RAFA-REP", "RAFA-REP", {
      referredPercent: 30,
      referredMonths: 1,
      referrerPercent: 30,
      referrerMonths: 1,
      maxMonths: 12,
    });
    expect(message).toContain("30% de desconto na primeira mensalidade");
    expect(message).toContain("https://app.com/cadastro?ref=RAFA-REP");
    expect(message).toContain("(código RAFA-REP)");
  });

  it("troca recente da chave Pix (aviso para a plataforma)", () => {
    expect(isRecentPixChange(null, now)).toBe(false);
    expect(isRecentPixChange("2026-11-20T12:00:00Z", now)).toBe(true);
    expect(isRecentPixChange("2026-09-01T12:00:00Z", now)).toBe(false);
  });
});
