"use client";

import { Trash2Icon } from "lucide-react";
import type { Dispatch } from "react";
import { Money } from "@/components/app/common";
import { Stepper } from "@/components/app/pos/stepper";
import { Button } from "@/components/ui/button";
import { capitalize, formatInt, packLabel, packPlural } from "@/lib/format";
import { type CartAction, type CartLine, lineTotal, lineUnits, packSizeOf } from "./cart";

/** Sem limite de estoque (orçamento não reserva nem baixa estoque). */
const NO_LIMIT = 1_000_000;

/**
 * Itens do carrinho, com os contadores da embalagem e das unidades. Usado no PDV e no orçamento.
 * `limitStock`: a venda não passa do estoque; o orçamento pode (a loja pode repor até a venda).
 */
export function CartLines({
  cart,
  dispatch,
  limitStock = true,
}: {
  cart: CartLine[];
  dispatch: Dispatch<CartAction>;
  limitStock?: boolean;
}) {
  return (
    <ul className="divide-y">
      {cart.map((line) => {
        const size = packSizeOf(line.item);
        const stock = limitStock ? line.item.stock : NO_LIMIT;
        return (
          <li key={line.item.id} className="py-2.5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{line.item.product.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  <Money value={line.item.price} /> cada
                  {line.item.packPrice !== null && size > 1 && (
                    <>
                      {" · "}
                      {packLabel(line.item.product.packName)} <Money value={line.item.packPrice} />
                    </>
                  )}
                  {line.item.product.bottleType && ` · ${line.item.product.bottleType.name}`}
                </p>
                {!limitStock && lineUnits(line) > line.item.stock && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Acima do estoque de hoje ({formatInt(line.item.stock)} un.)
                  </p>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remover ${line.item.product.name}`}
                onClick={() => dispatch({ type: "remove", id: line.item.id })}
              >
                <Trash2Icon />
              </Button>
            </div>
            <div className="mt-1.5 flex items-end justify-between gap-2">
              <div className="space-y-1">
                {size > 1 && (
                  <Stepper
                    label={`${capitalize(packPlural(line.item.product.packName))} de ${size}`}
                    name={`${capitalize(packPlural(line.item.product.packName))} de ${line.item.product.name}`}
                    value={line.packs ?? 0}
                    min={0}
                    max={Math.floor((stock - line.quantity) / size)}
                    onChange={(packs) => dispatch({ type: "setPacks", id: line.item.id, packs })}
                  />
                )}
                <Stepper
                  label={size > 1 ? "Unidades" : undefined}
                  name={`Quantidade de ${line.item.product.name}`}
                  value={line.quantity}
                  min={(line.packs ?? 0) > 0 ? 0 : 1}
                  max={stock - (line.packs ?? 0) * size}
                  onChange={(quantity) => dispatch({ type: "set", id: line.item.id, quantity })}
                />
              </div>
              <div className="text-right">
                {(line.packs ?? 0) > 0 && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatInt(lineUnits(line))} un.
                  </p>
                )}
                <Money value={lineTotal(line)} className="font-semibold" />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
