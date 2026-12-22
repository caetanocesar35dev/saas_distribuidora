import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditContext } from '../audit/audit-context';
import { paginate, pageArgs } from '../common/dto/pagination.dto';
import { roundMoney, roundUnitCost } from '../common/utils/money';
import { PrismaService } from '../prisma/prisma.service';
import { LowStockService } from '../stock/low-stock.service';
import { recordStockMovement } from '../stock/stock-rules';
import {
  AddStoreProductDto,
  ListStoreProductsQuery,
  StockAdjustmentDto,
  UpdateStoreProductDto,
} from './dto/catalog.dto';
import { categoryWhere } from './product-categories';

const SELECT = {
  id: true,
  storeId: true,
  productId: true,
  price: true,
  packPrice: true,
  costPrice: true,
  stock: true,
  isActive: true,
  minStock: true,
  product: {
    select: {
      code: true,
      name: true,
      packQuantity: true,
      packName: true,
      bottleTypeId: true,
      bottleType: { select: { id: true, name: true } },
      categoryId: true,
      category: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.StoreProductSelect;

@Injectable()
export class StoreProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly lowStockAlerts: LowStockService,
  ) {}

  /** Listagem para o PDV e o estoque: oferta da loja + dados do produto. */
  async list(storeId: string, query: ListStoreProductsQuery) {
    const where: Prisma.StoreProductWhereInput = {
      storeId,
      product: {
        deletedAt: null,
        ...categoryWhere(query.categoryId),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { code: { contains: query.search } },
              ],
            }
          : {}),
      },
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const [data, total] = await Promise.all([
      this.prisma.storeProduct.findMany({
        where,
        select: SELECT,
        orderBy: { product: { name: 'asc' } },
        ...pageArgs(query),
      }),
      this.prisma.storeProduct.count({ where }),
    ]);
    return paginate(data, total, query.page, query.limit);
  }

  async get(storeId: string, id: string) {
    const item = await this.prisma.storeProduct.findFirst({
      where: { id, storeId, product: { deletedAt: null } },
      select: SELECT,
    });
    if (!item)
      throw new NotFoundException('Produto não encontrado nesta loja.');
    return item;
  }

  /** Busca exata por código de barras (leitor do PDV). Só devolve itens ativos. */
  async getByCode(storeId: string, code: string) {
    const item = await this.prisma.storeProduct.findFirst({
      where: { storeId, isActive: true, product: { code, deletedAt: null } },
      select: SELECT,
    });
    if (!item)
      throw new NotFoundException(
        `Nenhum produto ativo com o código ${code} nesta loja.`,
      );
    return item;
  }

  /** Coloca à venda na loja um produto que já existe no catálogo (ou reativa a oferta excluída). */
  async add(storeId: string, companyId: string, dto: AddStoreProductDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, companyId },
    });
    if (!product)
      throw new NotFoundException('Produto não encontrado na empresa.');

    const existing = await this.audit.withDeleted(() =>
      this.prisma.storeProduct.findUnique({
        where: { storeId_productId: { storeId, productId: dto.productId } },
      }),
    );
    if (existing && !existing.deletedAt) {
      throw new ConflictException(
        'Este produto já está cadastrado nesta loja.',
      );
    }

    const data = {
      price: roundMoney(dto.price),
      packPrice: dto.packPrice === undefined ? null : roundMoney(dto.packPrice),
      costPrice: roundUnitCost(dto.costPrice ?? 0),
      stock: dto.stock ?? 0,
      isActive: true,
    };
    const saved = await this.prisma.$transaction(async (tx) => {
      const row = existing
        ? await this.audit.withDeleted(() =>
            tx.storeProduct.update({
              where: { id: existing.id },
              data: { ...data, deletedAt: null },
            }),
          )
        : await tx.storeProduct.create({
            data: { storeId, productId: dto.productId, ...data },
          });
      // O estoque informado ao pôr o produto na loja também fica nas movimentações.
      const before = existing?.stock ?? 0;
      if (row.stock !== before)
        await recordStockMovement(tx, {
          storeId,
          storeProductId: row.id,
          type: existing ? 'ADJUSTMENT' : 'ENTRY',
          quantity: row.stock - before,
          stockAfter: row.stock,
          costPrice: row.costPrice,
          reason: existing
            ? 'Produto posto de volta na loja'
            : 'Estoque inicial',
        });
      return row;
    });
    return this.get(storeId, saved.id);
  }

  /**
   * Preço, custo, situação e estoque mínimo próprio. O estoque só muda por entrada, ajuste ou venda.
   */
  async update(storeId: string, id: string, dto: UpdateStoreProductDto) {
    await this.get(storeId, id);
    await this.prisma.storeProduct.update({
      where: { id },
      data: {
        price: dto.price === undefined ? undefined : roundMoney(dto.price),
        packPrice:
          dto.packPrice === undefined || dto.packPrice === null
            ? dto.packPrice
            : roundMoney(dto.packPrice),
        costPrice:
          dto.costPrice === undefined
            ? undefined
            : roundUnitCost(dto.costPrice),
        isActive: dto.isActive,
        minStock: dto.minStock,
      },
    });
    // Mínimo maior pode deixar o produto baixo agora: avisa já, sem esperar o job.
    if (dto.minStock !== undefined)
      await this.lowStockAlerts.afterStockDecrease(storeId, [id]);
    return this.get(storeId, id);
  }

  /** Entrada de mercadoria: incremento atômico, gravado nas movimentações. */
  async stockEntry(storeId: string, id: string, quantity: number) {
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.storeProduct.updateMany({
        where: { id, storeId },
        data: { stock: { increment: quantity } },
      });
      if (result.count === 0)
        throw new NotFoundException('Produto não encontrado nesta loja.');
      const after = await tx.storeProduct.findUniqueOrThrow({
        where: { id },
        select: { stock: true, costPrice: true },
      });
      await recordStockMovement(tx, {
        storeId,
        storeProductId: id,
        type: 'ENTRY',
        quantity,
        stockAfter: after.stock,
        costPrice: after.costPrice,
      });
    });
    return this.get(storeId, id);
  }

  /**
   * Ajuste de inventário: define o estoque contado. A diferença e o motivo ficam nas movimentações
   * (item 20 do a_fazer, resolvido junto com a transferência em 2026-12-18).
   */
  async stockAdjustment(storeId: string, id: string, dto: StockAdjustmentDto) {
    await this.get(storeId, id);
    await this.prisma.$transaction(async (tx) => {
      // Trava a linha: uma venda no meio não pode deixar a diferença gravada errada.
      await tx.$queryRaw`SELECT id FROM tb_store_products WHERE id = ${id} AND "storeId" = ${storeId} FOR UPDATE`;
      const before = await tx.storeProduct.findUniqueOrThrow({
        where: { id },
        select: { stock: true, costPrice: true },
      });
      await tx.storeProduct.update({
        where: { id },
        data: { stock: dto.newStock },
      });
      await recordStockMovement(tx, {
        storeId,
        storeProductId: id,
        type: 'ADJUSTMENT',
        quantity: dto.newStock - before.stock,
        stockAfter: dto.newStock,
        costPrice: before.costPrice,
        reason: dto.reason,
      });
    });
    await this.lowStockAlerts.afterStockDecrease(storeId, [id]);
    return this.get(storeId, id);
  }

  /**
   * Produtos com estoque baixo: no mínimo próprio ou, sem ele, no da loja (`lowStockThreshold`).
   * Cada um traz `effectiveMinStock`, o mínimo que vale para ele.
   */
  async lowStock(storeId: string) {
    const rows = await this.lowStockAlerts.lowRows([storeId]);
    const items = await this.prisma.storeProduct.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      select: SELECT,
    });
    const byId = new Map(items.map((i) => [i.id, i]));
    return rows.flatMap((r) => {
      const item = byId.get(r.id);
      return item ? [{ ...item, effectiveMinStock: r.minStock }] : [];
    });
  }

  /** Tira o produto da loja (soft delete). Para só suspender a venda, use isActive=false. */
  async remove(storeId: string, id: string) {
    await this.get(storeId, id);
    await this.prisma.storeProduct.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { message: 'Produto removido da loja.' };
  }
}
