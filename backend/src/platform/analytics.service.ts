import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditContext } from '../audit/audit-context';
import { addDays } from '../common/utils/time';
import { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { analyticsPeriod, AnalyticsPeriodQuery } from './analytics-period';
import {
  ANALYTICS_STATUSES,
  AnalyticsSource,
  analyticsStatus,
  cityKey,
  conversion,
  ConversionStats,
  groupPlaces,
  isPaying,
  OrgFacts,
  percent,
  UsageBucket,
  usageBucket,
} from './analytics-rules';

/** Quantas distribuidoras paradas a lista mostra. */
const INACTIVE_LIMIT = 20;
const CITY_LIMIT = 200;
const OTHERS_LIMIT = 20;

/**
 * Dashboard da plataforma (decidido pelo usuário, 2026-12-02). O suporte recebe tudo, menos dinheiro
 * e comissões (`includeMoney: false`). Da distribuidora, só dados da conta e o uso (última venda e
 * vendas em 30 dias): nunca valores, lucro nem clientes dela.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Com filtro (mês ou intervalo), a situação, o lugar, o plano, a origem, como conheceu e o uso são das
   * distribuidoras que se CADASTRARAM no período; pagamentos, compras, cancelamentos e vendas dos
   * representantes contam pela data em que aconteceram. Sem filtro, tudo.
   */
  async overview(
    query: AnalyticsPeriodQuery,
    includeMoney: boolean,
    now = new Date(),
  ) {
    const tz = this.config.get('APP_TIMEZONE', { infer: true });
    const all = await this.organizations();
    const first = all.reduce<Date | null>(
      (min, o) => (min === null || o.createdAt < min ? o.createdAt : min),
      null,
    );
    const period = analyticsPeriod(query, first, now, tz);
    const inPeriod = period.contains;

    const [purchases, allCanceled, usage] = await Promise.all([
      this.prisma.planPurchase.findMany({
        where: { status: 'PAID' },
        select: { organizationId: true, amountInCents: true, paidAt: true },
      }),
      this.cancellations(),
      this.usage(now),
    ]);
    const paidInPeriod = purchases.filter((p) => inPeriod(p.paidAt));
    const canceled = allCanceled.filter((at) => inPeriod(at));
    const orgs = all.filter((o) => inPeriod(o.createdAt));

    const count = (dates: (Date | null)[], bucket: string) =>
      dates.filter((d) => inPeriod(d) && period.bucketOf(d) === bucket).length;
    const signupDates = orgs.map((o) => o.createdAt);
    const conversionDates = all.map((o) => o.convertedAt);
    const series = period.buckets.map((bucket) => ({
      bucket,
      signups: count(signupDates, bucket),
      /** Pagaram pela 1ª vez (cadastradas em qualquer data). */
      converted: count(conversionDates, bucket),
      canceled: count(canceled, bucket),
      ...(includeMoney
        ? {
            purchasesInCents: paidInPeriod
              .filter((p) => period.bucketOf(p.paidAt!) === bucket)
              .reduce((sum, p) => sum + p.amountInCents, 0),
          }
        : {}),
    }));

    const paying = orgs.filter(isPaying);
    const monthly = (list: OrgFacts[]) =>
      list
        .filter((o) => o.status === 'ACTIVE' || o.status === 'PAST_DUE')
        .reduce((sum, o) => sum + o.plan.priceInCents, 0);

    return {
      period: {
        from: query.from ?? null,
        to: query.to ?? null,
        granularity: period.granularity,
      },
      totals: {
        /** Cadastradas no período. */
        organizations: orgs.length,
        /** De todas as datas, para comparar. */
        allOrganizations: all.length,
        stores: orgs.reduce((sum, o) => sum + o.stores.length, 0),
        paying: paying.length,
        inTrial: orgs.filter((o) => analyticsStatus(o, now) === 'TRIAL').length,
        /** Pagaram pela 1ª vez no período. */
        converted: conversionDates.filter((d) => inPeriod(d)).length,
        canceled: canceled.length,
      },
      /** Das que se cadastraram no período. */
      conversion: conversion(orgs, now),
      money: includeMoney
        ? {
            /** Estimada: mensalidades ativas e atrasadas, sem os descontos de indicação. */
            monthlyInCents: monthly(orgs),
            purchasesInCents: paidInPeriod.reduce(
              (sum, p) => sum + p.amountInCents,
              0,
            ),
            purchases: paidInPeriod.length,
          }
        : null,
      series,
      byStatus: ANALYTICS_STATUSES.map((status) => {
        const total = orgs.filter(
          (o) => analyticsStatus(o, now) === status,
        ).length;
        return { status, count: total, share: percent(total, orgs.length) };
      }),
      ...this.places(orgs),
      byPlan: this.byPlan(paying, monthly, includeMoney),
      bySource: this.bySource(orgs, now),
      ...this.discovery(orgs, now),
      representatives: await this.representatives(
        all,
        orgs,
        paidInPeriod,
        inPeriod,
        includeMoney,
        now,
      ),
      usage: this.usageView(orgs, usage, now),
    };
  }

  // ---- Partes ----------------------------------------------------------------------------------

  /** Como conheceram o sistema (resposta do cadastro); as contas antigas são "não informado". */
  private discovery(orgs: OrgFacts[], now: Date) {
    const groups = new Map<string | null, OrgFacts[]>();
    for (const org of orgs) {
      const list = groups.get(org.discoverySource) ?? [];
      list.push(org);
      groups.set(org.discoverySource, list);
    }
    const details = new Map<string, { text: string; count: number }>();
    for (const org of groups.get('OTHER') ?? []) {
      const text = org.discoveryDetail?.trim();
      if (!text) continue;
      const key = cityKey(text);
      const entry = details.get(key) ?? { text, count: 0 };
      entry.count += 1;
      details.set(key, entry);
    }
    return {
      byDiscovery: [...groups]
        .map(([source, list]) => ({
          source,
          share: percent(list.length, orgs.length),
          ...conversion(list, now),
        }))
        .sort(
          (a, b) =>
            Number(a.source === null) - Number(b.source === null) ||
            b.signups - a.signups ||
            String(a.source).localeCompare(String(b.source)),
        ),
      /** O que escreveram em "Outro", os mais comuns primeiro. */
      discoveryOthers: [...details.values()]
        .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text))
        .slice(0, OTHERS_LIMIT),
    };
  }

  private places(orgs: OrgFacts[]) {
    const { byState, byCity } = groupPlaces(orgs);
    return { byState, byCity: byCity.slice(0, CITY_LIMIT) };
  }

  /** Pagantes por plano. */
  private byPlan(
    paying: OrgFacts[],
    monthly: (list: OrgFacts[]) => number,
    includeMoney: boolean,
  ) {
    const plans = new Map<string, OrgFacts[]>();
    for (const org of paying)
      plans.set(org.plan.id, [...(plans.get(org.plan.id) ?? []), org]);
    return [...plans.values()]
      .map((list) => ({
        planId: list[0].plan.id,
        name: list[0].plan.name,
        paying: list.length,
        purchased: list.filter((o) => o.purchased && o.status === 'EXEMPT')
          .length,
        share: percent(list.length, paying.length),
        ...(includeMoney ? { monthlyInCents: monthly(list) } : {}),
      }))
      .sort((a, b) => b.paying - a.paying || a.name.localeCompare(b.name));
  }

  private bySource(signups: OrgFacts[], now: Date) {
    const sources: AnalyticsSource[] = ['REPRESENTATIVE', 'CUSTOMER', 'DIRECT'];
    return sources.map((source) => {
      const list = signups.filter((o) => o.source === source);
      return {
        source,
        share: percent(list.length, signups.length),
        ...conversion(list, now),
      };
    });
  }

  /** Ranking do período: quem trouxe mais vendas (1º pagamento) e cadastros. */
  private async representatives(
    orgs: OrgFacts[],
    signups: OrgFacts[],
    paidInPeriod: { organizationId: string; amountInCents: number }[],
    inPeriod: (date: Date | null) => date is Date,
    includeMoney: boolean,
    now: Date,
  ) {
    const reps = await this.audit.withDeleted(() =>
      this.prisma.salesRepresentative.findMany({
        select: {
          id: true,
          name: true,
          code: true,
          deletedAt: true,
          referrals: {
            where: { deletedAt: null },
            select: {
              status: true,
              confirmedAt: true,
              confirmedPurchaseId: true,
              commissionInCents: true,
            },
          },
        },
      }),
    );
    const purchasesOf = new Map<string, number>();
    for (const p of paidInPeriod)
      purchasesOf.set(
        p.organizationId,
        (purchasesOf.get(p.organizationId) ?? 0) + p.amountInCents,
      );

    return reps
      .map((rep) => {
        const mine = orgs.filter((o) => o.representativeId === rep.id);
        const stats: ConversionStats = conversion(
          signups.filter((o) => o.representativeId === rep.id),
          now,
        );
        const confirmed = rep.referrals.filter(
          (r) => r.status === 'CONFIRMED' && inPeriod(r.confirmedAt),
        );
        const bought = confirmed.filter((r) => r.confirmedPurchaseId).length;
        return {
          id: rep.id,
          name: rep.name,
          code: rep.code,
          removed: rep.deletedAt !== null,
          signups: stats.signups,
          rate: stats.rate,
          /** Vendas = indicados que pagaram pela 1ª vez no período. */
          sales: confirmed.length,
          bySubscription: confirmed.length - bought,
          byPurchase: bought,
          ...(includeMoney
            ? {
                monthlyInCents: mine
                  .filter(
                    (o) => o.status === 'ACTIVE' || o.status === 'PAST_DUE',
                  )
                  .reduce((sum, o) => sum + o.plan.priceInCents, 0),
                purchasesInCents: mine.reduce(
                  (sum, o) => sum + (purchasesOf.get(o.id) ?? 0),
                  0,
                ),
                commissionInCents: confirmed.reduce(
                  (sum, r) => sum + (r.commissionInCents ?? 0),
                  0,
                ),
              }
            : {}),
        };
      })
      .filter((r) => !r.removed || r.sales > 0 || r.signups > 0)
      .sort(
        (a, b) =>
          b.sales - a.sales ||
          b.signups - a.signups ||
          a.name.localeCompare(b.name),
      );
  }

  /** Uso de quem tem acesso completo: quem parou de vender aparece primeiro. */
  private usageView(
    orgs: OrgFacts[],
    usage: Map<string, { lastSaleAt: Date; sales30d: number }>,
    now: Date,
  ) {
    const rows = orgs
      .filter((o) => {
        const status = analyticsStatus(o, now);
        return status === 'TRIAL' || isPaying(o) || status === 'EXEMPT';
      })
      .map((o) => {
        const use = usage.get(o.id);
        const lastSaleAt = use?.lastSaleAt ?? null;
        return {
          organizationId: o.id,
          name: o.name,
          status: analyticsStatus(o, now),
          createdAt: o.createdAt,
          lastSaleAt,
          sales30d: use?.sales30d ?? 0,
          bucket: usageBucket(lastSaleAt, now),
        };
      });
    const buckets: UsageBucket[] = ['WEEK', 'MONTH', 'STOPPED', 'NEVER'];
    return {
      total: rows.length,
      buckets: buckets.map((bucket) => {
        const count = rows.filter((r) => r.bucket === bucket).length;
        return { bucket, count, share: percent(count, rows.length) };
      }),
      /** Mais de 30 dias sem vender, ou nunca vendeu: quem está parado há mais tempo primeiro. */
      inactive: rows
        .filter((r) => r.bucket === 'STOPPED' || r.bucket === 'NEVER')
        .sort(
          (a, b) =>
            (a.lastSaleAt ?? a.createdAt).getTime() -
            (b.lastSaleAt ?? b.createdAt).getTime(),
        )
        .slice(0, INACTIVE_LIMIT),
    };
  }

  // ---- Banco -----------------------------------------------------------------------------------

  private async organizations(): Promise<OrgFacts[]> {
    const [orgs, firstActive] = await Promise.all([
      this.prisma.organization.findMany({
        select: {
          id: true,
          name: true,
          subscriptionStatus: true,
          trialEndsAt: true,
          exemptUntil: true,
          createdAt: true,
          plan: { select: { id: true, name: true, priceInCents: true } },
          discoverySource: true,
          discoveryDetail: true,
          referredBy: {
            select: {
              representativeId: true,
              referrerOrganizationId: true,
              status: true,
              deletedAt: true,
            },
          },
          purchases: {
            where: { status: 'PAID', deletedAt: null },
            select: { paidAt: true },
            orderBy: { paidAt: 'asc' },
            take: 1,
          },
          companies: {
            where: { deletedAt: null },
            select: {
              stores: {
                where: { deletedAt: null },
                select: { city: true, state: true, createdAt: true },
              },
            },
          },
        },
      }),
      // Quando a assinatura ficou ativa pela 1ª vez (só leitura do histórico).
      this.prisma.$queryRaw<{ id: string; at: Date }[]>`
        SELECT id, MIN("historyStart") AS at
        FROM th_organization_history
        WHERE "subscriptionStatus" = 'ACTIVE'
        GROUP BY id`,
    ]);
    const activeAt = new Map(firstActive.map((r) => [r.id, r.at]));

    return orgs.map((o): OrgFacts => {
      const paidAt = o.purchases[0]?.paidAt ?? null;
      const dates = [activeAt.get(o.id) ?? null, paidAt].filter(
        (d) => d !== null,
      );
      const referral =
        o.referredBy &&
        !o.referredBy.deletedAt &&
        o.referredBy.status !== 'CANCELED'
          ? o.referredBy
          : null;
      return {
        id: o.id,
        name: o.name,
        status: o.subscriptionStatus,
        trialEndsAt: o.trialEndsAt,
        exemptUntil: o.exemptUntil,
        createdAt: o.createdAt,
        plan: o.plan,
        convertedAt:
          dates.length > 0
            ? new Date(Math.min(...dates.map((d) => d.getTime())))
            : null,
        purchased: o.purchases.length > 0,
        source: referral?.representativeId
          ? 'REPRESENTATIVE'
          : referral?.referrerOrganizationId
            ? 'CUSTOMER'
            : 'DIRECT',
        representativeId: referral?.representativeId ?? null,
        discoverySource: o.discoverySource,
        discoveryDetail: o.discoveryDetail,
        stores: o.companies
          .flatMap((c) => c.stores)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      };
    });
  }

  /** Datas em que assinaturas passaram para cancelada (só leitura do histórico). */
  private async cancellations(): Promise<Date[]> {
    const rows = await this.prisma.$queryRaw<{ at: Date }[]>`
      SELECT "historyStart" AS at
      FROM (
        SELECT "historyStart", "subscriptionStatus" AS status,
               LAG("subscriptionStatus") OVER (PARTITION BY id ORDER BY "historyStart") AS previous
        FROM th_organization_history
      ) h
      WHERE status = 'CANCELED'
        AND previous IS NOT NULL
        AND previous <> 'CANCELED'`;
    return rows.map((r) => r.at);
  }

  /** Só a data da última venda e quantas em 30 dias, por organização. Nenhum valor. */
  private async usage(now: Date) {
    const since = addDays(now, -30);
    const rows = await this.prisma.$queryRaw<
      { organizationId: string; lastSaleAt: Date; sales30d: bigint }[]
    >`
      SELECT c."organizationId" AS "organizationId",
             MAX(s."createdAt") AS "lastSaleAt",
             COUNT(*) FILTER (WHERE s."createdAt" >= ${since}) AS "sales30d"
      FROM tb_sales s
      JOIN tb_stores st ON st.id = s."storeId"
      JOIN tb_companies c ON c.id = st."companyId"
      WHERE s.status = 'COMPLETED' AND s."deletedAt" IS NULL
      GROUP BY c."organizationId"`;
    return new Map(
      rows.map((r) => [
        r.organizationId,
        { lastSaleAt: r.lastSaleAt, sales30d: Number(r.sales30d) },
      ]),
    );
  }
}
