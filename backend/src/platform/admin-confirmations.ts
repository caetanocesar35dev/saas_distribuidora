import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createHash,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { Env } from '../config/env';

/**
 * Confirmação para mexer nos administradores da plataforma (decidido pelo usuário, 2026-12-02): o PIN
 * do `.env` (`PLATFORM_ADMIN_PIN`, que só o usuário sabe) E um código mandado para o e-mail de quem
 * pede. O código vale para UMA mudança: a que foi pedida fica guardada aqui e é a que se executa.
 *
 * Os limites são por administrador e não dependem do throttler (que conta também pelo e-mail do
 * corpo): 5 erros de PIN travam por 15 minutos, 5 erros de código o cancelam e são no máximo 5
 * códigos por hora. Tudo em memória, como o resto do rate limit: reiniciar o backend cancela os
 * códigos (é só pedir outro).
 */
export const PIN_MAX_FAILURES = 5;
export const PIN_LOCK_MS = 15 * 60_000;
export const CODE_TTL_MS = 10 * 60_000;
export const CODE_MAX_FAILURES = 5;
export const CODE_MAX_PER_HOUR = 5;
const HOUR_MS = 3_600_000;

export const PIN_NOT_CONFIGURED =
  'O PIN dos administradores ainda não foi definido no servidor (PLATFORM_ADMIN_PIN).';

interface Pending<T> {
  id: string;
  codeHash: Buffer;
  change: T;
  expiresAt: number;
  failures: number;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

function tooMany(message: string): never {
  throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
}

export type PinCheck = 'OK' | 'WRONG' | 'JUST_LOCKED';

@Injectable()
export class AdminConfirmations<T = unknown> {
  private readonly pinFailures = new Map<
    string,
    { count: number; lockedUntil: number; resetAt: number }
  >();
  /** Um pedido por administrador: pedir de novo troca o anterior. */
  private readonly pending = new Map<string, Pending<T>>();
  private readonly issued = new Map<string, number[]>();

  constructor(private readonly config: ConfigService<Env, true>) {}

  get configured(): boolean {
    return !!this.config.get('PLATFORM_ADMIN_PIN', { infer: true });
  }

  /** Confere o PIN. `JUST_LOCKED` = este erro travou (avise os administradores). */
  checkPin(actorId: string, pin: string, now = Date.now()): PinCheck {
    const expected = this.config.get('PLATFORM_ADMIN_PIN', { infer: true });
    if (!expected) throw new ConflictException(PIN_NOT_CONFIGURED);

    let entry = this.pinFailures.get(actorId);
    if (entry && entry.lockedUntil > now) {
      const minutes = Math.ceil((entry.lockedUntil - now) / 60_000);
      tooMany(
        `Muitos PINs errados. Tente de novo em ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`,
      );
    }
    if (entry && entry.resetAt <= now) entry = undefined;

    if (timingSafeEqual(digest(pin), digest(expected))) {
      this.pinFailures.delete(actorId);
      return 'OK';
    }
    const count = (entry?.count ?? 0) + 1;
    const locked = count >= PIN_MAX_FAILURES;
    this.pinFailures.set(actorId, {
      count: locked ? 0 : count,
      lockedUntil: locked ? now + PIN_LOCK_MS : 0,
      resetAt: entry?.resetAt ?? now + PIN_LOCK_MS,
    });
    if (!locked) return 'WRONG';
    this.pending.delete(actorId);
    return 'JUST_LOCKED';
  }

  /** Guarda a mudança pedida e devolve o código a mandar por e-mail (nunca vai na resposta). */
  issue(actorId: string, change: T, now = Date.now()) {
    const recent = (this.issued.get(actorId) ?? []).filter(
      (at) => at > now - HOUR_MS,
    );
    if (recent.length >= CODE_MAX_PER_HOUR)
      tooMany(
        `Você já pediu ${CODE_MAX_PER_HOUR} códigos na última hora. Espere um pouco e tente de novo.`,
      );
    this.issued.set(actorId, [...recent, now]);

    const id = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = now + CODE_TTL_MS;
    this.pending.set(actorId, {
      id,
      codeHash: digest(`${id}:${code}`),
      change,
      expiresAt,
      failures: 0,
    });
    return { id, code, expiresAt: new Date(expiresAt) };
  }

  /** Confere o código e devolve a mudança que ele confirma. Serve uma vez só. */
  consume(actorId: string, id: string, code: string, now = Date.now()): T {
    const entry = this.pending.get(actorId);
    if (!entry || entry.id !== id || entry.expiresAt <= now) {
      if (entry && entry.expiresAt <= now) this.pending.delete(actorId);
      throw new BadRequestException(
        'Este código não vale mais. Peça outro para continuar.',
      );
    }
    if (!timingSafeEqual(digest(`${id}:${code}`), entry.codeHash)) {
      entry.failures += 1;
      if (entry.failures >= CODE_MAX_FAILURES) {
        this.pending.delete(actorId);
        throw new BadRequestException(
          'Código errado muitas vezes: ele foi cancelado. Peça outro para continuar.',
        );
      }
      const left = CODE_MAX_FAILURES - entry.failures;
      throw new BadRequestException(
        `Código incorreto. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}.`,
      );
    }
    this.pending.delete(actorId);
    return entry.change;
  }

  /** Descarta o pedido (o e-mail com o código não saiu). */
  discard(actorId: string) {
    this.pending.delete(actorId);
  }

  /** Só para testes. */
  reset() {
    this.pinFailures.clear();
    this.pending.clear();
    this.issued.clear();
  }
}
