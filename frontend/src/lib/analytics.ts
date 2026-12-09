import type {
  AnalyticsSource,
  AnalyticsStatus,
  PlaceRow,
  UsageBucket,
} from "@/lib/api/types";
import { SUBSCRIPTION_STATUS_LABEL } from "@/lib/format";

export const ANALYTICS_STATUS_LABEL: Record<AnalyticsStatus, string> = {
  ...SUBSCRIPTION_STATUS_LABEL,
  TRIAL_EXPIRED: "Teste vencido",
};

export const SOURCE_LABEL: Record<AnalyticsSource, string> = {
  REPRESENTATIVE: "Representante",
  CUSTOMER: "Indicação de cliente",
  DIRECT: "Direto (sem código)",
};

export const USAGE_LABEL: Record<UsageBucket, string> = {
  WEEK: "Venderam nos últimos 7 dias",
  MONTH: "Entre 8 e 30 dias sem vender",
  STOPPED: "Mais de 30 dias sem vender",
  NEVER: "Nunca venderam",
};

export const STATE_NAME: Record<string, string> = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapá",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Pará",
  PB: "Paraíba",
  PR: "Paraná",
  PE: "Pernambuco",
  PI: "Piauí",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondônia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "São Paulo",
  SE: "Sergipe",
  TO: "Tocantins",
};

/** Nome do estado, ou "Sem endereço". */
export function stateName(state: string | null): string {
  return state ? (STATE_NAME[state] ?? state) : "Sem endereço";
}

/** "12,5%" */
export function formatShare(value: number): string {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

/** Taxa de conversão; quando ninguém decidiu ainda, um traço. */
export function formatRate(rate: number | null): string {
  return rate === null ? "—" : formatShare(rate);
}

/** Cidades de um estado (ou todas), as maiores primeiro. */
export function citiesOf(cities: PlaceRow[], state: string | null, limit = 10): PlaceRow[] {
  return cities.filter((c) => state === null || c.state === state).slice(0, limit);
}

/** Explica a conversão: "3 de 8 pagaram; 2 ainda estão no teste e não contam." */
export function conversionHint(stats: {
  signups: number;
  converted: number;
  undecided: number;
}): string {
  if (stats.signups === 0) return "Nenhum cadastro no período.";
  const base = `${stats.converted} de ${stats.signups} ${stats.converted === 1 ? "pagou" : "pagaram"}`;
  if (stats.undecided === 0) return `${base}.`;
  return `${base}; ${stats.undecided} ainda ${stats.undecided === 1 ? "não decidiu e não conta" : "não decidiram e não contam"} na taxa.`;
}
