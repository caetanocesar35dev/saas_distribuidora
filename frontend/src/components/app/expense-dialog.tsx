"use client";

import { useState } from "react";
import { FormField } from "@/components/app/form";
import { MoneyInput, SelectField } from "@/components/app/inputs";
import { SuggestInput } from "@/components/app/suggest-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ExpenseKind, ExpenseLine, ExpenseValueBody } from "@/lib/api/types";
import {
  BILL_SUGGESTIONS,
  EMPLOYEE_COST_SUGGESTIONS,
  formatPercent,
  parsePercent,
  suggestedPercent,
} from "@/lib/expenses";
import { ONE_OFF_SUGGESTIONS } from "@/lib/fixed-costs";
import { formatMonth, formatMonthShort } from "@/lib/months";

/** O que está sendo lançado: uma despesa nova ou o valor de uma que já existe. */
export type ExpenseTarget = {
  kind: ExpenseKind;
  line?: ExpenseLine;
  /** Pagamento só deste mês (13º pago, bônus): não repete nos outros meses. */
  oneOff?: boolean;
};

export interface ExpenseSubmit extends ExpenseValueBody {
  name: string;
}

type Scope = "from" | "only";
type Unit = "money" | "percent";

const TITLE: Record<ExpenseKind, string> = {
  BILL: "Lançar despesa",
  SALARY: "Lançar salário",
  EMPLOYEE_COST: "Adicionar custo",
};

/**
 * Lança uma despesa (conta da loja, salário ou custo do funcionário) ou muda o valor dela. O valor
 * vale do mês em diante, até mudar, ou só neste mês.
 */
export function ExpenseDialog({
  target,
  month,
  pending,
  onClose,
  onSubmit,
}: {
  target: ExpenseTarget | null;
  month: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (body: ExpenseSubmit) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <ExpenseForm
            key={`${target.kind}-${target.line?.id ?? "novo"}-${month}`}
            target={target}
            month={month}
            pending={pending}
            onClose={onClose}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ExpenseForm({
  target,
  month,
  pending,
  onClose,
  onSubmit,
}: {
  target: ExpenseTarget;
  month: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (body: ExpenseSubmit) => void;
}) {
  const { kind, line } = target;
  const oneOff = target.oneOff ?? line?.oneOff ?? false;
  const [name, setName] = useState(line?.name ?? (kind === "SALARY" ? "Salário" : ""));
  const [unit, setUnit] = useState<Unit>(line?.percent ? "percent" : "money");
  const [amount, setAmount] = useState<number | undefined>(
    line && line.percent === null && !line.ended ? line.amount : undefined,
  );
  const [percentText, setPercentText] = useState(
    line?.percent ? formatPercent(line.percent).replace("%", "") : "",
  );
  const [scope, setScope] = useState<Scope>(oneOff ? "only" : "from");

  const percent = parsePercent(percentText);
  const valid =
    name.trim() !== "" && (unit === "money" ? amount !== undefined : percent !== undefined);
  const canUsePercent = kind === "EMPLOYEE_COST";
  const title = oneOff ? "Lançar pagamento deste mês" : TITLE[kind];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSubmit({
          name: name.trim(),
          month,
          ...(unit === "money" ? { amount } : { percent }),
          ...(scope === "only" ? { onlyThisMonth: true } : {}),
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>{line ? `Mudar o valor: ${line.name}` : title}</DialogTitle>
        <DialogDescription>
          {oneOff
            ? `Conta só em ${formatMonth(month)}: não repete nos outros meses.`
            : line
              ? `Valor a partir de ${formatMonth(month)}. Os meses anteriores não mudam.`
              : `A partir de ${formatMonth(month)}. Para outro mês, feche e escolha o mês no topo.`}
        </DialogDescription>
      </DialogHeader>

      {!line && kind !== "SALARY" && (
        <FormField label="Nome" htmlFor="expense-name">
          <SuggestInput
            id="expense-name"
            autoFocus
            maxLength={60}
            placeholder={kind === "BILL" ? "Ex.: Aluguel" : oneOff ? "Ex.: Bônus" : "Ex.: FGTS"}
            suggestions={
              kind === "BILL"
                ? BILL_SUGGESTIONS
                : oneOff
                  ? ONE_OFF_SUGGESTIONS
                  : EMPLOYEE_COST_SUGGESTIONS.map((s) => s.name)
            }
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              // Encargo conhecido: já sugere a porcentagem (o dono confere).
              const suggested =
                canUsePercent && !oneOff ? suggestedPercent(e.target.value) : undefined;
              if (suggested !== undefined && amount === undefined && percentText === "") {
                setUnit("percent");
                setPercentText(formatPercent(suggested).replace("%", ""));
              }
            }}
          />
        </FormField>
      )}

      {canUsePercent && (
        <FormField label="Como é o valor" htmlFor="expense-unit">
          <SelectField<Unit>
            id="expense-unit"
            value={unit}
            onChange={setUnit}
            options={[
              { value: "money", label: "Em reais (R$)" },
              { value: "percent", label: "Porcentagem do salário (%)" },
            ]}
          />
        </FormField>
      )}

      {unit === "money" ? (
        <FormField label={oneOff ? "Valor" : "Valor por mês"} htmlFor="expense-amount">
          <MoneyInput
            id="expense-amount"
            autoFocus={!!line || kind === "SALARY"}
            value={amount}
            onChange={setAmount}
          />
        </FormField>
      ) : (
        <FormField
          label="Porcentagem do salário"
          htmlFor="expense-percent"
          hint="Muda sozinha quando o salário muda. Confira a porcentagem com o seu contador."
        >
          <div className="relative">
            <Input
              id="expense-percent"
              inputMode="decimal"
              autoComplete="off"
              className="pr-8 tabular-nums"
              placeholder="8"
              value={percentText}
              onChange={(e) => {
                if (/^[\d.,]*$/.test(e.target.value)) setPercentText(e.target.value);
              }}
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
              %
            </span>
          </div>
        </FormField>
      )}

      {!oneOff && (
        <FormField
          label="Vale para"
          htmlFor="expense-scope"
          hint={
            scope === "from"
              ? line?.nextChange
                ? `Vale até ${formatMonthShort(line.nextChange)}, que já tem outro valor.`
                : "Repete nos próximos meses até você mudar."
              : "Os outros meses não mudam."
          }
        >
          <SelectField<Scope>
            id="expense-scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "from", label: `De ${formatMonth(month)} em diante` },
              { value: "only", label: `Só em ${formatMonth(month)}` },
            ]}
          />
        </FormField>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid || pending}>
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
