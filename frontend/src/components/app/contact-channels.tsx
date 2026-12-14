import type { SVGProps } from "react";
import { INSTAGRAM_HANDLE, INSTAGRAM_URL, WHATSAPP_DISPLAY, whatsappUrl } from "@/content/contact";
import { cn } from "@/lib/utils";

/**
 * Cor dos botões que abrem o WhatsApp (somar ao `buttonVariants()` padrão, nunca ao outline). É um
 * verde mais escuro que o da marca (#25D366) porque o texto branco nele mal se lê; este passa no
 * contraste mínimo de leitura (4,5:1).
 */
export const WHATSAPP_BUTTON =
  "bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:border-emerald-700 focus-visible:ring-emerald-700/40 dark:bg-emerald-700 dark:hover:bg-emerald-600";

// A biblioteca de ícones não traz marcas: os dois logos ficam aqui.

export function WhatsAppIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

export function InstagramIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </svg>
  );
}

/** Os dois canais do suporte, lado a lado. */
export function ContactChannels({
  message,
  className,
}: {
  /** Mensagem que já vem escrita na conversa do WhatsApp. */
  message: string;
  className?: string;
}) {
  const channel =
    "flex min-w-0 items-center gap-3 rounded-lg border bg-background px-3 py-2.5 transition-colors hover:bg-muted/50";
  return (
    <div className={cn("grid gap-2 sm:grid-cols-2", className)}>
      <a href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer" className={channel}>
        <WhatsAppIcon className="size-5 shrink-0 text-emerald-600" />
        <span className="min-w-0">
          <span className="block text-sm font-medium">WhatsApp</span>
          <span className="block truncate text-xs text-muted-foreground">{WHATSAPP_DISPLAY}</span>
        </span>
      </a>
      <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={channel}>
        <InstagramIcon className="size-5 shrink-0 text-primary" />
        <span className="min-w-0">
          <span className="block text-sm font-medium">Instagram</span>
          <span className="block truncate text-xs text-muted-foreground">{INSTAGRAM_HANDLE}</span>
        </span>
      </a>
    </div>
  );
}
