import { describe, expect, it } from "vitest";
import { DEFAULT_PRINT_SETTINGS, pageHeightMm, parsePrintSettings } from "./print";

describe("preferências de impressão", () => {
  it("sem nada salvo (ou inválido), fica o padrão: 80 mm, sem imprimir sozinho", () => {
    expect(parsePrintSettings(null)).toEqual(DEFAULT_PRINT_SETTINGS);
    expect(parsePrintSettings("{x")).toEqual(DEFAULT_PRINT_SETTINGS);
    expect(parsePrintSettings('{"width":72,"autoPrint":"sim"}')).toEqual(DEFAULT_PRINT_SETTINGS);
  });

  it("lê o que foi salvo", () => {
    expect(parsePrintSettings('{"width":58,"autoPrint":true,"fitPage":false}')).toEqual({
      width: 58,
      autoPrint: true,
      fitPage: false,
    });
  });

  it("página do tamanho do cupom, com folga e mínimo", () => {
    expect(pageHeightMm(378, 80)).toBe(105); // 378 px ≈ 100 mm + 4
    expect(pageHeightMm(1000, 58)).toBe(269);
  });

  it("cupom curto nunca vira página deitada (mais larga que alta)", () => {
    // O recibo de fiado (~70 mm) saía em paisagem numa bobina de 80 mm.
    expect(pageHeightMm(0, 80)).toBe(90);
    expect(pageHeightMm(265, 80)).toBeGreaterThan(80);
    expect(pageHeightMm(0, 58)).toBe(68);
  });
});
