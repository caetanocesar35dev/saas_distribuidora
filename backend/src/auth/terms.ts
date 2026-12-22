/**
 * Versão em vigor dos termos de uso e da política de privacidade. É gravada em
 * `User.termsVersion` no cadastro, junto com a data do aceite (`termsAcceptedAt`).
 *
 * Mudou o texto das páginas `/termos` ou `/privacidade` do frontend? Troque esta versão **e**
 * `TERMS_VERSION` em `frontend/src/content/legal.ts` (as duas precisam ser iguais).
 */
export const TERMS_VERSION = '2026-12-16';

/**
 * Dias para desistir da compra do sistema com o valor inteiro de volta, contados da confirmação do
 * pagamento (termos de uso, item 4). Citado no e-mail de compra confirmada; o mesmo número de
 * `LEGAL_DEADLINES.purchaseWithdrawalDays` em `frontend/src/content/legal.ts`.
 */
export const PURCHASE_WITHDRAWAL_DAYS = 7;
