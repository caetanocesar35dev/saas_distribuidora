/**
 * Templates dos e-mails do sistema. Cada função devolve assunto, texto puro e HTML.
 *
 * O HTML segue as regras de e-mail (não de site): layout em tabelas, estilos inline, largura
 * máxima de 560 px e botão "à prova de bala" (tabela com fundo), para sair igual no Gmail, no
 * Outlook e no celular. O texto puro vai junto para quem não abre HTML e ajuda a não cair no spam.
 * Todo texto variável passa por `escapeHtml`.
 */

export const APP_NAME = 'Minha Distribuidora Online';

/** Cor principal do sistema (a mesma `--primary` do frontend, âmbar). */
const PRIMARY = '#b45309';
const TEXT = '#18181b';
const MUTED = '#71717a';
const BORDER = '#e4e4e7';
const BACKGROUND = '#f4f4f5';
const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

interface Layout {
  subject: string;
  /** Resumo que aparece ao lado do assunto na caixa de entrada. */
  preheader: string;
  title: string;
  name: string;
  /** Parágrafos em texto puro (escapados aqui). */
  paragraphs: string[];
  /** Tabela simples depois dos parágrafos (textos escapados aqui). */
  table?: { columns: string[]; rows: string[][] };
  button?: { label: string; url: string };
  /** Observação em letra menor, abaixo do botão. */
  note?: string;
  /** Por que a pessoa recebeu o e-mail (rodapé). */
  reason: string;
}

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
}

function render(layout: Layout): EmailContent {
  const { button } = layout;
  const greeting = `Olá, ${layout.name}.`;

  const text = [
    greeting,
    '',
    ...layout.paragraphs.flatMap((p) => [p, '']),
    ...(layout.table
      ? [
          ...layout.table.rows.map(
            (row) =>
              `- ${row
                .map((cell, i) =>
                  i === 0 ? cell : `${layout.table!.columns[i]}: ${cell}`,
                )
                .join(' | ')}`,
          ),
          '',
        ]
      : []),
    ...(button ? [`${button.label}: ${button.url}`, ''] : []),
    ...(layout.note ? [layout.note, ''] : []),
    '--',
    `${APP_NAME}. ${layout.reason}`,
    'Esta é uma mensagem automática; não é preciso responder.',
  ].join('\n');

  const paragraph = (content: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${TEXT};">${content}</p>`;

  const cell = (content: string, header: boolean, align: string) =>
    `<td align="${align}" style="padding:8px 10px;border-bottom:1px solid ${BORDER};font-size:14px;line-height:20px;color:${header ? MUTED : TEXT};${header ? 'font-weight:600;' : ''}">${escapeHtml(content)}</td>`;
  const tableHtml = layout.table
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-collapse:collapse;">
  <tr>${layout.table.columns.map((c, i) => cell(c, true, i === 0 ? 'left' : 'right')).join('')}</tr>
  ${layout.table.rows.map((row) => `<tr>${row.map((c, i) => cell(c, false, i === 0 ? 'left' : 'right')).join('')}</tr>`).join('\n  ')}
</table>`
    : '';

  const buttonHtml = button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr>
    <td align="center" bgcolor="${PRIMARY}" style="border-radius:8px;">
      <a href="${escapeHtml(button.url)}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(button.label)}</a>
    </td>
  </tr>
</table>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:${MUTED};">Se o botão não funcionar, copie e cole este endereço no navegador:<br><a href="${escapeHtml(button.url)}" target="_blank" style="color:${PRIMARY};word-break:break-all;">${escapeHtml(button.url)}</a></p>`
    : '';

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(layout.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${BACKGROUND};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(layout.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BACKGROUND}">
  <tr>
    <td align="center" style="padding:32px 16px;font-family:${FONT};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
        <tr>
          <td style="padding:0 0 16px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td width="32" height="32" align="center" bgcolor="${PRIMARY}" style="border-radius:8px;font-size:18px;line-height:32px;">&#127866;</td>
                <td style="padding-left:10px;font-size:18px;font-weight:600;color:${TEXT};">${APP_NAME}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td bgcolor="#ffffff" style="padding:32px;border:1px solid ${BORDER};border-radius:12px;">
            <h1 style="margin:0 0 20px;font-size:20px;line-height:28px;font-weight:600;color:${TEXT};">${escapeHtml(layout.title)}</h1>
            ${paragraph(escapeHtml(greeting))}
            ${layout.paragraphs.map((p) => paragraph(escapeHtml(p))).join('\n            ')}
            ${tableHtml}
            ${buttonHtml}
            ${layout.note ? `<p style="margin:0;font-size:13px;line-height:20px;color:${MUTED};">${escapeHtml(layout.note)}</p>` : ''}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 8px 0;font-size:12px;line-height:18px;color:${MUTED};text-align:center;">
            ${escapeHtml(layout.reason)}<br>Esta é uma mensagem automática; não é preciso responder.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  return { subject: layout.subject, text, html };
}

export function passwordResetEmail(name: string, url: string): EmailContent {
  return render({
    subject: `Redefinição de senha - ${APP_NAME}`,
    preheader: 'Use o link para criar uma nova senha. Ele vale por 30 minutos.',
    title: 'Redefinir sua senha',
    name,
    paragraphs: [
      'Recebemos um pedido para redefinir a senha da sua conta. Para criar uma nova senha, use o botão abaixo.',
    ],
    button: { label: 'Criar nova senha', url },
    note: 'O link vale por 30 minutos e só pode ser usado uma vez. Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.',
    reason:
      'Você recebeu este e-mail porque alguém pediu para redefinir a senha desta conta.',
  });
}

/**
 * Convite para a equipe. Sem `hasAccount`, o link cria a senha (conta nova ou que nunca entrou);
 * com `hasAccount`, a pessoa já usa o sistema: o link é o login, com a senha que ela já tem.
 */
export function inviteEmail(
  name: string,
  companyName: string,
  invitedBy: string,
  url: string,
  hasAccount = false,
): EmailContent {
  const intro = `${invitedBy} convidou você para usar o sistema de ${companyName}: vendas, caixa, estoque e fiado.`;
  const reason = `Você recebeu este e-mail porque foi convidado para a equipe de ${companyName}.`;
  if (hasAccount) {
    return render({
      subject: `Convite para ${companyName} - ${APP_NAME}`,
      preheader: `${invitedBy} deu a você acesso ao sistema de ${companyName}.`,
      title: `Você foi convidado para ${companyName}`,
      name,
      paragraphs: [
        intro,
        `Você já tem conta no ${APP_NAME}: entre com o seu e-mail e a senha de sempre e escolha ${companyName} na lista de empresas.`,
      ],
      button: { label: 'Entrar no sistema', url },
      note: 'Esqueceu a senha? Na tela de entrada, clique em "Esqueci a senha". Se você não esperava este convite, pode ignorar este e-mail.',
      reason,
    });
  }
  return render({
    subject: `Convite para ${companyName} - ${APP_NAME}`,
    preheader: `${invitedBy} convidou você para usar o sistema de ${companyName}.`,
    title: `Você foi convidado para ${companyName}`,
    name,
    paragraphs: [intro, 'Para entrar, crie a sua senha pelo botão abaixo.'],
    button: { label: 'Criar minha senha e acessar', url },
    note: 'O convite vale por 7 dias. Se você não esperava este convite, pode ignorar este e-mail.',
    reason,
  });
}

/** Cadastro concluído: o fim do teste e os primeiros passos. */
export function welcomeEmail(
  name: string,
  companyName: string,
  trialEndsOn: string | null,
  url: string,
): EmailContent {
  return render({
    subject: `Bem-vindo! Sua conta de ${companyName} está pronta - ${APP_NAME}`,
    preheader: trialEndsOn
      ? `Seu teste grátis vai até ${trialEndsOn}. Veja os primeiros passos.`
      : 'Veja os primeiros passos para começar a usar o sistema.',
    title: 'Sua conta está pronta',
    name,
    paragraphs: [
      `A conta de ${companyName} foi criada.${trialEndsOn ? ` Você pode usar tudo de graça até ${trialEndsOn}, sem informar cartão.` : ''}`,
      'Para começar: 1) cadastre os seus produtos em Produtos; 2) faça a primeira venda em Vender (PDV), que o caixa abre sozinho; 3) convide a sua equipe em Painel da empresa › Equipe.',
      'No Início do sistema, o quadro Primeiros passos mostra o que falta. E o botão "?" de cada tela explica como ela funciona.',
    ],
    button: { label: 'Entrar no sistema', url },
    reason: 'Você recebeu este e-mail porque criou uma conta no sistema.',
  });
}

/** Aviso de segurança: a senha da conta mudou (troca, redefinição ou primeira senha do convite). */
export function passwordChangedEmail(name: string, url: string): EmailContent {
  return render({
    subject: `Sua senha foi alterada - ${APP_NAME}`,
    preheader: 'A senha da sua conta acabou de ser alterada.',
    title: 'Sua senha foi alterada',
    name,
    paragraphs: [
      'A senha da sua conta acabou de ser alterada, e as sessões abertas em outros aparelhos foram encerradas.',
      'Se foi você (inclusive ao criar a senha de um convite), não precisa fazer nada.',
    ],
    button: { label: 'Não fui eu: redefinir a senha', url },
    note: 'Se você não reconhece esta alteração, redefina a senha agora pelo botão e avise o dono da empresa.',
    reason:
      'Você recebeu este e-mail porque a senha desta conta foi alterada. É um aviso de segurança.',
  });
}

/** Quem indicou ganhou desconto: o indicado pagou a 1ª mensalidade. */
export function referralRewardEmail(
  name: string,
  referredName: string,
  months: number,
  percent: number,
  url: string,
): EmailContent {
  const period = `${months} ${months === 1 ? 'mês' : 'meses'} com ${percent}% de desconto`;
  return render({
    subject: `Você ganhou ${period} - ${APP_NAME}`,
    preheader: `${referredName} assinou pelo seu código de indicação.`,
    title: 'Sua indicação deu certo',
    name,
    paragraphs: [
      `${referredName} se cadastrou com o seu código de indicação e pagou a primeira mensalidade. Por isso você ganhou ${period} na sua assinatura.`,
      'O desconto vale nas próximas mensalidades e se soma aos que você já tem. Continue indicando: cada distribuidora que assinar pelo seu código dá mais desconto.',
    ],
    button: { label: 'Ver meus descontos', url },
    reason:
      'Você recebeu este e-mail porque alguém assinou o sistema pelo seu código de indicação.',
  });
}

/**
 * Acesso ao portal do representante. Sem `hasAccount`, o link cria a senha (conta nova ou que nunca
 * entrou); com `hasAccount`, a pessoa já usa o sistema e só entra com a senha de sempre.
 */
export function representativeInviteEmail(
  name: string,
  code: string,
  url: string,
  hasAccount = false,
): EmailContent {
  const intro = `Você agora tem acesso ao portal do representante do ${APP_NAME}. Nele você acompanha as distribuidoras que se cadastraram com o seu código (${code}), vê quanto tem a receber de comissão e o que já foi pago, e mantém a sua chave Pix atualizada.`;
  const reason =
    'Você recebeu este e-mail porque é representante do sistema e a plataforma liberou o seu acesso ao portal.';
  if (hasAccount) {
    return render({
      subject: `Seu acesso ao portal do representante - ${APP_NAME}`,
      preheader:
        'Entre com o seu e-mail e a senha de sempre para ver as suas indicações.',
      title: 'Portal do representante liberado',
      name,
      paragraphs: [
        intro,
        `Você já tem conta no ${APP_NAME}: entre com o seu e-mail e a senha de sempre e abra "Portal do representante" no menu do seu usuário.`,
      ],
      button: { label: 'Entrar no portal', url },
      note: 'Esqueceu a senha? Na tela de entrada, clique em "Esqueci a senha".',
      reason,
    });
  }
  return render({
    subject: `Seu acesso ao portal do representante - ${APP_NAME}`,
    preheader: 'Crie a sua senha para ver as suas indicações e comissões.',
    title: 'Portal do representante liberado',
    name,
    paragraphs: [intro, 'Para entrar, crie a sua senha pelo botão abaixo.'],
    button: { label: 'Criar minha senha e acessar', url },
    note: 'O link vale por 7 dias. Se ele vencer, peça um novo à plataforma.',
    reason,
  });
}

/**
 * Aviso de segurança: a chave Pix do representante mudou pelo portal. Mostra só o fim da chave
 * nova (`keyEnding`, ex.: os 4 últimos caracteres), para a pessoa reconhecer sem expor a chave toda.
 */
export function pixKeyChangedEmail(
  name: string,
  keyEnding: string,
  url: string,
): EmailContent {
  return render({
    subject: `Sua chave Pix foi alterada - ${APP_NAME}`,
    preheader: `A chave Pix para receber as comissões agora termina em ${keyEnding}.`,
    title: 'Sua chave Pix foi alterada',
    name,
    paragraphs: [
      `A chave Pix em que você recebe as comissões foi alterada pelo portal do representante. A nova chave termina em ${keyEnding}.`,
      'Se foi você, não precisa fazer nada: as próximas comissões vão para a nova chave.',
    ],
    button: { label: 'Não fui eu: redefinir a senha', url },
    note: 'Se você não reconhece esta alteração, redefina a senha agora pelo botão e avise a plataforma pelo WhatsApp do suporte, antes do próximo pagamento.',
    reason:
      'Você recebeu este e-mail porque a chave Pix da sua conta de representante foi alterada. É um aviso de segurança.',
  });
}

/**
 * Código para confirmar uma mudança nos administradores da plataforma. O código não vai no assunto
 * nem no resumo (aparecem na tela bloqueada do celular).
 */
export function adminCodeEmail(
  name: string,
  code: string,
  description: string,
  url: string,
): EmailContent {
  return render({
    subject: `Código de confirmação - ${APP_NAME}`,
    preheader: 'Confirme a mudança nos administradores da plataforma.',
    title: 'Confirme a mudança nos administradores',
    name,
    paragraphs: [
      `Você pediu para ${description}.`,
      `Código de confirmação: ${code}`,
      'O código vale por 10 minutos, serve uma vez e só para esta mudança.',
    ],
    button: { label: 'Não fui eu: redefinir a senha', url },
    note: 'Não passe este código para ninguém. Se você não pediu, alguém entrou na sua conta e sabe o PIN: redefina a senha agora e troque o PIN no servidor.',
    reason:
      'Você recebeu este e-mail porque é administrador da plataforma e uma mudança precisa da sua confirmação.',
  });
}

/** Código de 10 minutos para a plataforma redefinir a senha de um usuário (item 38 do a_fazer). */
export function passwordResetCodeEmail(
  name: string,
  code: string,
  description: string,
  url: string,
): EmailContent {
  return render({
    subject: `Código para redefinir uma senha - ${APP_NAME}`,
    preheader: 'Confirme a redefinição de senha pedida na plataforma.',
    title: 'Confirme a redefinição de senha',
    name,
    paragraphs: [
      `Você pediu para ${description}.`,
      `Código de confirmação: ${code}`,
      'O código vale por 10 minutos, serve uma vez e só para esta redefinição.',
    ],
    button: { label: 'Não fui eu: redefinir a minha senha', url },
    note: 'Não passe este código para ninguém. Se você não pediu, alguém entrou na sua conta: redefina a sua senha agora e avise os outros administradores.',
    reason:
      'Você recebeu este e-mail porque tem acesso à plataforma e uma redefinição de senha precisa da sua confirmação.',
  });
}

/** Aviso ao usuário: a plataforma redefiniu a senha dele (ele cria uma nova no próximo acesso). */
export function passwordResetByPlatformEmail(
  name: string,
  url: string,
): EmailContent {
  return render({
    subject: `Sua senha foi redefinida pelo suporte - ${APP_NAME}`,
    preheader: 'O suporte redefiniu a senha da sua conta.',
    title: 'Sua senha foi redefinida pelo suporte',
    name,
    paragraphs: [
      'A pedido, o suporte redefiniu a senha da sua conta, e as sessões abertas foram encerradas.',
      'A senha provisória foi passada pelo suporte. No primeiro acesso, o sistema pede para você criar uma senha nova.',
    ],
    button: { label: 'Entrar no sistema', url },
    note: 'Se você não pediu isso ao suporte, fale com a gente agora pelo WhatsApp.',
    reason:
      'Você recebeu este e-mail porque a senha desta conta foi redefinida. É um aviso de segurança.',
  });
}

/** Acesso à plataforma: link para criar a senha ou, se a pessoa já usa o sistema, o login. */
export function adminInviteEmail(
  name: string,
  roleName: string,
  url: string,
  hasAccount = false,
): EmailContent {
  const intro = `Você agora tem acesso à área da plataforma do ${APP_NAME} como ${roleName}.`;
  return render({
    subject: `Seu acesso à plataforma - ${APP_NAME}`,
    preheader: hasAccount
      ? 'Entre com o seu e-mail e a senha de sempre.'
      : 'Crie a sua senha para entrar.',
    title: 'Acesso à plataforma liberado',
    name,
    paragraphs: hasAccount
      ? [
          intro,
          'Você já tem conta: entre com o seu e-mail e a senha de sempre e abra "Área da plataforma" no menu do seu usuário.',
        ]
      : [intro, 'Para entrar, crie a sua senha pelo botão abaixo.'],
    button: {
      label: hasAccount ? 'Entrar no sistema' : 'Criar minha senha e acessar',
      url,
    },
    note: hasAccount
      ? 'Esqueceu a senha? Na tela de entrada, clique em "Esqueci a senha".'
      : 'O link vale por 7 dias. Se ele vencer, use "Esqueci a senha" na tela de entrada.',
    reason:
      'Você recebeu este e-mail porque um administrador deu a você acesso à plataforma.',
  });
}

/** Aviso de segurança: alguém ganhou, trocou de papel ou perdeu o acesso à plataforma. */
export function adminChangedEmail(
  name: string,
  text: string,
  changedBy: string,
  url: string,
): EmailContent {
  return render({
    subject: `Mudança nos administradores - ${APP_NAME}`,
    preheader: text,
    title: 'Mudança nos administradores da plataforma',
    name,
    paragraphs: [text, `Quem fez a mudança: ${changedBy}.`],
    button: { label: 'Ver os administradores', url },
    note: 'Se você não reconhece esta mudança, entre em contato com os outros administradores agora e troque o PIN no servidor.',
    reason:
      'Você recebeu este e-mail porque tem (ou tinha) acesso à plataforma. É um aviso de segurança.',
  });
}

/** Aviso de segurança: 5 PINs errados seguidos ao mexer nos administradores. */
export function adminPinLockedEmail(
  name: string,
  who: string,
  url: string,
): EmailContent {
  return render({
    subject: `PIN errado muitas vezes - ${APP_NAME}`,
    preheader: 'Alguém tentou mexer nos administradores com o PIN errado.',
    title: 'PIN errado muitas vezes',
    name,
    paragraphs: [
      `A conta de ${who} errou o PIN 5 vezes ao tentar mexer nos administradores da plataforma. Novas tentativas dela ficam travadas por 15 minutos.`,
      'Se foi você, não precisa fazer nada.',
    ],
    button: { label: 'Ver os administradores', url },
    note: 'Se ninguém reconhece, a senha dessa conta pode ter vazado: redefina a senha dela e avise os outros administradores.',
    reason:
      'Você recebeu este e-mail porque é administrador da plataforma. É um aviso de segurança.',
  });
}

export function subscriptionReminderEmail(
  name: string,
  subject: string,
  body: string,
  url: string,
): EmailContent {
  return render({
    subject,
    preheader: body,
    title: subject,
    name,
    paragraphs: [body],
    button: { label: 'Acessar o sistema', url },
    reason:
      'Você recebeu este e-mail porque é o responsável pela assinatura desta conta.',
  });
}

/** Limites do plano em texto ("3 lojas e 25 funcionários"). */
function planLimits(
  maxStores: number | null,
  maxEmployees: number | null,
): string {
  const count = (n: number | null, one: string, many: string) =>
    n === null ? `${many} sem limite` : `até ${n} ${n === 1 ? one : many}`;
  return `${count(maxStores, 'loja', 'lojas')} e ${count(maxEmployees, 'funcionário', 'funcionários')}`;
}

export interface PaymentConfirmedInfo {
  organizationName: string;
  planName: string;
  /** Valor já formatado (ex.: "R$ 179,00"). */
  amount: string;
  /**
   * `subscription`: mensalidade (o valor é o da mensalidade do plano); `purchase`: compra do sistema
   * (pagamento único, o valor pago); `upgrade`: diferença paga para subir o plano comprado.
   */
  kind: 'subscription' | 'purchase' | 'upgrade';
  /** Plano comprado antes, na subida de plano. */
  fromPlanName?: string | null;
  /** Dias para desistir da compra com o valor inteiro de volta (termos de uso). */
  withdrawalDays?: number;
}

/**
 * Pagamento confirmado: a mensalidade (enquanto não há cobrança automática, quando a plataforma põe
 * a assinatura em Ativa) ou a compra do sistema (Plataforma › Compras). Não é nota fiscal.
 */
export function paymentConfirmedEmail(
  name: string,
  info: PaymentConfirmedInfo,
  url: string,
): EmailContent {
  const reason =
    'Você recebeu este e-mail porque é o responsável pela assinatura desta conta.';
  const note =
    'Guarde este e-mail como comprovante do pagamento. Ele não é nota fiscal.';
  if (info.kind === 'subscription') {
    return render({
      subject: `Pagamento confirmado - ${APP_NAME}`,
      preheader: `Recebemos o pagamento da assinatura de ${info.organizationName}.`,
      title: 'Pagamento confirmado',
      name,
      paragraphs: [
        `Recebemos o pagamento da assinatura de ${info.organizationName}. Obrigado!`,
        `Plano: ${info.planName}, ${info.amount} por mês.`,
        'O acesso completo ao sistema está liberado.',
      ],
      button: { label: 'Ver minha assinatura', url },
      note,
      reason,
    });
  }
  const what =
    info.kind === 'upgrade' && info.fromPlanName
      ? `a subida do plano ${info.fromPlanName} para o plano ${info.planName}`
      : `a compra do plano ${info.planName}`;
  const withdrawal = info.withdrawalDays
    ? ` Se mudar de ideia, você pode desistir em até ${info.withdrawalDays} dias a partir de hoje e receber o valor inteiro de volta: é só falar com o suporte pelo WhatsApp.`
    : '';
  return render({
    subject: `Compra confirmada - ${APP_NAME}`,
    preheader: `Recebemos o pagamento de ${what}.`,
    title: 'Compra confirmada',
    name,
    paragraphs: [
      `Recebemos o pagamento de ${what}, para ${info.organizationName}. Obrigado!`,
      `Valor pago: ${info.amount}, pagamento único.`,
      `A partir de agora a sua conta não paga mais mensalidade e fica com o plano ${info.planName}.${withdrawal}`,
    ],
    button: { label: 'Ver minha assinatura', url },
    note,
    reason,
  });
}

export interface PlanChangedInfo {
  organizationName: string;
  fromPlanName: string;
  toPlanName: string;
  /** null = sem limite. */
  maxStores: number | null;
  maxEmployees: number | null;
  /** Mensalidade do plano novo, formatada; null quando a conta não paga mensalidade (isenta). */
  monthlyPrice: string | null;
  /** Quem trocou: o próprio responsável ou a plataforma (ajuste manual). */
  changedBy: 'owner' | 'platform';
}

/** Plano alterado: pelo próprio responsável (Assinatura › Planos) ou pela plataforma. */
export function planChangedEmail(
  name: string,
  info: PlanChangedInfo,
  url: string,
): EmailContent {
  const who =
    info.changedBy === 'owner'
      ? `O plano de ${info.organizationName} foi alterado`
      : `A nossa equipe alterou o plano de ${info.organizationName}`;
  const price = info.monthlyPrice
    ? `O valor novo, ${info.monthlyPrice} por mês, vale a partir da próxima mensalidade.`
    : 'A sua conta continua sem mensalidade.';
  return render({
    subject: `Plano alterado para ${info.toPlanName} - ${APP_NAME}`,
    preheader: `${info.fromPlanName} → ${info.toPlanName}. Os limites novos já valem.`,
    title: 'Seu plano foi alterado',
    name,
    paragraphs: [
      `${who}: de ${info.fromPlanName} para ${info.toPlanName}.`,
      `Os limites novos já valem: ${planLimits(info.maxStores, info.maxEmployees)}. ${price}`,
    ],
    button: { label: 'Ver minha assinatura', url },
    note:
      info.changedBy === 'owner'
        ? 'Se não foi você que trocou o plano, troque a sua senha e fale com o suporte pelo WhatsApp.'
        : 'Se tiver alguma dúvida sobre a mudança, fale com o suporte pelo WhatsApp.',
    reason:
      'Você recebeu este e-mail porque é o responsável pela assinatura desta conta.',
  });
}

/** Assinatura cancelada: o que continua liberado (somente leitura) e como voltar. */
export function subscriptionCanceledEmail(
  name: string,
  organizationName: string,
  url: string,
): EmailContent {
  return render({
    subject: `Assinatura cancelada - ${APP_NAME}`,
    preheader: `A assinatura de ${organizationName} foi cancelada. Seus dados continuam guardados.`,
    title: 'Sua assinatura foi cancelada',
    name,
    paragraphs: [
      `A assinatura de ${organizationName} foi cancelada, e não haverá novas cobranças.`,
      'Os seus dados continuam guardados e o sistema fica em somente leitura: você e a sua equipe ainda podem entrar e consultar vendas, estoque, clientes e painéis, e fechar o caixa que estava aberto. Vender, mexer no estoque e receber fiado ficam bloqueados.',
      'Para voltar a usar tudo, é só assinar de novo: abra Assinatura no sistema ou fale com o suporte pelo WhatsApp. Tudo continua do jeito que você deixou.',
    ],
    button: { label: 'Ver minha assinatura', url },
    note: 'Se você não pediu o cancelamento, fale com o suporte pelo WhatsApp.',
    reason:
      'Você recebeu este e-mail porque é o responsável pela assinatura desta conta.',
  });
}

export interface LowStockItem {
  name: string;
  stock: number;
  minStock: number;
}

/**
 * Estoque baixo (decisão do usuário, 2026-12-18): os produtos da loja que chegaram ao mínimo, num
 * e-mail só. Nunca mostra custo.
 */
export function lowStockEmail(
  name: string,
  storeName: string,
  items: LowStockItem[],
  url: string,
): EmailContent {
  const one = items.length === 1;
  const fmt = (n: number) => n.toLocaleString('pt-BR');
  return render({
    subject: one
      ? `Estoque baixo: ${items[0].name} - ${storeName}`
      : `Estoque baixo: ${items.length} produtos - ${storeName}`,
    preheader: one
      ? `${items[0].name} está com ${fmt(items[0].stock)} em estoque na ${storeName}.`
      : `${items.length} produtos chegaram ao estoque mínimo na ${storeName}.`,
    title: one ? 'Um produto está acabando' : 'Produtos acabando',
    name,
    paragraphs: [
      one
        ? `Este produto chegou ao estoque mínimo na loja ${storeName}:`
        : `Estes produtos chegaram ao estoque mínimo na loja ${storeName}:`,
    ],
    table: {
      columns: ['Produto', 'Em estoque', 'Mínimo'],
      rows: items.map((i) => [i.name, fmt(i.stock), fmt(i.minStock)]),
    },
    button: { label: 'Ver o estoque', url },
    note: 'Cada produto só avisa de novo depois de reposto acima do mínimo. O mínimo da loja fica em Configurações e o de cada produto, no Estoque.',
    reason:
      'Você recebeu este e-mail porque o aviso de estoque baixo está ligado para você. Para desligar, abra Configurações › Estoque baixo no sistema.',
  });
}
