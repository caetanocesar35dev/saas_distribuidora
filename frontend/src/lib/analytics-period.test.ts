import { describe, expect, it } from "vitest";
import {
  bucketLabel,
  describePeriod,
  periodError,
  periodRange,
  periodTitle,
  type PeriodFilter,
} from "./analytics-period";

const TODAY = "2026-12-02";
const filter = (extra: Partial<PeriodFilter>): PeriodFilter => ({
  preset: "all",
  month: "2026-12",
  from: "",
  to: "",
  ...extra,
});

describe("filtro do painel da plataforma", () => {
  it("tudo, um mês e intervalo", () => {
    expect(periodRange(filter({}), TODAY)).toEqual({});
    expect(periodRange(filter({ preset: "month", month: "2026-02" }), TODAY)).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
    expect(periodRange(filter({ preset: "month", month: "2028-02" }), TODAY).to).toBe("2028-02-29");
    expect(
      periodRange(filter({ preset: "range", from: "2026-11-05", to: "2026-11-20" }), TODAY),
    ).toEqual({ from: "2026-11-05", to: "2026-11-20" });
    expect(periodRange(filter({ preset: "range", from: "2026-11-05" }), TODAY)).toEqual({
      from: "2026-11-05",
      to: undefined,
    });
  });

  it("últimos meses contam o atual; este ano vai de janeiro a dezembro", () => {
    expect(periodRange(filter({ preset: "last3" }), TODAY)).toEqual({
      from: "2026-10-01",
      to: "2026-12-31",
    });
    expect(periodRange(filter({ preset: "last12" }), TODAY).from).toBe("2026-01-01");
    expect(periodRange(filter({ preset: "last6" }), "2027-02-10").from).toBe("2026-09-01");
    expect(periodRange(filter({ preset: "year" }), TODAY)).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });
  });

  it("confere o intervalo", () => {
    expect(periodError(filter({ preset: "range" }))).toMatch(/pelo menos uma/);
    expect(periodError(filter({ preset: "range", from: "2026-12-02", to: "2026-12-01" }))).toMatch(
      /depois da final/,
    );
    expect(periodError(filter({ preset: "range", from: "2026-12-02" }))).toBeNull();
    expect(periodError(filter({ preset: "month" }))).toBeNull();
  });

  it("descreve o período e os rótulos do gráfico", () => {
    expect(describePeriod(filter({ preset: "month" }), TODAY)).toBe("em dezembro de 2026");
    expect(
      describePeriod(filter({ preset: "range", from: "2026-12-01", to: "2026-12-15" }), TODAY),
    ).toBe("de 01/12/2026 a 15/12/2026");
    expect(describePeriod(filter({ preset: "range", to: "2026-12-15" }), TODAY)).toBe(
      "até 15/12/2026",
    );
    expect(describePeriod(filter({}), TODAY)).toBe("desde o começo");
    expect(bucketLabel("2026-12-05")).toBe("05/12");
    expect(bucketLabel("2026-12")).toBe("dez/2026");
  });

  it("nome do período no relatório impresso", () => {
    expect(periodTitle(filter({}), TODAY)).toBe("Todo o período");
    expect(periodTitle(filter({ preset: "month", month: "2026-11" }), TODAY)).toBe(
      "Novembro de 2026",
    );
    expect(
      periodTitle(filter({ preset: "range", from: "2026-11-10", to: "2026-11-20" }), TODAY),
    ).toBe("De 10/11/2026 a 20/11/2026");
    expect(periodTitle(filter({ preset: "range", from: "2026-11-10" }), TODAY)).toBe(
      "Desde 10/11/2026",
    );
    expect(periodTitle(filter({ preset: "last3" }), TODAY)).toBe(
      "Últimos 3 meses (de 01/10/2026 a 31/12/2026)",
    );
  });
});
