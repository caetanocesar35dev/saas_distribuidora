import { describe, expect, it } from "vitest";
import {
  activeShortcut,
  chartLabel,
  coversWholeMonths,
  defaultRange,
  describeMonths,
  monthRangeError,
  monthsOfRange,
  rangeError,
  rangeTitle,
  REPORT_SHORTCUTS,
  storesLabel,
  storesList,
  toggleStore,
} from "./report-period";

const TODAY = "2026-03-15";
const shortcut = (id: string) => REPORT_SHORTCUTS.find((s) => s.id === id)!.range(TODAY);

describe("período do painel da empresa", () => {
  it("atalhos viram o primeiro e o último dia", () => {
    expect(shortcut("today")).toEqual({ from: "2026-03-15", to: "2026-03-15" });
    expect(shortcut("last7")).toEqual({ from: "2026-03-09", to: "2026-03-15" });
    expect(shortcut("last30")).toEqual({ from: "2026-02-14", to: "2026-03-15" });
    expect(shortcut("month")).toEqual({ from: "2026-03-01", to: "2026-03-15" });
    expect(shortcut("lastMonth")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(shortcut("year")).toEqual({ from: "2026-01-01", to: "2026-03-15" });
    // virada do ano no "mês passado"
    expect(REPORT_SHORTCUTS.find((s) => s.id === "lastMonth")!.range("2026-01-10")).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
    expect(defaultRange(TODAY)).toEqual(shortcut("month"));
  });

  it("reconhece o atalho pelas datas; datas soltas não têm atalho", () => {
    expect(activeShortcut({ from: "2026-03-01", to: "2026-03-15" }, TODAY)).toBe("month");
    expect(activeShortcut({ from: "2026-01-05", to: "2026-02-10" }, TODAY)).toBeNull();
  });

  it("datas: precisa das duas, na ordem, sem começar no futuro", () => {
    expect(rangeError({ from: "2026-01-05", to: "2026-02-10" }, TODAY)).toBeNull();
    expect(rangeError({ from: "2026-01-05", to: "" }, TODAY)).toBe("Escolha as duas datas.");
    expect(rangeError({ from: "2026-02-10", to: "2026-01-05" }, TODAY)).toBe(
      "A data inicial não pode ser depois da final.",
    );
    expect(rangeError({ from: "2026-04-01", to: "2026-04-02" }, TODAY)).toBe(
      "A data inicial não pode ser no futuro.",
    );
  });

  it("nome do período", () => {
    expect(rangeTitle(shortcut("month"), TODAY)).toBe("Este mês");
    expect(rangeTitle({ from: "2026-01-05", to: "2026-02-10" }, TODAY)).toBe(
      "De 05/01/2026 a 10/02/2026",
    );
    expect(rangeTitle({ from: "2026-01-05", to: "2026-01-05" }, TODAY)).toBe("Dia 05/01/2026");
  });

  it("meses do lucro bruto e líquido e se as datas cobrem os meses inteiros", () => {
    expect(monthsOfRange({ from: "2026-01-05", to: "2026-03-10" })).toEqual({
      from: "2026-01",
      to: "2026-03",
    });
    expect(coversWholeMonths({ from: "2026-01-01", to: "2026-02-28" }, TODAY)).toBe(true);
    expect(coversWholeMonths(shortcut("month"), TODAY)).toBe(true);
    expect(coversWholeMonths(shortcut("year"), TODAY)).toBe(true);
    expect(coversWholeMonths(shortcut("last7"), TODAY)).toBe(false);
    expect(coversWholeMonths({ from: "2026-01-01", to: "2026-02-20" }, TODAY)).toBe(false);
  });

  it("rótulo do gráfico por dia ou por mês", () => {
    expect(chartLabel("2026-03-05")).toBe("05/03");
    expect(chartLabel("2026-03")).toBe("mar/2026");
  });
});

describe("intervalo de meses do lucro bruto e líquido", () => {
  it("na ordem e no máximo 24 meses", () => {
    expect(monthRangeError("2026-01", "2026-03")).toBeNull();
    expect(monthRangeError("2026-03", "2026-01")).toBe(
      "O mês inicial não pode ser depois do mês final.",
    );
    expect(monthRangeError("2024-04", "2026-03")).toBeNull();
    expect(monthRangeError("2024-03", "2026-03")).toMatch(/no máximo 24 meses/);
  });

  it("descreve um mês ou o intervalo", () => {
    expect(describeMonths("2026-03", "2026-03")).toBe("março de 2026");
    expect(describeMonths("2026-01", "2026-03")).toBe("de jan/2026 a mar/2026");
  });
});

describe("lojas escolhidas", () => {
  const stores = [
    { storeId: "a", storeName: "Centro" },
    { storeId: "b", storeName: "Norte" },
    { storeId: "c", storeName: "Sul" },
  ];
  const all = stores.map((s) => s.storeId);

  it("desmarcar e marcar; todas marcadas volta a null", () => {
    const withoutB = toggleStore(null, "b", all);
    expect(withoutB).toEqual(["a", "c"]);
    expect(toggleStore(withoutB, "b", all)).toBeNull();
  });

  it("a última loja não pode ser desmarcada", () => {
    expect(toggleStore(["a"], "a", all)).toEqual(["a"]);
  });

  it("texto do botão e lista do relatório", () => {
    expect(storesLabel(null, stores)).toBe("Todas as lojas");
    expect(storesLabel(["b"], stores)).toBe("Norte");
    expect(storesLabel(["a", "c"], stores)).toBe("2 lojas");
    expect(storesList(null, stores)).toBe("Todas as lojas");
    expect(storesList(["a", "c"], stores)).toBe("Centro, Sul");
  });
});
