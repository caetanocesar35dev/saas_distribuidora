/**
 * Como a pessoa conheceu o sistema: pergunta obrigatória do cadastro (decidido pelo usuário,
 * 2026-12-02), só para as métricas da plataforma. A lista fica no código (o banco guarda o código como
 * texto): opção nova não muda o banco. Opção que já foi usada não sai da lista: as contas antigas
 * continuam com ela. Os nomes mostrados ficam no frontend (`src/lib/discovery.ts`).
 */
export const DISCOVERY_SOURCES = [
  'REPRESENTATIVE',
  'WORD_OF_MOUTH',
  'GOOGLE',
  'INSTAGRAM',
  'FACEBOOK',
  'TIKTOK',
  'YOUTUBE',
  'WHATSAPP',
  'ADVERTISING',
  'AI',
  'EVENT',
  'OTHER',
] as const;

export type DiscoverySource = (typeof DISCOVERY_SOURCES)[number];
