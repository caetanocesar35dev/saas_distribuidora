import { SubscriptionStatus } from '@prisma/client';

/**
 * Contas da dashboard da plataforma, sem banco (decidido pelo usuário, 2026-12-02). Da distribuidora
 * só entram dados da conta (situação, plano, endereço) e o uso (última venda e quantas em 30 dias):
 * nunca valores de venda, lucro nem clientes dela.
 */

/** Situação mostrada: a da assinatura, com o teste vencido à parte. */
export type AnalyticsStatus = SubscriptionStatus | 'TRIAL_EXPIRED';

export const ANALYTICS_STATUSES: AnalyticsStatus[] = [
  'ACTIVE',
  'PAST_DUE',
  'EXEMPT',
  'TRIAL',
  'TRIAL_EXPIRED',
  'CANCELED',
];

export interface OrgFacts {
  id: string;
  name: string;
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  exemptUntil: Date | null;
  createdAt: Date;
  plan: { id: string; name: string; priceInCents: number };
  /** Quando pagou a 1ª vez (mensalidade ou compra); null = nunca pagou. */
  convertedAt: Date | null;
  /** Tem compra do sistema paga. */
  purchased: boolean;
  source: AnalyticsSource;
  representativeId: string | null;
  /** Resposta do cadastro; null = conta de antes da pergunta. */
  discoverySource: string | null;
  discoveryDetail: string | null;
  /** Lojas ativas, da mais antiga para a mais nova. */
  stores: { city: string | null; state: string | null }[];
}

export type AnalyticsSource = 'REPRESENTATIVE' | 'CUSTOMER' | 'DIRECT';

export function analyticsStatus(
  org: Pick<OrgFacts, 'status' | 'trialEndsAt'>,
  now: Date,
): AnalyticsStatus {
  return org.status === 'TRIAL' && org.trialEndsAt && org.trialEndsAt <= now
    ? 'TRIAL_EXPIRED'
    : org.status;
}

/** Pagante: mensalidade (em dia ou atrasada) ou comprou o sistema. Isenta parceira não conta. */
export function isPaying(org: Pick<OrgFacts, 'status' | 'purchased'>): boolean {
  return (
    org.status === 'ACTIVE' ||
    org.status === 'PAST_DUE' ||
    (org.purchased && org.status === 'EXEMPT')
  );
}

/** Porcentagem com 1 casa (0 quando não há total). */
export function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

/** Cidade sem diferença de acento, maiúscula ou espaço, para "São Paulo" e "SAO PAULO" somarem. */
export function cityKey(city: string): string {
  return city
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

const STATES = new Set(
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(
    ' ',
  ),
);

/** UF válida em maiúsculas, ou null. */
export function stateKey(state: string | null): string | null {
  const uf = state?.trim().toUpperCase() ?? '';
  return STATES.has(uf) ? uf : null;
}

/** "SAO PAULO" → "Sao Paulo": só quando veio toda em maiúsculas (consulta do CNPJ) ou minúsculas. */
function cityLabel(city: string): string {
  const clean = city.replace(/\s+/g, ' ').trim();
  if (clean !== clean.toUpperCase() && clean !== clean.toLowerCase())
    return clean;
  return clean
    .toLowerCase()
    .replace(
      /(^|[\s'-])(\p{L})/gu,
      (_, sep: string, l: string) => sep + l.toUpperCase(),
    )
    .replace(/ (De|Da|Do|Das|Dos|E) /g, (w) => w.toLowerCase());
}

export interface PlaceRow {
  /** UF; null = sem endereço. */
  state: string | null;
  city?: string;
  organizations: number;
  paying: number;
  stores: number;
  /** % das distribuidoras. */
  share: number;
}

/**
 * Distribuidoras por estado e por cidade. Cada uma conta UMA vez, no lugar da loja mais antiga com
 * endereço (as lojas de outros lugares entram em `stores`), então as porcentagens somam 100%.
 */
export function groupPlaces(orgs: OrgFacts[]): {
  byState: PlaceRow[];
  byCity: PlaceRow[];
} {
  const states = new Map<string, Omit<PlaceRow, 'share'>>();
  const cities = new Map<string, Omit<PlaceRow, 'share'>>();
  const at = (
    map: typeof states,
    key: string,
    base: { state: string | null; city?: string },
  ) => {
    let row = map.get(key);
    if (!row) {
      row = { ...base, organizations: 0, paying: 0, stores: 0 };
      map.set(key, row);
    }
    // O nome com acento vale mais que o sem ("São Paulo" e não "Sao Paulo").
    const plain = (city: string) => cityKey(city) === city.toUpperCase();
    if (base.city && row.city && plain(row.city) && !plain(base.city))
      row.city = base.city;
    return row;
  };
  const rowsFor = (place: { city: string | null; state: string | null }) => {
    const state = stateKey(place.state);
    const rows = [at(states, state ?? '', { state })];
    if (state && place.city?.trim())
      rows.push(
        at(cities, `${state}|${cityKey(place.city)}`, {
          state,
          city: cityLabel(place.city),
        }),
      );
    return rows;
  };

  for (const org of orgs) {
    for (const store of org.stores)
      for (const row of rowsFor(store)) row.stores += 1;
    const main = org.stores.find((s) => stateKey(s.state)) ?? {
      city: null,
      state: null,
    };
    for (const row of rowsFor(main)) {
      row.organizations += 1;
      if (isPaying(org)) row.paying += 1;
    }
  }

  const finish = (map: typeof states): PlaceRow[] =>
    [...map.values()]
      .map((row) => ({
        ...row,
        share: percent(row.organizations, orgs.length),
      }))
      .sort(
        (a, b) =>
          Number(a.state === null) - Number(b.state === null) ||
          b.organizations - a.organizations ||
          b.stores - a.stores ||
          `${a.state}${a.city}`.localeCompare(`${b.state}${b.city}`),
      );
  return { byState: finish(states), byCity: finish(cities) };
}

export interface ConversionStats {
  signups: number;
  converted: number;
  /** Ainda no período de teste (ou isentas sem compra): não decidiram. */
  undecided: number;
  /** % dos que já decidiram; null quando ninguém decidiu ainda. */
  rate: number | null;
}

/** Dos que se cadastraram, quantos pagaram. Quem ainda está no teste não derruba a taxa. */
export function conversion(orgs: OrgFacts[], now: Date): ConversionStats {
  const converted = orgs.filter((o) => o.convertedAt !== null).length;
  const undecided = orgs.filter((o) => {
    if (o.convertedAt !== null) return false;
    const status = analyticsStatus(o, now);
    return status === 'TRIAL' || status === 'EXEMPT';
  }).length;
  const decided = orgs.length - undecided;
  return {
    signups: orgs.length,
    converted,
    undecided,
    rate: decided > 0 ? percent(converted, decided) : null,
  };
}

export type UsageBucket = 'WEEK' | 'MONTH' | 'STOPPED' | 'NEVER';

/** Há quanto tempo foi a última venda: 7 dias, 30 dias, mais que isso, ou nunca vendeu. */
export function usageBucket(lastSaleAt: Date | null, now: Date): UsageBucket {
  if (!lastSaleAt) return 'NEVER';
  const days = (now.getTime() - lastSaleAt.getTime()) / 86_400_000;
  return days <= 7 ? 'WEEK' : days <= 30 ? 'MONTH' : 'STOPPED';
}
