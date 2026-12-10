import { TriangleAlertIcon } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { isRecentPixChange } from "@/lib/representative";
import { cn } from "@/lib/utils";

/**
 * Chave Pix do representante na plataforma, com o aviso quando ele mesmo a trocou pelo portal há
 * pouco (30 dias): antes de mandar o Pix, a plataforma confere se a troca faz sentido.
 */
export function PixKeyInfo({
  pixKey,
  changedAt,
  className,
}: {
  pixKey: string;
  changedAt: string | null;
  className?: string;
}) {
  const recent = isRecentPixChange(changedAt);
  return (
    <div className={cn("min-w-0", className)}>
      <p className="truncate" title={pixKey}>
        {pixKey}
      </p>
      {recent && changedAt && (
        <p className="mt-1 flex items-start gap-1 text-xs leading-snug font-medium text-amber-700 dark:text-amber-400">
          <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
          {/* Em duas linhas: numa linha só, o aviso invadia a coluna ao lado (Código). */}
          <span className="min-w-0">
            Trocada pelo representante
            <br />
            em {formatDateTime(changedAt)}
          </span>
        </p>
      )}
    </div>
  );
}
