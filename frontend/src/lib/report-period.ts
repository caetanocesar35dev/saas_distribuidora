import { formatDayString } from "@/lib/format";
import { addMonths, formatMonth, formatMonthShort } from "@/lib/months";

/**
 * Filtro do Painel da empresa (decidido pelo usuário, 2026-12-22): um quadro só, com as lojas e as
 * datas De/Até sempre à vista, mais atalhos de um clique. As vendas seguem os dias escolhidos; o
 * lucro bruto e líquido usa os meses inteiros desses dias (as despesas são lançadas por mês).
 */

/** Dias "AAAA-MM-DD", inclusive. */
export interface DayRange {
  from: string;
  to: string;
}

/** No máximo quantos meses o lucro bruto e líquido soma (o mesmo limite do backend). */
export const MAX_RESULT_MONTHS = 24;

export function lastDayOfMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

function addDaysTo(day: string, count: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export type ShortcutId = "today" | "last7" | "last30" | "month" | "lastMonth" | "year";

/** Atalhos do filtro, na ordem dos botões. `today` = "AAAA-MM-DD". */
export const REPORT_SHORTCUTS: {
  id: ShortcutId;
  label: string;
  range: (today: string) => DayRange;
}[] = [
  { id: "today", label: "Hoje", range: (today) => ({ from: today, to: today }) },
  { id: "last7", label: "Últimos 7 dias", range: (t) => ({ from: addDaysTo(t, -6), to: t }) },
  { id: "last30", label: "Últimos 30 dias", range: (t) => ({ from: addDaysTo(t, -29), to: t }) },
  { id: "month", label: "Este mês", range: (t) => ({ from: `${t.slice(0, 7)}-01`, to: t }) },
  {
    id: "lastMonth",
    label: "Mês passado",
    range: (t) => {
      const last = addMonths(t.slice(0, 7), -1);
      return { from: `${last}-01`, to: lastDayOfMonth(last) };
    },
  },
  { id: "year", label: "Este ano", range: (t) => ({ from: `${t.slice(0, 4)}-01-01`, to: t }) },
];

/** Período inicial da tela: este mês até hoje. */
export function defaultRange(today: string): DayRange {
  return REPORT_SHORTCUTS.find((s) => s.id === "month")!.range(today);
}

/** O atalho que corresponde às datas escolhidas, ou null (datas soltas). */
export function activeShortcut(range: DayRange, today: string): ShortcutId | null {
  const match = REPORT_SHORTCUTS.find((s) => {
    const r = s.range(today);
    return r.from === range.from && r.to === range.to;
  });
  return match?.id ?? null;
}

/** O que falta ou está errado nas datas, ou null. */
export function rangeError(range: DayRange, today: string): string | null {
  if (!range.from || !range.to) return "Escolha as duas datas.";
  if (range.from > range.to) return "A data inicial não pode ser depois da final.";
  if (range.from > today) return "A data inicial não pode ser no futuro.";
  return null;
}

/** "De 05/03/2026 a 20/03/2026" ou "Dia 05/03/2026". */
export function describeRange(range: DayRange): string {
  return range.from === range.to
    ? `Dia ${formatDayString(range.from)}`
    : `De ${formatDayString(range.from)} a ${formatDayString(range.to)}`;
}

/** Nome do período: o do atalho ("Este mês") ou as datas. */
export function rangeTitle(range: DayRange, today: string): string {
  const id = activeShortcut(range, today);
  return id ? REPORT_SHORTCUTS.find((s) => s.id === id)!.label : describeRange(range);
}

/** Meses ("AAAA-MM") que os dias tocam: o lucro bruto e líquido conta esses meses inteiros. */
export function monthsOfRange(range: DayRange): { from: string; to: string } {
  return { from: range.from.slice(0, 7), to: range.to.slice(0, 7) };
}

/**
 * Os dias cobrem os meses inteiros? (Do dia 1º até o último dia do mês, ou até hoje no mês atual.)
 * Se não, a tela avisa que o lucro bruto e líquido usa os meses inteiros.
 */
export function coversWholeMonths(range: DayRange, today: string): boolean {
  const end = range.to.slice(0, 7);
  return (
    range.from.endsWith("-01") &&
    (range.to === lastDayOfMonth(end) || (end === today.slice(0, 7) && range.to === today))
  );
}

/** Problema no intervalo de meses, ou null. */
export function monthRangeError(from: string, to: string): string | null {
  if (from > to) return "O mês inicial não pode ser depois do mês final.";
  if (addMonths(from, MAX_RESULT_MONTHS - 1) < to)
    return `O lucro bruto e líquido soma no máximo ${MAX_RESULT_MONTHS} meses. Escolha um período menor.`;
  return null;
}

/** "dezembro de 2026" ou "de out/2026 a dez/2026". */
export function describeMonths(from: string, to: string): string {
  return from === to ? formatMonth(from) : `de ${formatMonthShort(from)} a ${formatMonthShort(to)}`;
}

/** Rótulo do eixo do gráfico: "05/12" (por dia) ou "dez/2026" (por mês). */
export function chartLabel(bucket: string): string {
  return bucket.length === 7 ? formatMonthShort(bucket) : formatDayString(bucket).slice(0, 5);
}

/**
 * Lojas escolhidas: null = todas. Marcar todas volta a "todas"; desmarcar a última não deixa a
 * lista vazia (sempre sobra uma loja).
 */
export function toggleStore(
  selected: string[] | null,
  storeId: string,
  allIds: string[],
): string[] | null {
  const current = selected ?? allIds;
  const next = current.includes(storeId)
    ? current.filter((id) => id !== storeId)
    : [...current, storeId];
  if (next.length === 0) return current;
  return allIds.every((id) => next.includes(id)) ? null : allIds.filter((id) => next.includes(id));
}

/** Texto do botão: "Todas as lojas", o nome da loja ou "3 lojas". */
export function storesLabel(
  selected: string[] | null,
  stores: { storeId: string; storeName: string }[],
): string {
  if (selected === null) return "Todas as lojas";
  if (selected.length === 1) {
    return stores.find((s) => s.storeId === selected[0])?.storeName ?? "1 loja";
  }
  return `${selected.length} lojas`;
}

/** Nomes das lojas escolhidas, para o relatório impresso ("Todas as lojas" ou "Centro, Norte"). */
export function storesList(
  selected: string[] | null,
  stores: { storeId: string; storeName: string }[],
): string {
  if (selected === null) return "Todas as lojas";
  return stores
    .filter((s) => selected.includes(s.storeId))
    .map((s) => s.storeName)
    .join(", ");
}
