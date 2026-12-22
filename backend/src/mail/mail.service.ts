import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { Env } from '../config/env';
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
} from './templates';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Envio de e-mail via nodemailer, configurado por EMAIL_HOST/PORT/USER/PASS.
 * Sem EMAIL_USER/EMAIL_PASS nada é enviado: a mensagem (com o link) vai só para o log.
 * Falha de envio nunca derruba a operação principal: é registrada e o método devolve false.
 * O conteúdo (assunto, texto e HTML) vem de `templates.ts`. Para ver todos chegando de verdade:
 * `npm run mail:test -- destino@exemplo.com`.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter?: Transporter;
  private readonly from: string;

  constructor(private readonly config: ConfigService<Env, true>) {
    const user = config.get('EMAIL_USER', { infer: true });
    const pass = config.get('EMAIL_PASS', { infer: true });
    const port = config.get('EMAIL_PORT', { infer: true });
    this.from =
      config.get('EMAIL_FROM', { infer: true }) ??
      user ??
      'nao-responder@localhost';
    if (user && pass) {
      this.transporter = createTransport({
        host: config.get('EMAIL_HOST', { infer: true }),
        port,
        secure: port === 465,
        auth: { user, pass },
      });
    }
  }

  async send(message: MailMessage): Promise<boolean> {
    if (!this.transporter) {
      this.logger.log(
        `E-mail NÃO enviado (SMTP não configurado) para ${message.to}: ${message.subject}\n${message.text}`,
      );
      return false;
    }
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
      return true;
    } catch (error) {
      this.logger.error(
        `Falha ao enviar e-mail para ${message.to}: ${(error as Error).message}`,
      );
      return false;
    }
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
      ...subscriptionReminderEmail(name, subject, body, this.url('/login')),
    });
  }

  sendWelcome(
    to: string,
    name: string,
    companyName: string,
    trialEndsAt: Date | null,
  ) {
    const trialEndsOn = trialEndsAt
      ? formatDateBr(
          trialEndsAt,
          this.config.get('APP_TIMEZONE', { infer: true }),
        )
      : null;
    return this.send({
      to,
      ...welcomeEmail(name, companyName, trialEndsOn, this.url('/login')),
    });
  }

  sendPasswordChanged(to: string, name: string) {
    return this.send({
      to,
      ...passwordChangedEmail(name, this.url('/esqueci-a-senha')),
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
        this.url('/indique'),
      ),
    });
  }

  /** Portal do representante: link para criar a senha ou, se já usa o sistema, o login. */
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
      ...pixKeyChangedEmail(name, keyEnding, this.url('/esqueci-a-senha')),
    });
  }

  /** Código de 10 minutos para confirmar uma mudança nos administradores da plataforma. */
  sendAdminCode(to: string, name: string, code: string, description: string) {
    return this.send({
      to,
      ...adminCodeEmail(name, code, description, this.url('/esqueci-a-senha')),
    });
  }

  /** Código de 10 minutos para a plataforma redefinir a senha de um usuário. */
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
        this.url('/esqueci-a-senha'),
      ),
    });
  }

  /** Aviso ao usuário: a plataforma redefiniu a senha dele. */
  sendPasswordResetByPlatform(to: string, name: string) {
    return this.send({
      to,
      ...passwordResetByPlatformEmail(name, this.url('/login')),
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
        this.url('/plataforma/administradores'),
      ),
    });
  }

  sendAdminPinLocked(to: string, name: string, who: string) {
    return this.send({
      to,
      ...adminPinLockedEmail(
        name,
        who,
        this.url('/plataforma/administradores'),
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
      ...paymentConfirmedEmail(name, info, this.subscriptionUrl(companyId)),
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
      ...planChangedEmail(name, info, this.subscriptionUrl(companyId)),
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
        this.subscriptionUrl(companyId),
      ),
    });
  }

  /** Estoque baixo numa loja (os produtos que chegaram ao mínimo). */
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
        this.url(`/loja/${storeId}/estoque`),
      ),
    });
  }

  /** Tela Assinatura da empresa (sem empresa, a entrada do sistema). */
  private subscriptionUrl(companyId: string | null) {
    return this.url(companyId ? `/empresa/${companyId}/assinatura` : '/login');
  }

  private url(path: string) {
    return `${this.config.get('APP_URL', { infer: true })}${path}`;
  }
}

/** Data no formato brasileiro (ex.: 13/11/2026), no fuso informado. */
export function formatDateBr(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone }).format(date);
}
