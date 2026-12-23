"use client";

import { Money, StatCard } from "@/components/app/common";
import type { MonthSummary } from "@/lib/api/types";
import { coveredShare, resultMessage } from "@/lib/expenses";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "bg-muted text-muted-foreground",
  danger: "bg-destructive/10 text-destructive",
  success: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
} as const;

/** Do que são feitas as despesas: "contas R$ X · funcionários R$ Y · diárias R$ Z". */
function expensesHint({ bills, employees, daily }: MonthSummary["expenses"]): string {
  const parts = [
    bills > 0 && `contas ${formatMoney(bills)}`,
    employees > 0 && `funcionários ${formatMoney(employees)}`,
    daily > 0 && `diárias ${formatMoney(daily)}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Nada lançado.";
}

/**
 * Lucro bruto (das vendas), despesas e lucro líquido (depois das despesas) de um mês ou de um
 * intervalo de meses (`from` até `month`), só o dono. As despesas são as do mês inteiro,
 * inclusive no mês em andamento.
 */
export function MonthResult({
  result,
  month,
  currentMonth,
  from = month,
}: {
  result: MonthSummary;
  /** O mês (ou o último mês do intervalo). */
  month: string;
  currentMonth: string;
  /** Primeiro mês do intervalo; sem ele, um mês só. */
  from?: string;
}) {
  const single = from === month;
  const message = resultMessage(result, month, currentMonth, from);
  const covered = coveredShare(result);
  const showProgress =
    single && month === currentMonth && result.expenses.total > 0 && result.netProfit < 0;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Lucro bruto"
          value={<Money value={result.sales.profit} />}
          hint="Só das vendas, sem descontar as despesas. O fiado entra quando o cliente paga."
        />
        <StatCard
          label={single ? "Despesas do mês" : "Despesas do período"}
          value={<Money value={result.expenses.total} />}
          hint={expensesHint(result.expenses)}
        />
        <StatCard
          label="Lucro líquido"
          hint="O lucro bruto menos todas as despesas."
          value={<Money value={result.netProfit} />}
          tone={
            result.netProfit < 0 ? "danger" : result.expenses.total > 0 ? "success" : "default"
          }
        />
      </div>
      <div className={cn("rounded-lg px-3 py-2 text-sm", TONE[message.tone])} role="status">
        <p>{message.text}</p>
        {showProgress && (
          <div className="mt-2 flex items-center gap-2">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-background/70"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={covered}
              aria-label="Despesas já cobertas pelo lucro das vendas"
            >
              <div className="h-full rounded-full bg-current" style={{ width: `${covered}%` }} />
            </div>
            <span className="text-xs tabular-nums">{covered}% coberto</span>
          </div>
        )}
      </div>
    </div>
  );
}
