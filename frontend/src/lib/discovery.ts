/**
 * Como a pessoa conheceu o sistema (pergunta do cadastro). Os códigos são os mesmos do backend
 * (`backend/src/auth/discovery.ts`): opção nova entra nos dois.
 */
export const DISCOVERY_OPTIONS = [
  { value: "REPRESENTATIVE", label: "Representante" },
  { value: "WORD_OF_MOUTH", label: "Ouvi dizer por outras pessoas" },
  { value: "GOOGLE", label: "Busca no Google" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "FACEBOOK", label: "Facebook" },
  { value: "TIKTOK", label: "TikTok" },
  { value: "YOUTUBE", label: "YouTube" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "ADVERTISING", label: "Propaganda (anúncio, rádio, panfleto)" },
  { value: "AI", label: "Inteligência artificial (ChatGPT etc.)" },
  { value: "EVENT", label: "Evento ou feira" },
  { value: "OTHER", label: "Outro" },
] as const;

export type DiscoverySource = (typeof DISCOVERY_OPTIONS)[number]["value"];

/** Nome da resposta; conta de antes da pergunta = "Não informado". */
export function discoveryLabel(source: string | null): string {
  if (source === null) return "Não informado";
  return DISCOVERY_OPTIONS.find((o) => o.value === source)?.label ?? source;
}

/** Marca do link do representante (`/cadastro?ref=CODIGO&via=representante`). */
export const VIA_REPRESENTATIVE = "representante";

/** Quem chega pelo link de um representante já vem com a resposta marcada (pode trocar). */
export function discoveryFromLink(via: string | null): DiscoverySource | "" {
  return via === VIA_REPRESENTATIVE ? "REPRESENTATIVE" : "";
}
