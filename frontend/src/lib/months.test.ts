import { describe, expect, it } from "vitest";
import { addMonths, currentMonth, formatMonth, formatMonthShort, formatMonthTitle } from "./months";

describe("meses", () => {
  it("o mês atual segue o fuso de São Paulo", () => {
    expect(currentMonth(new Date("2026-12-01T01:00:00Z"))).toBe("2026-11");
    expect(currentMonth(new Date("2026-12-01T04:00:00Z"))).toBe("2026-12");
  });

  it("soma e subtrai meses, virando o ano", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2026-05", 14)).toBe("2027-07");
  });

  it("escreve o mês em português", () => {
    expect(formatMonth("2026-03")).toBe("março de 2026");
    expect(formatMonthTitle("2026-03")).toBe("Março de 2026");
    expect(formatMonthShort("2026-03")).toBe("mar/2026");
  });
});
