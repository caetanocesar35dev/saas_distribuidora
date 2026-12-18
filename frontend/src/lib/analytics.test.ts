import { describe, expect, it } from "vitest";
import type { PlaceRow } from "@/lib/api/types";
import { citiesOf, conversionHint, formatRate, formatShare, stateName, STATE_NAME } from "./analytics";

const city = (state: string, name: string): PlaceRow => ({
  state,
  city: name,
  organizations: 1,
  paying: 0,
  stores: 1,
  share: 10,
});

describe("painel da plataforma", () => {
  it("nomes dos estados e sem endereço", () => {
    expect(Object.keys(STATE_NAME)).toHaveLength(27);
    expect(stateName("PE")).toBe("Pernambuco");
    expect(stateName(null)).toBe("Sem endereço");
  });

  it("porcentagens em português; taxa sem decisão é um traço", () => {
    expect(formatShare(33.3)).toBe("33,3%");
    expect(formatShare(50)).toBe("50%");
    expect(formatRate(null)).toBe("—");
    expect(formatRate(0)).toBe("0%");
  });

  it("filtra as cidades pelo estado, com limite", () => {
    const cities = [city("PE", "Recife"), city("SP", "São Paulo"), city("PE", "Olinda")];
    expect(citiesOf(cities, "PE").map((c) => c.city)).toEqual(["Recife", "Olinda"]);
    expect(citiesOf(cities, null, 2)).toHaveLength(2);
  });

  it("explica a conversão", () => {
    expect(conversionHint({ signups: 0, converted: 0, undecided: 0 })).toBe(
      "Nenhum cadastro no período.",
    );
    expect(conversionHint({ signups: 4, converted: 1, undecided: 0 })).toBe("1 de 4 pagou.");
    expect(conversionHint({ signups: 8, converted: 3, undecided: 2 })).toBe(
      "3 de 8 pagaram; 2 ainda não decidiram e não contam na taxa.",
    );
  });
});
