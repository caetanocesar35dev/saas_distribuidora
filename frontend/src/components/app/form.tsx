"use client";

import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Rótulo + campo + dica + mensagem de erro, no padrão de todos os formulários. */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {/* div, não p: a dica pode ser uma lista (ex.: o que a senha precisa ter), e lista dentro de
          parágrafo quebra a hidratação da página. */}
      {hint && !error && <div className="text-xs text-muted-foreground">{hint}</div>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
