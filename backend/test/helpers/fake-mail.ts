import { formatDateBr, MailMessage } from '../../src/mail/mail.service';
import {
  adminChangedEmail,
  adminCodeEmail,
  adminInviteEmail,
  adminPinLockedEmail,
  inviteEmail,
  LowStockItem,
  lowStockEmail,
  passwordChangedEmail,
  passwordResetByPlatformEmail,
  passwordResetCodeEmail,
  passwordResetEmail,
  paymentConfirmedEmail,
  PaymentConfirmedInfo,
  planChangedEmail,
  PlanChangedInfo,
  pixKeyChangedEmail,
  referralRewardEmail,
  representativeInviteEmail,
  subscriptionCanceledEmail,
  subscriptionReminderEmail,
  welcomeEmail,
} from '../../src/mail/templates';

const subscriptionUrl = (companyId: string | null) =>
  companyId
    ? `http://localhost:3000/empresa/${companyId}/assinatura`
    : 'http://localhost:3000/login';

/**
 * Substitui o MailService nos testes: guarda as mensagens em vez de enviá-las. Usa os mesmos
 * templates do envio real, então os testes também passam pelos textos de verdade.
 */
export class FakeMailService {
  sent: MailMessage[] = [];

  async send(message: MailMessage) {
    this.sent.push(message);
    return true;
  }

  sendPasswordReset(to: string, name: string, url: string) {
    return this.send({ to, ...passwordResetEmail(name, url) });
  }

  sendInvite(
    to: string,
    name: string,
    companyName: string,
    invitedBy: string,
    url: string,
    hasAccount = false,
  ) {
    return this.send({
      to,
      ...inviteEmail(name, companyName, invitedBy, url, hasAccount),
    });
  }

  sendSubscriptionReminder(
    to: string,
    name: string,
    subject: string,
    body: string,
  ) {
    return this.send({
      to,
      ...subscriptionReminderEmail(
        name,
        subject,
        body,
        'http://localhost:3000/login',
      ),
    });
  }

  sendWelcome(
    to: string,
    name: string,
    companyName: string,
    trialEndsAt: Date | null,
  ) {
    return this.send({
      to,
      ...welcomeEmail(
        name,
        companyName,
        trialEndsAt ? formatDateBr(trialEndsAt, 'America/Sao_Paulo') : null,
        'http://localhost:3000/login',
      ),
    });
  }

  sendPasswordChanged(to: string, name: string) {
    return this.send({
      to,
      ...passwordChangedEmail(name, 'http://localhost:3000/esqueci-a-senha'),
    });
  }

  sendReferralReward(
    to: string,
    name: string,
    referredName: string,
    months: number,
    percent: number,
  ) {
    return this.send({
      to,
      ...referralRewardEmail(
        name,
        referredName,
        months,
        percent,
        'http://localhost:3000/indique',
      ),
    });
  }

  sendRepresentativeInvite(
    to: string,
    name: string,
    code: string,
    url: string,
    hasAccount = false,
  ) {
    return this.send({
      to,
      ...representativeInviteEmail(name, code, url, hasAccount),
    });
  }

  sendPixKeyChanged(to: string, name: string, keyEnding: string) {
    return this.send({
      to,
      ...pixKeyChangedEmail(
        name,
        keyEnding,
        'http://localhost:3000/esqueci-a-senha',
      ),
    });
  }

  /** Código de 10 minutos para confirmar uma mudança nos administradores da plataforma. */
  sendPasswordResetCode(
    to: string,
    name: string,
    code: string,
    description: string,
  ) {
    return this.send({
      to,
      ...passwordResetCodeEmail(
        name,
        code,
        description,
        'http://localhost:3000/esqueci-a-senha',
      ),
    });
  }

  sendPasswordResetByPlatform(to: string, name: string) {
    return this.send({
      to,
      ...passwordResetByPlatformEmail(name, 'http://localhost:3000/login'),
    });
  }

  sendAdminCode(to: string, name: string, code: string, description: string) {
    return this.send({
      to,
      ...adminCodeEmail(
        name,
        code,
        description,
        'http://localhost:3000/esqueci-a-senha',
      ),
    });
  }

  sendAdminInvite(
    to: string,
    name: string,
    roleName: string,
    url: string,
    hasAccount = false,
  ) {
    return this.send({
      to,
      ...adminInviteEmail(name, roleName, url, hasAccount),
    });
  }

  sendAdminChanged(to: string, name: string, text: string, changedBy: string) {
    return this.send({
      to,
      ...adminChangedEmail(
        name,
        text,
        changedBy,
        'http://localhost:3000/plataforma/administradores',
      ),
    });
  }

  sendAdminPinLocked(to: string, name: string, who: string) {
    return this.send({
      to,
      ...adminPinLockedEmail(
        name,
        who,
        'http://localhost:3000/plataforma/administradores',
      ),
    });
  }

  /** Pagamento confirmado (mensalidade ou compra do sistema), para o responsável pela assinatura. */
  sendPaymentConfirmed(
    to: string,
    name: string,
    info: PaymentConfirmedInfo,
    companyId: string | null,
  ) {
    return this.send({
      to,
      ...paymentConfirmedEmail(name, info, subscriptionUrl(companyId)),
    });
  }

  sendPlanChanged(
    to: string,
    name: string,
    info: PlanChangedInfo,
    companyId: string | null,
  ) {
    return this.send({
      to,
      ...planChangedEmail(name, info, subscriptionUrl(companyId)),
    });
  }

  sendSubscriptionCanceled(
    to: string,
    name: string,
    organizationName: string,
    companyId: string | null,
  ) {
    return this.send({
      to,
      ...subscriptionCanceledEmail(
        name,
        organizationName,
        subscriptionUrl(companyId),
      ),
    });
  }

  sendLowStock(
    to: string,
    name: string,
    storeId: string,
    storeName: string,
    items: LowStockItem[],
  ) {
    return this.send({
      to,
      ...lowStockEmail(
        name,
        storeName,
        items,
        `http://localhost:3000/loja/${storeId}/estoque`,
      ),
    });
  }

  /** Mensagens enviadas para o destinatário, na ordem. */
  sentTo(to: string): MailMessage[] {
    return this.sent.filter((m) => m.to === to);
  }

  /** Último link (http...) enviado para o destinatário. */
  lastLinkTo(to: string): string | undefined {
    const message = [...this.sent].reverse().find((m) => m.to === to);
    return message?.text.match(/https?:\/\/\S+/)?.[0];
  }

  reset() {
    this.sent = [];
  }
}
