"use client";

import { CheckIcon, CircleIcon } from "lucide-react";
import { PASSWORD_RULES } from "@/lib/password";
import { cn } from "@/lib/utils";

/**
 * Lista do que a senha nova precisa ter, marcando cada item enquanto a pessoa digita. Vai como `hint` do
 * `FormField` (some quando o campo mostra o erro, que diz o que falta).
 */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="space-y-0.5" aria-label="A senha precisa ter">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5",
              ok && "text-emerald-700 dark:text-emerald-400",
            )}
          >
            {ok ? (
              <CheckIcon className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CircleIcon className="size-2 shrink-0 mx-[3px]" aria-hidden="true" />
            )}
            {rule.label}
            <span className="sr-only">{ok ? " (ok)" : " (falta)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
