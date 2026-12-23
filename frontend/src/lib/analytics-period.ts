import { capitalize, formatDayString } from "@/lib/format";
import { addMonths, formatMonth, formatMonthShort } from "@/lib/months";

/** Escolhas do filtro do painel da plataforma. */
export type PeriodPreset = "all" | "month" | "range" | "last3" | "last6" | "last12" | "year";

export const PERIOD_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: "all", label: "Todo o período" },
  { value: "month", label: "Um mês" },
  { value: "range", label: "Intervalo de datas" },
  { value: "last3", label: "Últimos 3 meses" },
  { value: "last6", label: "Últimos 6 meses" },
  { value: "last12", label: "Últimos 12 meses" },
  { value: "year", label: "Este ano" },
];

export interface PeriodFilter {
  preset: PeriodPreset;
  /** "AAAA-MM", em Um mês. */
  month: string;
  /** "AAAA-MM-DD" (ou vazio), em Intervalo de datas. */
  from: string;
  to: string;
}

/** Dias enviados à API; vazio = sem limite desse lado. */
export interface PeriodRange {
  from?: string;
  to?: string;
}

function lastDayOfMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

/** Primeiro e último dia do filtro. `today` = "AAAA-MM-DD". */
export function periodRange(filter: PeriodFilter, today: string): PeriodRange {
  const current = today.slice(0, 7);
  const lastMonths = (count: number): PeriodRange => ({
    from: `${addMonths(current, 1 - count)}-01`,
    to: lastDayOfMonth(current),
  });
  switch (filter.preset) {
    case "month":
      return { from: `${filter.month}-01`, to: lastDayOfMonth(filter.month) };
    case "range":
      return { from: filter.from || undefined, to: filter.to || undefined };
    case "last3":
      return lastMonths(3);
    case "last6":
      return lastMonths(6);
    case "last12":
      return lastMonths(12);
    case "year":
      return {
        from: `${today.slice(0, 4)}-01-01`,
        to: `${today.slice(0, 4)}-12-31`,
      };
    case "all":
      return {};
  }
}

/** O que está errado no intervalo, ou null. */
export function periodError(filter: PeriodFilter): string | null {
  if (filter.preset !== "range") return null;
  if (!filter.from && !filter.to) return "Escolha pelo menos uma das datas.";
  if (filter.from && filter.to && filter.from > filter.to)
    return "A data inicial não pode ser depois da final.";
  return null;
}

/** "em dezembro de 2026", "de 01/12/2026 a 15/12/2026", "desde o começo". */
export function describePeriod(filter: PeriodFilter, today: string): string {
  if (filter.preset === "month") return `em ${formatMonth(filter.month)}`;
  const { from, to } = periodRange(filter, today);
  if (from && to) return `de ${formatDayString(from)} a ${formatDayString(to)}`;
  if (from) return `desde ${formatDayString(from)}`;
  if (to) return `até ${formatDayString(to)}`;
  return "desde o começo";
}

/**
 * Nome do período no relatório impresso: "Todo o período", "Dezembro de 2026",
 * "De 10/11/2026 a 20/11/2026" ou "Últimos 3 meses (de 01/10/2026 a 31/12/2026)".
 */
export function periodTitle(filter: PeriodFilter, today: string): string {
  if (filter.preset === "all") return "Todo o período";
  if (filter.preset === "month") return capitalize(formatMonth(filter.month));
  if (filter.preset === "range") return capitalize(describePeriod(filter, today));
  const label = PERIOD_OPTIONS.find((o) => o.value === filter.preset)!.label;
  return `${label} (${describePeriod(filter, today)})`;
}

/** Rótulo do eixo: "05/12" no gráfico por dia, "dez/2026" no por mês. */
export function bucketLabel(bucket: string): string {
  return bucket.length === 7 ? formatMonthShort(bucket) : formatDayString(bucket).slice(0, 5);
}
