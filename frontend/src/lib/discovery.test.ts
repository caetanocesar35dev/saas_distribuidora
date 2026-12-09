import { describe, expect, it } from "vitest";
import { DISCOVERY_OPTIONS, discoveryFromLink, discoveryLabel } from "./discovery";

describe("como conheceu o sistema", () => {
  it("as opções não repetem e terminam em Outro", () => {
    const values = DISCOVERY_OPTIONS.map((o) => o.value);
    expect(new Set(values).size).toBe(values.length);
    expect(values.at(-1)).toBe("OTHER");
  });

  it("nome da resposta, inclusive das contas antigas", () => {
    expect(discoveryLabel("GOOGLE")).toBe("Busca no Google");
    expect(discoveryLabel(null)).toBe("Não informado");
    expect(discoveryLabel("ALGO_NOVO")).toBe("ALGO_NOVO");
  });

  it("o link do representante já marca a resposta; outro valor não", () => {
    expect(discoveryFromLink("representante")).toBe("REPRESENTATIVE");
    expect(discoveryFromLink("xyz")).toBe("");
    expect(discoveryFromLink(null)).toBe("");
  });
});
