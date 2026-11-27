/**
 * Dados de demonstração para desenvolvimento.
 *
 *   npm run db:seed
 *
 * Cria: planos, 1 organização (em teste), 1 empresa, 2 lojas, 4 usuários (1 da plataforma +
 * dono, gerente e funcionário), produtos (um com vasilhame), caixas abertos e um cliente com fiado
 * nas duas lojas. Tudo passa pelos serviços da aplicação (inclusive as vendas a prazo), então
 * auditoria, histórico e saldos nascem como na operação real. Todas as gravações constam como
 * `modifierId = 'system'` e `modifiedEndpoint = 'seed'`.
 *
 * Não roda em produção (a menos que SEED_ALLOW_PRODUCTION=1) e não duplica: se o seed já foi
 * aplicado, avisa e sai.
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../src/app.module';
import { AuditContext } from '../src/audit/audit-context';
import { BottleMovementsService } from '../src/bottles/bottle-movements.service';
import { CashRegisterService } from '../src/cash-register/cash-register.service';
import { createDefaultCategories } from '../src/catalog/product-categories';
import { createDefaultSaleChannels } from '../src/sales/sale-channels';
import { buildCnpj } from '../src/common/utils/document';
import { addDays } from '../src/common/utils/time';
import { PrismaService } from '../src/prisma/prisma.service';
import { SalesService } from '../src/sales/sales.service';

const PASSWORD = process.env.SEED_PASSWORD ?? '123456';
const EMAILS = {
  superadmin: 'admin@plataforma.com',
  owner: 'dono@exemplo.com',
  manager: 'gerente@exemplo.com',
  employee: 'funcionario@exemplo.com',
};

/**
 * Planos por lojas e funcionários (decisão do usuário, 2026-11-27; a assinatura tem uma só empresa).
 * Funcionário não conta o responsável pela assinatura. O Trial (R$ 0) é só o plano do período de
 * teste: no cadastro dá para escolhê-lo, mas o dono não volta para ele depois (plano gratuito não é
 * oferecido na troca). Sem "ilimitado" (decisão do usuário: arriscado demais); acima disso, ajuste
 * à mão na plataforma.
 */
const PAID_PLANS = [
  { name: 'Essencial', priceInCents: 9900, maxStores: 1, maxEmployees: 7 },
  { name: 'Básico', priceInCents: 17900, maxStores: 2, maxEmployees: 15 },
  { name: 'Avançado', priceInCents: 24900, maxStores: 3, maxEmployees: 25 },
  {
    name: 'Profissional',
    priceInCents: 49900,
    maxStores: 10,
    maxEmployees: 60,
  },
  { name: 'Rede', priceInCents: 99900, maxStores: 30, maxEmployees: 200 },
];

/**
 * Comprar o plano de uma vez, sem mensalidade e para sempre (decisão do usuário, 2026-11-27): o
 * preço único vale 36 mensalidades. O Trial não é vendido.
 */
const PURCHASE_MONTHS = 36;

const PLANS = [
  {
    name: 'Trial',
    priceInCents: 0,
    maxStores: 3,
    maxEmployees: 30,
    purchasePriceInCents: null as number | null,
    subscriptionCommissionInCents: 0,
    purchaseCommissionInCents: 0,
  },
  ...PAID_PLANS.map((p) => ({
    ...p,
    purchasePriceInCents: p.priceInCents * PURCHASE_MONTHS,
    // Comissão fixa do representante (decisão do usuário, 2026-11-27): começa em meia mensalidade.
    // Só na criação: o valor editado em Plataforma › Comissões não volta ao rodar o seed.
    subscriptionCommissionInCents: Math.round(p.priceInCents / 2),
    purchaseCommissionInCents: Math.round(p.priceInCents / 2),
  })),
];

/**
 * Cria ou atualiza (pelo nome) os planos acima e devolve o Trial. O antigo "Pro" do seed anterior
 * vira "Rede", para as organizações que estão nele continuarem no plano maior.
 */
async function syncPlans(prisma: PrismaService) {
  const [legacyPro, rede] = await Promise.all([
    prisma.plan.findUnique({ where: { name: 'Pro' } }),
    prisma.plan.findUnique({ where: { name: 'Rede' } }),
  ]);
  if (legacyPro && !rede) {
    await prisma.plan.update({
      where: { id: legacyPro.id },
      data: { name: 'Rede' },
    });
  }
  let trial: { id: string } | null = null;
  for (const plan of PLANS) {
    const saved = await prisma.plan.upsert({
      where: { name: plan.name },
      create: plan,
      update: {
        priceInCents: plan.priceInCents,
        maxStores: plan.maxStores,
        maxEmployees: plan.maxEmployees,
        purchasePriceInCents: plan.purchasePriceInCents,
      },
    });
    if (plan.name === 'Trial') trial = saved;
  }
  return trial!;
}

async function main() {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.SEED_ALLOW_PRODUCTION !== '1'
  ) {
    throw new Error(
      'O seed de demonstração não roda em produção (defina SEED_ALLOW_PRODUCTION=1 para forçar).',
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const prisma = app.get(PrismaService);
    const audit = app.get(AuditContext);
    const sales = app.get(SalesService);
    const cash = app.get(CashRegisterService);
    const bottles = app.get(BottleMovementsService);
    const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

    await audit.runAsSystem('seed', async () => {
      // Os planos são sincronizados sempre (até num banco que já tem o seed).
      const trial = await syncPlans(prisma);

      const already = await prisma.user.findUnique({
        where: { email: EMAILS.owner },
      });
      if (already) {
        console.log(
          'Seed já aplicado (o usuário dono@exemplo.com existe). Planos conferidos; nada mais a fazer.',
        );
        return;
      }

      const passwordHash = await bcrypt.hash(PASSWORD, rounds);
      const user = (name: string, email: string, platformRole?: 'SUPERADMIN') =>
        prisma.user.create({
          data: { name, email, passwordHash, platformRole },
        });

      // ---- pessoas, organização, empresa e lojas ----
      await user(
        'Administrador da Plataforma',
        EMAILS.superadmin,
        'SUPERADMIN',
      );
      const owner = await user('Maria Dona', EMAILS.owner);
      const manager = await user('Carlos Gerente', EMAILS.manager);
      const employee = await user('Ana Funcionária', EMAILS.employee);

      const organization = await prisma.organization.create({
        data: {
          name: 'Distribuidora Exemplo',
          ownerUserId: owner.id,
          planId: trial.id,
          subscriptionStatus: 'TRIAL',
          trialEndsAt: addDays(new Date(), 14),
          billingEmail: owner.email,
        },
      });
      const company = await prisma.company.create({
        data: {
          cnpj: buildCnpj('123456780001'),
          razaoSocial: 'Distribuidora Exemplo LTDA',
          nomeFantasia: 'Distribuidora Exemplo',
          organizationId: organization.id,
        },
      });
      const centro = await prisma.store.create({
        data: {
          companyId: company.id,
          name: 'Loja Centro',
          city: 'Recife',
          state: 'PE',
        },
      });
      const norte = await prisma.store.create({
        data: {
          companyId: company.id,
          name: 'Loja Norte',
          city: 'Olinda',
          state: 'PE',
        },
      });

      const link = async (
        userId: string,
        stores: { storeId: string; role: 'OWNER' | 'MANAGER' | 'EMPLOYEE' }[],
      ) => {
        const membership = await prisma.membership.create({
          data: { userId, companyId: company.id },
        });
        for (const s of stores) {
          await prisma.membershipStore.create({
            data: { membershipId: membership.id, ...s },
          });
        }
      };
      await link(owner.id, [
        { storeId: centro.id, role: 'OWNER' },
        { storeId: norte.id, role: 'OWNER' },
      ]);
      await link(manager.id, [{ storeId: centro.id, role: 'MANAGER' }]);
      await link(employee.id, [{ storeId: norte.id, role: 'EMPLOYEE' }]);

      // ---- catálogo: um produto com vasilhame retornável e preço diferente por loja ----
      const litrao = await prisma.bottleType.create({
        data: { companyId: company.id, name: 'Litrão' },
      });
      await createDefaultCategories(prisma, company.id);
      await createDefaultSaleChannels(prisma, company.id);
      const bebidas = await prisma.productCategory.findFirstOrThrow({
        where: { companyId: company.id, name: 'Bebidas' },
      });
      const catalog = [
        {
          code: '7891000100103',
          name: 'Cerveja Lata 350ml',
          packQuantity: 12,
          bottleTypeId: undefined,
          centro: [4.5, 3, 240],
          norte: [4.8, 3, 120],
        },
        {
          code: '7891000200207',
          name: 'Refrigerante 2L',
          packQuantity: 6,
          bottleTypeId: undefined,
          centro: [9, 6, 60],
          norte: [9, 6, 60],
        },
        {
          code: '7891000300301',
          name: 'Cerveja Litrão',
          packQuantity: 12,
          bottleTypeId: litrao.id,
          centro: [14, 10, 80],
          norte: [14.5, 10, 40],
        },
        {
          code: '7891000400405',
          name: 'Água Mineral 500ml',
          packQuantity: 12,
          bottleTypeId: undefined,
          centro: [2.5, 1, 15],
          norte: [2.5, 1, 200],
        },
      ];
      const offers: Record<string, string> = {}; // "<nome>|<loja>" -> storeProductId
      for (const item of catalog) {
        const product = await prisma.product.create({
          data: {
            companyId: company.id,
            code: item.code,
            name: item.name,
            packQuantity: item.packQuantity,
            bottleTypeId: item.bottleTypeId,
            categoryId: bebidas.id,
          },
        });
        for (const [store, [price, costPrice, stock]] of [
          [centro, item.centro],
          [norte, item.norte],
        ] as const) {
          const sp = await prisma.storeProduct.create({
            data: {
              storeId: store.id,
              productId: product.id,
              price,
              costPrice,
              stock,
            },
          });
          offers[`${item.name}|${store.id}`] = sp.id;
        }
      }

      // ---- vasilhames em estoque (por movimentação, como na operação) ----
      for (const store of [centro, norte]) {
        await bottles.registerManual(store.id, company.id, {
          bottleTypeId: litrao.id,
          type: 'MANUAL_ADJUSTMENT',
          quantity: 100,
          description: 'Estoque inicial',
        });
      }

      // ---- caixas abertos e um cliente com fiado nas duas lojas ----
      await cash.open(centro.id, 100);
      await cash.open(norte.id, 100);
      const customer = await prisma.customer.create({
        data: {
          companyId: company.id,
          name: 'Bar do Zé',
          phone: '81999990000',
        },
      });
      const fiado = (storeId: string, item: string, quantity: number) =>
        sales.create(
          storeId,
          company.id,
          owner.id,
          {
            paymentMethod: 'CREDIT_STORE',
            customerId: customer.id,
            items: [{ storeProductId: offers[`${item}|${storeId}`], quantity }],
          },
          'OWNER',
        );
      await fiado(centro.id, 'Cerveja Litrão', 5); // dívida em dinheiro e 5 litrões emprestados
      await fiado(norte.id, 'Refrigerante 2L', 4);

      console.log('\nSeed aplicado com sucesso.\n');
      console.log(`Senha de todos os usuários: ${PASSWORD}`);
      console.table([
        { papel: 'SUPERADMIN (plataforma)', e_mail: EMAILS.superadmin },
        { papel: 'OWNER nas duas lojas', e_mail: EMAILS.owner },
        { papel: 'MANAGER na Loja Centro', e_mail: EMAILS.manager },
        { papel: 'EMPLOYEE na Loja Norte', e_mail: EMAILS.employee },
      ]);
    });
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
