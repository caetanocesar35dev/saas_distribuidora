"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";

/** Cores fixas por medida (a cor segue a medida, nunca a posição). */
export const SERIES_COLOR = {
  signups: "var(--primary)",
  converted: "oklch(0.55 0.13 245)",
  canceled: "oklch(0.5 0 0)",
  purchases: "var(--primary)",
} as const;

export interface Series {
  key: string;
  name: string;
  color: string;
}

/** Barras por mês, uma ou mais medidas na MESMA unidade. Legenda só com duas ou mais. */
export function MonthBars({
  data,
  series,
  format,
  label,
}: {
  data: Record<string, string | number>[];
  series: Series[];
  format: (value: number) => string;
  /** Descrição do gráfico para leitores de tela. */
  label: string;
}) {
  return (
    <div className="h-56 w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 8, top: 4, bottom: 0 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} minTickGap={12} />
          <YAxis
            tickLine={false}
            axisLine={false}
            fontSize={12}
            width={72}
            allowDecimals={false}
            tickFormatter={(v: number) => format(v)}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            formatter={(value, name) => [format(Number(value)), String(name)]}
          />
          {series.length > 1 && (
            <Legend
              formatter={(name) => <span className="text-sm text-foreground">{String(name)}</span>}
            />
          )}
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={s.color}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Nome, quantidade e % com uma barra fina. Uma medida só, numa cor só. */
export function ShareBar({
  label,
  share,
  className,
}: {
  label: string;
  share: number;
  className?: string;
}) {
  return (
    <div
      className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}
      role="img"
      aria-label={label}
      title={label}
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, share)}%` }} />
    </div>
  );
}
