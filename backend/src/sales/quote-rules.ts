import { QuoteStatus } from '@prisma/client';
import { addDays, formatDayInTz, startOfDayInTz } from '../common/utils/time';

/** Validade padrão do orçamento (decisão do usuário, 2026-12-22). */
export const DEFAULT_QUOTE_DAYS = 7;

/** Situação mostrada: "Vencido" não é gravado, é o aberto que passou da validade. */
export type QuoteDisplayStatus = QuoteStatus | 'EXPIRED';

/** O fim do dia (AAAA-MM-DD) no fuso da aplicação: até quando o orçamento vale. */
export function quoteValidUntil(day: string, timeZone: string): Date {
  const start = startOfDayInTz(new Date(`${day}T12:00:00Z`), timeZone);
  const next = startOfDayInTz(addDays(start, 1.5), timeZone);
  return new Date(next.getTime() - 1);
}

/** O dia (AAAA-MM-DD) da validade padrão: hoje + 7, no fuso da aplicação. */
export function defaultQuoteDay(now: Date, timeZone: string): string {
  return formatDayInTz(addDays(now, DEFAULT_QUOTE_DAYS), timeZone);
}

export function isQuoteExpired(validUntil: Date, now: Date): boolean {
  return validUntil.getTime() < now.getTime();
}

export function quoteDisplayStatus(
  status: QuoteStatus,
  validUntil: Date,
  now: Date,
): QuoteDisplayStatus {
  return status === 'OPEN' && isQuoteExpired(validUntil, now)
    ? 'EXPIRED'
    : status;
}
