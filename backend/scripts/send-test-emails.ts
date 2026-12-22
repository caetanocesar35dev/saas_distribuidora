/**
 * Envia de verdade os e-mails do sistema (redefinição de senha, convite, lembrete de assinatura,
 * boas-vindas, senha alterada, indicação confirmada, portal do representante, chave Pix alterada,
 * administradores da plataforma, senha redefinida pelo suporte, pagamento e compra confirmados, plano
 * alterado, assinatura cancelada e estoque baixo), com dados de exemplo, para conferir a configuração do SMTP e a aparência.
 *
 *   npm run mail:test -- destino@exemplo.com
 *
 * Sem destino, envia para o próprio EMAIL_USER. Usa as variáveis EMAIL_* do backend/.env. Os
 * links são de exemplo (não redefinem senha nem aceitam convite de ninguém).
 */
import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { validateEnv } from '../src/config/env';
import { MailService } from '../src/mail/mail.service';

async function main() {
  const env = validateEnv(process.env);
  if (!env.EMAIL_USER || !env.EMAIL_PASS) {
    console.error(
      'Preencha EMAIL_USER e EMAIL_PASS no backend/.env antes de testar o envio.',
    );
    process.exit(1);
  }
  const to = process.argv[2] ?? env.EMAIL_USER;
  const mail = new MailService(new ConfigService(env));
  const sample = `${env.APP_URL}/redefinir-senha?token=exemplo-sem-validade`;

  const results = [
    [
      'Redefinição de senha',
      await mail.sendPasswordReset(to, 'Maria Exemplo', sample),
    ],
    [
      'Convite',
      await mail.sendInvite(
        to,
        'Maria Exemplo',
        'Distribuidora Exemplo',
        'João Dono',
        sample,
      ),
    ],
    [
      'Convite (quem já tem conta)',
      await mail.sendInvite(
        to,
        'Maria Exemplo',
        'Distribuidora Exemplo',
        'João Dono',
        `${env.APP_URL}/login`,
        true,
      ),
    ],
    [
      'Lembrete de assinatura',
      await mail.sendSubscriptionReminder(
        to,
        'Maria Exemplo',
        'Seu período de teste termina em 3 dias',
        'Faltam 3 dias para o fim do seu período de teste. Assine um plano para continuar usando o sistema sem interrupção.',
      ),
    ],
    [
      'Boas-vindas',
      await mail.sendWelcome(
        to,
        'Maria Exemplo',
        'Distribuidora Exemplo',
        new Date(Date.now() + 14 * 86_400_000),
      ),
    ],
    ['Senha alterada', await mail.sendPasswordChanged(to, 'Maria Exemplo')],
    [
      'Indicação confirmada',
      await mail.sendReferralReward(
        to,
        'Maria Exemplo',
        'Bar do Zé Bebidas',
        2,
        20,
      ),
    ],
    [
      'Portal do representante',
      await mail.sendRepresentativeInvite(
        to,
        'Rafael Exemplo',
        'RAFAEL-REP',
        sample,
      ),
    ],
    [
      'Portal do representante (quem já tem conta)',
      await mail.sendRepresentativeInvite(
        to,
        'Rafael Exemplo',
        'RAFAEL-REP',
        `${env.APP_URL}/login`,
        true,
      ),
    ],
    [
      'Chave Pix alterada',
      await mail.sendPixKeyChanged(to, 'Rafael Exemplo', '4321'),
    ],
    [
      'Código para mexer nos administradores',
      await mail.sendAdminCode(
        to,
        'Maria Exemplo',
        '048213',
        'dar acesso de Administrador a João Exemplo (joao@exemplo.com)',
      ),
    ],
    [
      'Acesso à plataforma',
      await mail.sendAdminInvite(to, 'João Exemplo', 'Administrador', sample),
    ],
    [
      'Mudança nos administradores',
      await mail.sendAdminChanged(
        to,
        'Maria Exemplo',
        'João Exemplo (joao@exemplo.com) agora tem acesso à plataforma como Administrador.',
        'Maria Exemplo',
      ),
    ],
    [
      'Código para redefinir uma senha',
      await mail.sendPasswordResetCode(
        to,
        'Maria Exemplo',
        '731905',
        'redefinir a senha de Ana Exemplo (ana@exemplo.com)',
      ),
    ],
    [
      'Senha redefinida pelo suporte',
      await mail.sendPasswordResetByPlatform(to, 'Ana Exemplo'),
    ],
    [
      'Pagamento confirmado (mensalidade)',
      await mail.sendPaymentConfirmed(
        to,
        'Maria Exemplo',
        {
          organizationName: 'Distribuidora Exemplo',
          planName: 'Básico',
          amount: 'R$ 179,00',
          kind: 'subscription',
        },
        null,
      ),
    ],
    [
      'Compra confirmada',
      await mail.sendPaymentConfirmed(
        to,
        'Maria Exemplo',
        {
          organizationName: 'Distribuidora Exemplo',
          planName: 'Avançado',
          amount: 'R$ 8.964,00',
          kind: 'purchase',
          withdrawalDays: 7,
        },
        null,
      ),
    ],
    [
      'Plano alterado',
      await mail.sendPlanChanged(
        to,
        'Maria Exemplo',
        {
          organizationName: 'Distribuidora Exemplo',
          fromPlanName: 'Básico',
          toPlanName: 'Avançado',
          maxStores: 3,
          maxEmployees: 25,
          monthlyPrice: 'R$ 249,00',
          changedBy: 'owner',
        },
        null,
      ),
    ],
    [
      'Assinatura cancelada',
      await mail.sendSubscriptionCanceled(
        to,
        'Maria Exemplo',
        'Distribuidora Exemplo',
        null,
      ),
    ],
    [
      'Estoque baixo',
      await mail.sendLowStock(to, 'Maria Exemplo', 'exemplo', 'Loja Centro', [
        { name: 'Skol lata 350 ml', stock: 18, minStock: 48 },
        { name: 'Whisky 1 L', stock: 2, minStock: 3 },
      ]),
    ],
    [
      'PIN errado muitas vezes',
      await mail.sendAdminPinLocked(
        to,
        'Maria Exemplo',
        'João Exemplo (joao@exemplo.com)',
      ),
    ],
  ] as const;

  for (const [name, ok] of results)
    console.log(`${ok ? 'Enviado' : 'FALHOU '}  ${name} -> ${to}`);
  if (results.some(([, ok]) => !ok)) {
    console.error(
      'Algum envio falhou: veja a mensagem de erro acima (senha de app, usuário ou porta).',
    );
    process.exit(1);
  }
}

void main();
