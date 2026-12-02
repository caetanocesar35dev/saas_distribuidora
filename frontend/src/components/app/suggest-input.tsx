"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";

/** Texto com sugestões: aceita qualquer outro digitado. */
export function SuggestInput({
  suggestions,
  ...props
}: React.ComponentProps<typeof Input> & { suggestions: string[] }) {
  const listId = useId();
  return (
    <div>
      <Input list={listId} autoComplete="off" {...props} />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
