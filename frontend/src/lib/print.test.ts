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
    expect(pageHeightMm(0)).toBe(40);
    expect(pageHeightMm(378)).toBe(105); // 378 px ≈ 100 mm + 4
  });
});
