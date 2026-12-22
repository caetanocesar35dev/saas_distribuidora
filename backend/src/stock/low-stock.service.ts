import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

/** Mínimo de cada produto: o próprio (`minStock`) ou o padrão da loja. */
const EFFECTIVE_MIN = Prisma.sql`COALESCE(sp."minStock", s."lowStockThreshold")`;

/**
 * O e-mail de estoque baixo é para o dono por padrão e para o gerente (inclusive o gerente geral)
 * só se ele ligar (`Membership.lowStockEmail`; null = padrão). Atendente nunca.
 */
export function receivesLowStockEmail(
  role: Role,
  preference: boolean | null,
): boolean {
  if (role === Role.OWNER) return preference !== false;
  if (role === Role.MANAGER) return preference === true;
  return false;
}

export interface LowStockRow {
  id: string;
  storeId: string;
  stock: number;
  /** O mínimo que vale para o produto (o próprio ou o da loja). */
  minStock: number;
}

/** Produtos baixos nas lojas (ids, estoque e mínimo), mais baixos primeiro. */
export function lowStockRows(
  db: PrismaService,
  storeIds: string[],
  opts: { storeProductIds?: string[]; onlyPending?: boolean } = {},
): Promise<LowStockRow[]> {
  if (storeIds.length === 0) return Promise.resolve([]);
  if (opts.storeProductIds && opts.storeProductIds.length === 0)
    return Promise.resolve([]);
  return db.$queryRaw<LowStockRow[]>`
    SELECT sp.id, sp."storeId", sp.stock, ${EFFECTIVE_MIN}::int AS "minStock"
    FROM tb_store_products sp
    JOIN tb_stores s ON s.id = sp."storeId"
    JOIN tb_products p ON p.id = sp."productId"
    WHERE sp."storeId" IN (${Prisma.join(storeIds)})
      ${opts.storeProductIds ? Prisma.sql`AND sp.id IN (${Prisma.join(opts.storeProductIds)})` : Prisma.empty}
      ${opts.onlyPending ? Prisma.sql`AND sp."lowStockNotifiedAt" IS NULL` : Prisma.empty}
      AND sp."deletedAt" IS NULL AND sp."isActive" = true
      AND p."deletedAt" IS NULL AND s."deletedAt" IS NULL
      AND sp.stock <= ${EFFECTIVE_MIN}
    ORDER BY sp.stock ASC, p.name ASC`;
}

/**
 * Estoque baixo (decisão do usuário, 2026-12-18). Um produto está baixo quando o estoque é igual ou
 * menor que o mínimo dele (`StoreProduct.minStock`) ou, sem ele, o da loja
 * (`Store.lowStockThreshold`, padrão 20). O aviso sai **uma vez por produto**: grava
 * `lowStockNotifiedAt` e só volta a avisar depois que o estoque passar do mínimo (o job `low-stock`
 * limpa a marca). Os produtos da mesma loja vão num e-mail só.
 */
@Injectable()
export class LowStockService {
  private readonly logger = new Logger(LowStockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Produtos baixos nas lojas, mais baixos primeiro. */
  lowRows(
    storeIds: string[],
    opts: { storeProductIds?: string[]; onlyPending?: boolean } = {},
  ) {
    return lowStockRows(this.prisma, storeIds, opts);
  }

  /**
   * Depois de uma operação que baixou o estoque (fora da transação dela): avisa os produtos da
   * loja que ficaram baixos e ainda não tinham avisado. Nunca lança erro: o aviso não pode
   * derrubar a venda.
   */
  async afterStockDecrease(storeId: string, storeProductIds?: string[]) {
    try {
      await this.notify(storeId, storeProductIds);
    } catch (error) {
      this.logger.error(
        `Falha no aviso de estoque baixo da loja ${storeId}: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Avisa os produtos baixos e ainda não avisados da loja: só os de `storeProductIds` ou, sem a
   * lista, todos. Devolve quantos avisou.
   */
  async notify(storeId: string, storeProductIds?: string[]): Promise<number> {
    const rows = await this.lowRows([storeId], {
      storeProductIds,
      onlyPending: true,
    });
    if (rows.length === 0) return 0;

    // Marca um a um, só se ninguém marcou antes: duas vendas ao mesmo tempo não mandam dois e-mails.
    const now = new Date();
    const marked: LowStockRow[] = [];
    for (const row of rows) {
      const { count } = await this.prisma.storeProduct.updateMany({
        where: { id: row.id, lowStockNotifiedAt: null },
        data: { lowStockNotifiedAt: now },
      });
      if (count === 1) marked.push(row);
    }
    if (marked.length === 0) return 0;

    const [store, products, recipients] = await Promise.all([
      this.prisma.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { name: true },
      }),
      this.prisma.storeProduct.findMany({
        where: { id: { in: marked.map((r) => r.id) } },
        select: { id: true, product: { select: { name: true } } },
      }),
      this.recipients(storeId),
    ]);
    const names = new Map(products.map((p) => [p.id, p.product.name]));
    const items = marked.map((r) => ({
      name: names.get(r.id) ?? '',
      stock: r.stock,
      minStock: r.minStock,
    }));
    for (const person of recipients) {
      void this.mail
        .sendLowStock(person.email, person.name, storeId, store.name, items)
        .catch(() => undefined);
    }
    return marked.length;
  }

  /** Quem recebe o aviso desta loja: donos e gerentes que ligaram, com conta ativa. */
  async recipients(storeId: string) {
    const links = await this.prisma.membershipStore.findMany({
      where: {
        storeId,
        deletedAt: null,
        role: { in: [Role.OWNER, Role.MANAGER] },
        membership: {
          deletedAt: null,
          user: { isActive: true, deletedAt: null },
        },
      },
      select: {
        role: true,
        membership: {
          select: {
            lowStockEmail: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
    });
    return links
      .filter((l) => receivesLowStockEmail(l.role, l.membership.lowStockEmail))
      .map((l) => l.membership.user);
  }

  /**
   * Rotina (job `low-stock`): libera o aviso dos produtos que voltaram a ficar acima do mínimo e
   * avisa os baixos que ainda não avisaram (na primeira vez, os que já estavam baixos; e os que
   * ficaram baixos porque o mínimo mudou).
   */
  async sweep(): Promise<{ released: number; notified: number }> {
    const restocked = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT sp.id
      FROM tb_store_products sp
      JOIN tb_stores s ON s.id = sp."storeId"
      WHERE sp."lowStockNotifiedAt" IS NOT NULL
        AND sp.stock > ${EFFECTIVE_MIN}`;
    let released = 0;
    if (restocked.length > 0) {
      const result = await this.prisma.storeProduct.updateMany({
        where: { id: { in: restocked.map((r) => r.id) } },
        data: { lowStockNotifiedAt: null },
      });
      released = result.count;
    }

    const stores = await this.prisma.$queryRaw<{ storeId: string }[]>`
      SELECT DISTINCT sp."storeId"
      FROM tb_store_products sp
      JOIN tb_stores s ON s.id = sp."storeId"
      JOIN tb_products p ON p.id = sp."productId"
      WHERE sp."lowStockNotifiedAt" IS NULL
        AND sp."deletedAt" IS NULL AND sp."isActive" = true
        AND p."deletedAt" IS NULL AND s."deletedAt" IS NULL
        AND sp.stock <= ${EFFECTIVE_MIN}`;
    let notified = 0;
    for (const { storeId } of stores) notified += await this.notify(storeId);
    return { released, notified };
  }
}
