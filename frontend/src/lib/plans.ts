import type { Plan, PlanUsage } from "@/lib/api/types";
import { formatInt } from "@/lib/format";

type Limits = Pick<Plan, "maxStores" | "maxEmployees">;

/**
 * Resumo dos limites do plano (ex.: "até 3 lojas · até 25 funcionários"). Decidido pelo usuário em
 * 2026-11-27: o plano limita lojas e funcionários de uma só empresa; o responsável pela assinatura
 * não conta como funcionário.
 */
export function planLimits(plan: Limits): string {
  const stores =
    plan.maxStores === null
      ? "lojas ilimitadas"
      : plan.maxStores === 1
        ? "1 loja"
        : `até ${formatInt(plan.maxStores)} lojas`;
  const employees =
    plan.maxEmployees === null
      ? "funcionários ilimitados"
      : plan.maxEmployees === 1
        ? "1 funcionário"
        : `até ${formatInt(plan.maxEmployees)} funcionários`;
  return `${stores} · ${employees}`;
}

/** Quanto do plano está em uso (ex.: "2 de 3 lojas · 5 de 25 funcionários"). */
export function planUsageText(plan: Limits, usage: PlanUsage): string {
  const part = (used: number, max: number | null, one: string, many: string) =>
    max === null
      ? `${formatInt(used)} ${used === 1 ? one : many}`
      : `${formatInt(used)} de ${formatInt(max)} ${max === 1 ? one : many}`;
  return `${part(usage.stores, plan.maxStores, "loja", "lojas")} · ${part(
    usage.employees,
    plan.maxEmployees,
    "funcionário",
    "funcionários",
  )}`;
}

/**
 * O que a organização usa hoje cabe no plano? Mesma conta do backend (que confere de novo): o
 * downgrade é recusado com mais lojas ou mais funcionários do que o plano permite. Devolve o motivo
 * em texto quando não cabe.
 */
export function planFit(plan: Limits, usage: PlanUsage): string | null {
  if (plan.maxStores !== null && usage.stores > plan.maxStores) {
    return `Permite ${formatInt(plan.maxStores)} loja(s) e você tem ${formatInt(usage.stores)}.`;
  }
  if (plan.maxEmployees !== null && usage.employees > plan.maxEmployees) {
    return `Permite ${formatInt(plan.maxEmployees)} funcionário(s) e sua equipe tem ${formatInt(usage.employees)}.`;
  }
  return null;
}

/**
 * Planos que o dono pode escolher na troca: só os pagos (o gratuito é o do período de teste,
 * decisão do usuário), do mais barato ao mais caro.
 */
export function choosablePlans(plans: Plan[]): Plan[] {
  return plans.filter((p) => p.priceInCents > 0).sort((a, b) => a.priceInCents - b.priceInCents);
}
