import type { ExpenseLine, MonthSummary } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { formatMonthShort } from "@/lib/months";

/** Sugestões de nome (dá para digitar qualquer outro). */
export const BILL_SUGGESTIONS = [
  "Aluguel",
  "Luz",
  "Água",
  "Internet",
  "Telefone",
  "Contador",
  "Impostos (DAS)",
  "Taxa da maquininha",
  "Combustível",
  "Limpeza",
  "Segurança",
  "Manutenção",
];

export const JOB_TITLE_SUGGESTIONS = [
  "Atendente",
  "Caixa",
  "Gerente",
  "Entregador",
  "Motorista",
  "Ajudante",
  "Estoquista",
  "Faxineira",
  "Segurança",
];

/**
 * Encargos e benefícios comuns. A porcentagem é só um ponto de partida para o dono conferir: o
 * sistema não faz folha de pagamento.
 */
export const EMPLOYEE_COST_SUGGESTIONS: { name: string; percent?: number }[] = [
  { name: "FGTS", percent: 8 },
  { name: "13º salário", percent: 8.33 },
  { name: "Férias", percent: 11.11 },
  { name: "Vale-transporte" },
  { name: "Vale-refeição" },
  { name: "Cesta básica" },
  { name: "Plano de saúde" },
  { name: "Bônus" },
  { name: "Horas extras" },
];

export function suggestedPercent(name: string): number | undefined {
  const key = name.trim().toLowerCase();
  return EMPLOYEE_COST_SUGGESTIONS.find((s) => s.name.toLowerCase() === key)?.percent;
}

/** De onde vem o valor que vale no mês visto. */
export function valueOrigin(line: ExpenseLine, month: string): string {
  if (line.ended) return "encerrada neste mês";
  const until = line.nextChange ? `, muda em ${formatMonthShort(line.nextChange)}` : "";
  return line.since === month
    ? `valor deste mês${until}`
    : `repetido de ${formatMonthShort(line.since)}${until}`;
}

/** "8%" ou "8,33%". */
export function formatPercent(value: number): string {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

/** "8,33" → 8.33; texto inválido, zero ou mais de 2 casas → undefined. */
export function parsePercent(text: string): number | undefined {
  const clean = text.trim().replace("%", "").trim();
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(clean)) return undefined;
  const value = Number(clean.replace(",", "."));
  return value > 0 && value <= 1000 ? value : undefined;
}

export interface ResultMessage {
  tone: "neutral" | "danger" | "success";
  text: string;
}

/**
 * Frase que explica o resultado para o dono. Num intervalo de meses (`from` antes de `month`, que é
 * o último), fala do período inteiro.
 */
export function resultMessage(
  result: MonthSummary,
  month: string,
  currentMonth: string,
  from: string = month,
): ResultMessage {
  if (from !== month) return rangeMessage(result, month, currentMonth);
  if (result.expenses.total === 0) {
    return {
      tone: "neutral",
      text: "Nenhuma despesa lançada neste mês: o lucro depois das despesas só é verdadeiro com elas.",
    };
  }
  const gap = formatMoney(Math.abs(result.netProfit));
  if (month > currentMonth) {
    return { tone: "neutral", text: `Este mês ainda não começou: as despesas previstas somam ${formatMoney(result.expenses.total)}.` };
  }
  if (month === currentMonth) {
    return result.netProfit < 0
      ? { tone: "danger", text: `Faltam ${gap} de lucro para cobrir as despesas do mês.` }
      : { tone: "success", text: `As despesas do mês inteiro já estão cobertas. Até agora, sobraram ${gap}.` };
  }
  return result.netProfit < 0
    ? { tone: "danger", text: `Neste mês, as despesas passaram do lucro bruto em ${gap}.` }
    : { tone: "success", text: `Neste mês, sobraram ${gap} depois das despesas.` };
}

function rangeMessage(result: MonthSummary, to: string, currentMonth: string): ResultMessage {
  if (result.expenses.total === 0) {
    return {
      tone: "neutral",
      text: "Nenhuma despesa lançada no período: o lucro líquido só é verdadeiro com elas.",
    };
  }
  const gap = formatMoney(Math.abs(result.netProfit));
  const note = to >= currentMonth ? " O mês atual entra com as despesas do mês inteiro." : "";
  return result.netProfit < 0
    ? { tone: "danger", text: `No período, as despesas passaram do lucro bruto em ${gap}.${note}` }
    : { tone: "success", text: `No período, sobraram ${gap} depois das despesas.${note}` };
}

/** Quanto das despesas o lucro das vendas já cobre (0 a 100). */
export function coveredShare(result: MonthSummary): number {
  if (result.expenses.total <= 0) return 100;
  const share = Math.floor((result.sales.profit / result.expenses.total) * 100);
  return Math.min(100, Math.max(0, share));
}
