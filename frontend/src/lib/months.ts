import { capitalize, todayString } from "@/lib/format";

/** Mês como texto "AAAA-MM" (compara como texto), o formato da API. */

const NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function currentMonth(now = new Date()): string {
  return todayString(now).slice(0, 7);
}

export function addMonths(month: string, count: number): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + count, 1)).toISOString().slice(0, 7);
}

/** "dezembro de 2026" */
export function formatMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return `${NAMES[m - 1]} de ${year}`;
}

/** "Dezembro de 2026" */
export const formatMonthTitle = (month: string) => capitalize(formatMonth(month));

/** "dez/2026" */
export function formatMonthShort(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return `${NAMES[m - 1].slice(0, 3)}/${year}`;
}
