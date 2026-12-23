"use client";

import { ChevronDownIcon, StoreIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { storesLabel, toggleStore } from "@/lib/report-period";

/**
 * Escolha das lojas de um relatório da empresa: todas (`null`), uma ou qualquer combinação. A
 * última loja marcada não pode ser desmarcada.
 */
export function StoreFilter({
  stores,
  value,
  onChange,
  id,
}: {
  stores: { storeId: string; storeName: string }[];
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  id?: string;
}) {
  const allIds = stores.map((s) => s.storeId);
  const checked = (storeId: string) => value === null || value.includes(storeId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button id={id} variant="outline" className="w-56 justify-between gap-2" />}
      >
        <span className="flex min-w-0 items-center gap-2">
          <StoreIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{storesLabel(value, stores)}</span>
        </span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onClick={() => onChange(null)} disabled={value === null}>
          Todas as lojas
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {stores.map((s) => (
          <DropdownMenuCheckboxItem
            key={s.storeId}
            checked={checked(s.storeId)}
            closeOnClick={false}
            disabled={value !== null && value.length === 1 && value[0] === s.storeId}
            onCheckedChange={() => onChange(toggleStore(value, s.storeId, allIds))}
          >
            <span className="truncate">{s.storeName}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
