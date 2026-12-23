"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addMonths, currentMonth, formatMonthTitle } from "@/lib/months";

/** Escolha do mês com setas. Vai até o mês que vem (para programar um valor). */
export function MonthPicker({
  month,
  onChange,
  max = addMonths(currentMonth(), 1),
  label = "Mês",
}: {
  month: string;
  onChange: (month: string) => void;
  /** Último mês que dá para escolher. */
  max?: string;
  /** Nome do grupo (para quem usa leitor de tela, quando há mais de um na tela). */
  label?: string;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Mês anterior"
        disabled={month <= "2020-01"}
        onClick={() => onChange(addMonths(month, -1))}
      >
        <ChevronLeftIcon />
      </Button>
      <span className="min-w-40 text-center text-sm font-medium" aria-live="polite">
        {formatMonthTitle(month)}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Próximo mês"
        disabled={month >= max}
        onClick={() => onChange(addMonths(month, 1))}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
}
