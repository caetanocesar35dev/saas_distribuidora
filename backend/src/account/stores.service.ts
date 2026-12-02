import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditContext } from '../audit/audit-context';
import { isValidCnpj, normalizeCnpj } from '../common/utils/document';
import { monthInTz } from '../common/utils/month';
import { Env } from '../config/env';
import { syncEmployeePlacements } from '../expenses/employee-costs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStoreDto, UpdateStoreDto } from './dto/account.dto';
import { grantStoreToGeneralManagers } from './general-manager';
import { assertStoreSlot, lockOrganizationLimits } from './plan-limits';

/** O CNPJ da loja é opcional; quando vem, é conferido e gravado sem máscara, em maiúsculas. */
function withValidCnpj<T extends { cnpj?: string }>(dto: T): T {
  if (dto.cnpj === undefined) return dto;
  const cnpj = normalizeCnpj(dto.cnpj);
  if (!isValidCnpj(cnpj)) throw new BadRequestException('CNPJ inválido.');
  return { ...dto, cnpj };
}

const STORE_SELECT = {
  id: true,
  companyId: true,
  name: true,
  cnpj: true,
  phone: true,
  zipCode: true,
  street: true,
  number: true,
  complement: true,
  neighborhood: true,
  city: true,
  state: true,
  cashAutoCloseTime: true,
  createdAt: true,
} as const;

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  list(companyId: string) {
    return this.prisma.store.findMany({
      where: { companyId },
      select: STORE_SELECT,
      orderBy: { name: 'asc' },
    });
  }

  async get(companyId: string, id: string) {
    const store = await this.prisma.store.findFirst({
      where: { id, companyId },
      select: STORE_SELECT,
    });
    if (!store) throw new NotFoundException('Loja não encontrada.');
    return store;
  }

  /**
   * Cria a loja respeitando o limite de lojas do plano (da organização) e dá OWNER nela a todos os donos da empresa
   * (quem já é OWNER em alguma loja) e MANAGER aos gerentes gerais.
   */
  async create(companyId: string, input: CreateStoreDto) {
    const dto = withValidCnpj(input);
    const company = await this.prisma.company.findFirst({
      where: { id: companyId },
      select: { organizationId: true },
    });
    if (!company) throw new NotFoundException('Empresa não encontrada.');

    return this.prisma.$transaction(async (tx) => {
      await lockOrganizationLimits(tx, company.organizationId);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'company-stores:' + companyId}))`;
      await assertStoreSlot(tx, company.organizationId);

      const store = await tx.store.create({ data: { ...dto, companyId } });

      const owners = await tx.membershipStore.findMany({
        where: {
          role: 'OWNER',
          store: { deletedAt: null, companyId },
          membership: { deletedAt: null, companyId },
        },
        select: { membershipId: true },
        distinct: ['membershipId'],
      });
      if (owners.length > 0) {
        await tx.membershipStore.createMany({
          data: owners.map((o) => ({
            membershipId: o.membershipId,
            storeId: store.id,
            role: 'OWNER' as const,
          })),
        });
      }
      await grantStoreToGeneralManagers(tx, companyId, store.id);
      // Quem passou a trabalhar em mais de uma loja (dono, gerente geral) vira custo da empresa.
      await syncEmployeePlacements(tx, companyId, this.currentMonth());
      return store;
    });
  }

  async update(companyId: string, id: string, input: UpdateStoreDto) {
    const dto = withValidCnpj(input);
    await this.get(companyId, id);
    return this.prisma.store.update({
      where: { id },
      data: dto,
      select: STORE_SELECT,
    });
  }

  /** Exclusão (soft delete): bloqueada com caixa aberto ou comanda aberta. */
  async remove(companyId: string, id: string) {
    await this.get(companyId, id);

    const [openCash, openTabs] = await Promise.all([
      this.prisma.cashRegister.count({
        where: { storeId: id, status: 'OPEN' },
      }),
      this.prisma.commandTab.count({ where: { storeId: id, status: 'OPEN' } }),
    ]);
    if (openCash > 0)
      throw new ConflictException('Feche o caixa da loja antes de excluí-la.');
    if (openTabs > 0)
      throw new ConflictException('Existem comandas abertas nesta loja.');

    await this.prisma.$transaction(async (tx) => {
      await tx.store.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await syncEmployeePlacements(tx, companyId, this.currentMonth());
    });
    return { message: 'Loja excluída.' };
  }

  /** Lojas excluídas da empresa (as mais recentes primeiro), para o dono ver e reativar. */
  listDeleted(companyId: string) {
    return this.audit.withDeleted(() =>
      this.prisma.store.findMany({
        where: { companyId, deletedAt: { not: null } },
        select: { ...STORE_SELECT, deletedAt: true },
        orderBy: { deletedAt: 'desc' },
      }),
    );
  }

  /**
   * Reativa uma loja excluída, respeitando o limite de lojas do plano. Vendas, estoque, caixas e
   * acessos da equipe continuam ligados a ela e voltam junto. Os donos atuais da empresa que não
   * tinham acesso a ela (ex.: entraram depois da exclusão) ganham OWNER, como numa loja nova.
   */
  async restore(companyId: string, id: string) {
    const [store, company] = await Promise.all([
      this.audit.withDeleted(() =>
        this.prisma.store.findFirst({
          where: { id, companyId },
          select: { id: true, deletedAt: true },
        }),
      ),
      this.prisma.company.findFirst({
        where: { id: companyId },
        select: { organizationId: true },
      }),
    ]);
    if (!store || !company) throw new NotFoundException('Loja não encontrada.');
    if (!store.deletedAt)
      throw new ConflictException('A loja não está excluída.');

    await this.audit.withDeleted(() =>
      this.prisma.$transaction(async (tx) => {
        await lockOrganizationLimits(tx, company.organizationId);
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'company-stores:' + companyId}))`;
        await assertStoreSlot(tx, company.organizationId, 'reativar esta');

        await tx.store.update({ where: { id }, data: { deletedAt: null } });

        const owners = await tx.membershipStore.findMany({
          where: {
            role: 'OWNER',
            deletedAt: null,
            store: { deletedAt: null, companyId, id: { not: id } },
            membership: { deletedAt: null, companyId },
          },
          select: { membershipId: true },
          distinct: ['membershipId'],
        });
        for (const { membershipId } of owners) {
          const access = await tx.membershipStore.findUnique({
            where: { membershipId_storeId: { membershipId, storeId: id } },
            select: { deletedAt: true },
          });
          if (access && !access.deletedAt) continue;
          await tx.membershipStore.upsert({
            where: { membershipId_storeId: { membershipId, storeId: id } },
            create: { membershipId, storeId: id, role: 'OWNER' },
            update: { role: 'OWNER', deletedAt: null },
          });
        }
        await grantStoreToGeneralManagers(tx, companyId, id);
        await syncEmployeePlacements(tx, companyId, this.currentMonth());
      }),
    );
    return this.get(companyId, id);
  }

  private currentMonth() {
    return monthInTz(
      new Date(),
      this.config.get('APP_TIMEZONE', { infer: true }),
    );
  }
}
