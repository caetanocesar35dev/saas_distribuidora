import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AuditContext } from '../audit/audit-context';
import { LowStockService } from '../stock/low-stock.service';

/**
 * Estoque baixo (decisão do usuário, 2026-12-18), a cada 5 minutos: libera o aviso dos produtos
 * repostos acima do mínimo e avisa os baixos que ainda não avisaram (na primeira vez, os que já
 * estavam baixos; depois, os que ficaram baixos porque o mínimo mudou). O aviso "na hora" sai
 * logo depois da venda, da comanda, do ajuste e da transferência (`LowStockService`).
 */
@Injectable()
export class LowStockJob {
  private readonly logger = new Logger(LowStockJob.name);

  constructor(
    private readonly audit: AuditContext,
    private readonly lowStock: LowStockService,
  ) {}

  @Cron('*/5 * * * *', { name: 'low-stock' })
  async handle() {
    try {
      const { notified } = await this.audit.runAsSystem('job:low-stock', () =>
        this.lowStock.sweep(),
      );
      if (notified > 0)
        this.logger.log(`${notified} produto(s) com estoque baixo avisado(s).`);
    } catch (error) {
      this.logger.error(
        `Falha no aviso de estoque baixo: ${(error as Error).message}`,
      );
    }
  }
}
