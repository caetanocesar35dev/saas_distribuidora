import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { StoreTenant } from '../common/decorators/access.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { LowStockService, receivesLowStockEmail } from './low-stock.service';

/** Só o dono e o gerente geral mudam o mínimo da loja (decisão do usuário, 2026-12-18). */
function canEditThreshold(tenant: StoreTenant): boolean {
  return tenant.role === Role.OWNER || tenant.isGeneralManager;
}

/**
 * Configurações › Estoque baixo: o mínimo padrão da loja e a escolha de cada pessoa (dono e
 * gerentes) de receber o e-mail. O mínimo de cada produto fica no próprio produto da loja.
 */
@Injectable()
export class LowStockSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lowStock: LowStockService,
  ) {}

  async get(tenant: StoreTenant) {
    const [store, membership] = await Promise.all([
      this.prisma.store.findUniqueOrThrow({
        where: { id: tenant.storeId },
        select: { lowStockThreshold: true },
      }),
      this.prisma.membership.findUniqueOrThrow({
        where: { id: tenant.membershipId },
        select: { lowStockEmail: true },
      }),
    ]);
    return {
      threshold: store.lowStockThreshold,
      canEditThreshold: canEditThreshold(tenant),
      receiveEmail: receivesLowStockEmail(
        tenant.role,
        membership.lowStockEmail,
      ),
    };
  }

  async setThreshold(tenant: StoreTenant, threshold: number) {
    if (!canEditThreshold(tenant))
      throw new ForbiddenException(
        'Só o dono e o gerente geral mudam o estoque mínimo da loja.',
      );
    await this.prisma.store.update({
      where: { id: tenant.storeId },
      data: { lowStockThreshold: threshold },
    });
    // Mínimo maior pode deixar produtos baixos agora: avisa já, sem esperar o job.
    await this.lowStock.afterStockDecrease(tenant.storeId);
    return this.get(tenant);
  }

  /** Liga ou desliga o e-mail para quem está logado (vale nas lojas em que é dono ou gerente). */
  async setEmail(tenant: StoreTenant, enabled: boolean) {
    await this.prisma.membership.update({
      where: { id: tenant.membershipId },
      data: { lowStockEmail: enabled },
    });
    return this.get(tenant);
  }
}
