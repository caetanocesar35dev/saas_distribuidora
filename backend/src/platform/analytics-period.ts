import { BadRequestException } from '@nestjs/common';
import { addMonths, dayToDate, monthInTz } from '../common/utils/month';
import { addDays, formatDayInTz, startOfDayInTz } from '../common/utils/time';

/** Até quantos dias o gráfico mostra dia a dia; acima disso, mês a mês. */
export const MAX_DAILY_BUCKETS = 62;
/** Sem filtro, o gráfico mostra no máximo estes meses (os números contam tudo). */
const MAX_MONTHS = 60;

export interface AnalyticsPeriodQuery {
  /** Primeiro dia "AAAA-MM-DD"; vazio = desde o começo. */
  from?: string;
  /** Último dia, inclusive; vazio = até hoje. */
  to?: string;
}

export interface AnalyticsPeriod {
  /** Instantes do filtro (fim exclusivo). null = sem limite desse lado. */
  start: Date | null;
  end: Date | null;
  granularity: 'DAY' | 'MONTH';
  /** "AAAA-MM-DD" ou "AAAA-MM", em ordem. */
  buckets: string[];
  bucketOf: (date: Date) => string;
  contains: (date: Date | null) => date is Date;
}

/**
 * Período da dashboard (mês ou intervalo de dias, no fuso da aplicação). `firstDate` = a data mais
 * antiga que existe, para o gráfico sem filtro não começar em branco.
 */
export function analyticsPeriod(
  query: AnalyticsPeriodQuery,
  firstDate: Date | null,
  now: Date,
  timeZone: string,
): AnalyticsPeriod {
  const noon = (day: string) => {
    const date = dayToDate(day);
    if (!date) throw new BadRequestException(`O dia ${day} não existe.`);
    return new Date(date.getTime() + 12 * 3_600_000);
  };
  if (query.from && query.to && query.from > query.to)
    throw new BadRequestException(
      'O começo do período não pode ser depois do fim.',
    );
  const start = query.from ? startOfDayInTz(noon(query.from), timeZone) : null;
  const end = query.to
    ? startOfDayInTz(addDays(noon(query.to), 1), timeZone)
    : null;

  const today = formatDayInTz(now, timeZone);
  const lastDay = query.to && query.to < today ? query.to : today;
  const firstDay = query.from ?? formatDayInTz(firstDate ?? now, timeZone);
  const days =
    Math.round(
      (noon(lastDay).getTime() - noon(firstDay).getTime()) / 86_400_000,
    ) + 1;

  const daily = !!query.from && days <= MAX_DAILY_BUCKETS;
  const buckets: string[] = [];
  if (daily) {
    for (let i = 0; i < days; i++)
      buckets.push(formatDayInTz(addDays(noon(firstDay), i), timeZone));
  } else if (firstDay <= lastDay) {
    const lastMonth = lastDay.slice(0, 7);
    let month = firstDay.slice(0, 7);
    const oldest = addMonths(lastMonth, -(MAX_MONTHS - 1));
    if (month < oldest) month = oldest;
    for (; month <= lastMonth; month = addMonths(month, 1)) buckets.push(month);
  }

  return {
    start,
    end,
    granularity: daily ? 'DAY' : 'MONTH',
    buckets,
    bucketOf: (date) =>
      daily ? formatDayInTz(date, timeZone) : monthInTz(date, timeZone),
    contains: (date): date is Date =>
      date !== null &&
      (start === null || date >= start) &&
      (end === null || date < end),
  };
}
