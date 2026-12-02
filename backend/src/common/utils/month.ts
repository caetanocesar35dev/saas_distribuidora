import { startOfMonthInTz } from './time';

/**
 * Mês como texto "YYYY-MM" (ordena e compara como texto). No banco, o mês é uma coluna `DATE` com o
 * dia 1º, que o Prisma lê e grava como meia-noite UTC.
 */
export const MONTH_REGEX = /^20\d{2}-(0[1-9]|1[0-2])$/;
export const MONTH_MESSAGE = 'Informe o mês no formato AAAA-MM.';

/** Dia como texto "YYYY-MM-DD". */
export const DAY_REGEX = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const DAY_MESSAGE = 'Informe o dia no formato AAAA-MM-DD.';

/** Mês ("YYYY-MM") do instante no fuso informado. */
export function monthInTz(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).format(date);
}

export function addMonths(month: string, count: number): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m - 1 + count, 1)).toISOString().slice(0, 7);
}

/** "YYYY-MM" → valor da coluna DATE (dia 1º). */
export function monthToDate(month: string): Date {
  return new Date(`${month}-01T00:00:00.000Z`);
}

/** Coluna DATE → "YYYY-MM". */
export function dateToMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** "YYYY-MM-DD" → valor da coluna DATE, ou null se o dia não existe (31 de fevereiro). */
export function dayToDate(day: string): Date | null {
  const date = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day
    ? null
    : date;
}

/** Coluna DATE → "YYYY-MM-DD". */
export function dateToDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Instantes (UTC) em que o mês começa e termina (exclusivo) no fuso informado. */
export function monthRangeInTz(month: string, timeZone: string) {
  // Dia 15 ao meio-dia UTC: dentro do mês em qualquer fuso.
  const middle = (m: string) => new Date(`${m}-15T12:00:00.000Z`);
  return {
    start: startOfMonthInTz(middle(month), timeZone),
    end: startOfMonthInTz(middle(addMonths(month, 1)), timeZone),
  };
}
