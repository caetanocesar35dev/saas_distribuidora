/**
 * Popula o banco LOCAL com distribuidoras fictícias, depois do seed (`npm run db:seed`).
 *
 *   DATABASE_URL=... npx ts-node prisma/populate-demo.ts
 *
 * Tudo passa pelos serviços da aplicação com um relógio simulado (dia a dia até agora), então
 * estoque, caixa, fiado, vasilhames e auditoria nascem coerentes. Nomes e CNPJs são inventados (os
 * CNPJs têm dígito verificador válido); os e-mails usam o domínio reservado `.example`, que não
 * existe, e o envio de e-mail fica desligado. Só roda em localhost e uma única vez por banco.
 */
process.env.EMAIL_USER = '';
process.env.EMAIL_PASS = '';
process.env.BCRYPT_ROUNDS ??= '10';
import 'dotenv/config';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SchedulerRegistry } from '@nestjs/schedule';
import { EmployeePayType, PaymentMethod, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { CompanyTenant } from '../src/common/decorators/access.decorators';
import { MembershipsService } from '../src/account/memberships.service';
import { StoresService } from '../src/account/stores.service';
import { AppModule } from '../src/app.module';
import { AuditContext } from '../src/audit/audit-context';
import { AuthService } from '../src/auth/auth.service';
import { BottleMovementsService } from '../src/bottles/bottle-movements.service';
import { SuppliersService } from '../src/bottles/suppliers.service';
import { CashRegisterService } from '../src/cash-register/cash-register.service';
import { BottleTypesService } from '../src/catalog/bottle-types.service';
import { ProductsService } from '../src/catalog/products.service';
import { StoreProductsService } from '../src/catalog/store-products.service';
import { buildCnpj } from '../src/common/utils/document';
import { monthInTz } from '../src/common/utils/month';
import { CustomerPaymentsService } from '../src/customers/customer-payments.service';
import { CustomersService } from '../src/customers/customers.service';
import { DailyPaymentsService } from '../src/expenses/daily-payments.service';
import { EmployeesService } from '../src/expenses/employees.service';
import { ExpensesService } from '../src/expenses/expenses.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PlatformService } from '../src/platform/platform.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { PurchasesService } from '../src/purchases/purchases.service';
import { ReferralsService } from '../src/referrals/referrals.service';
import { CommandTabsService } from '../src/sales/command-tabs.service';
import { SalesService } from '../src/sales/sales.service';

const PASSWORD = 'Senha123!';
const TZ = 'America/Sao_Paulo';
const DAY = 86_400_000;

// ---- relógio simulado ------------------------------------------------------------------------------
const RealDate = Date;
const REAL_NOW = RealDate.now();
let clock: number | null = null;
globalThis.Date = new Proxy(RealDate, {
  construct: (target, args: number[]) =>
    args.length === 0 && clock !== null
      ? new target(clock)
      : new target(...(args as [number])),
  get: (target, key) =>
    key === 'now'
      ? () => clock ?? RealDate.now()
      : (Reflect.get(target, key) as unknown),
});

// ---- sorteio reproduzível --------------------------------------------------------------------------
let state = 20261203;
function rnd() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(list: readonly T[]) => list[int(0, list.length - 1)];
const chance = (p: number) => rnd() < p;
function weighted<T>(list: readonly (readonly [T, number])[]): T {
  let r = rnd() * list.reduce((s, [, w]) => s + w, 0);
  for (const [value, w] of list) if ((r -= w) <= 0) return value;
  return list[list.length - 1][0];
}
const money = (v: number) => Math.round(v * 100) / 100;

// ---- dados -----------------------------------------------------------------------------------------
/** código de barras (EAN-13) com dígito válido */
function ean(index: number) {
  const base = `7899${String(41000000 + index * 137).padStart(8, '0')}`;
  const sum = [...base].reduce((s, d, i) => s + +d * (i % 2 ? 3 : 1), 0);
  return base + String((10 - (sum % 10)) % 10);
}

interface Item {
  name: string;
  cat: string;
  price: number;
  cost: number;
  pack: number;
  /** peso na venda */
  w: number;
  packName?: string;
  packPrice?: number;
  bottle?: string;
}
const B = 'Bebidas';
const item = (
  name: string,
  cat: string,
  price: number,
  cost: number,
  pack: number,
  w: number,
  extra: Partial<Item> = {},
): Item => ({ name, cat, price, cost, pack, w, ...extra });
const CATALOG: Item[] = [
  item('Cerveja Skol Pilsen Lata 350ml', B, 3.99, 2.85, 12, 10, {
    packPrice: 44.9,
  }),
  item('Cerveja Brahma Chopp Lata 350ml', B, 4.29, 3.05, 12, 10, {
    packPrice: 47.9,
  }),
  item('Cerveja Antarctica Pilsen Lata 350ml', B, 3.89, 2.75, 12, 6, {
    packPrice: 43.9,
  }),
  item('Cerveja Itaipava Lata 350ml', B, 3.49, 2.4, 12, 6, { packPrice: 38.9 }),
  item('Cerveja Heineken Long Neck 330ml', B, 7.99, 5.6, 6, 9, {
    packPrice: 44.9,
  }),
  item('Cerveja Heineken Lata 350ml', B, 6.49, 4.55, 12, 8, {
    packPrice: 73.9,
  }),
  item('Cerveja Budweiser Long Neck 330ml', B, 6.99, 4.8, 6, 5, {
    packPrice: 39.9,
  }),
  item('Cerveja Amstel Lata 350ml', B, 4.49, 3.15, 12, 7, { packPrice: 50.9 }),
  item('Cerveja Corona Extra Long Neck 330ml', B, 8.49, 6.1, 6, 5, {
    packPrice: 48.9,
  }),
  item('Cerveja Spaten Long Neck 355ml', B, 6.79, 4.7, 6, 5, {
    packPrice: 38.9,
  }),
  item('Cerveja Original 600ml', B, 11.9, 8.3, 24, 6, {
    packName: 'caixa',
    packPrice: 269.9,
    bottle: 'Garrafa 600ml',
  }),
  item('Cerveja Skol Litrão 1L', B, 10.99, 7.6, 12, 7, {
    packName: 'caixa',
    packPrice: 124.9,
    bottle: 'Litrão 1L',
  }),
  item('Cerveja Brahma Litrão 1L', B, 11.49, 7.9, 12, 7, {
    packName: 'caixa',
    packPrice: 129.9,
    bottle: 'Litrão 1L',
  }),
  item('Coca-Cola Original 2L', B, 11.49, 8.2, 6, 9, { packPrice: 65.9 }),
  item('Coca-Cola Zero Lata 350ml', B, 5.49, 3.4, 12, 5, { packPrice: 59.9 }),
  item('Coca-Cola Retornável 2L', B, 8.49, 5.9, 8, 4, {
    packName: 'engradado',
    packPrice: 64.9,
    bottle: 'Pet Retornável 2L',
  }),
  item('Guaraná Antarctica 2L', B, 9.49, 6.4, 6, 6, { packPrice: 53.9 }),
  item('Fanta Laranja 2L', B, 8.99, 6.1, 6, 4, { packPrice: 50.9 }),
  item('Pepsi 2L', B, 8.49, 5.7, 6, 3, { packPrice: 47.9 }),
  item('Água Mineral sem Gás 500ml', B, 2.5, 0.95, 12, 7, { packPrice: 24.9 }),
  item('Água Mineral com Gás 500ml', B, 3, 1.2, 12, 4, { packPrice: 29.9 }),
  item('Água Mineral Galão 20L', B, 14, 7.5, 1, 4, { bottle: 'Galão 20L' }),
  item('Red Bull Energy Drink 250ml', B, 10.99, 7.6, 24, 5, {
    packName: 'caixa',
    packPrice: 249.9,
  }),
  item('Monster Energy 473ml', B, 11.49, 7.9, 6, 4, { packPrice: 65.9 }),
  item('Suco Del Valle Uva 1L', B, 8.99, 5.9, 6, 2),
  item('Vodka Smirnoff 998ml', B, 42.9, 31.5, 12, 2, { packName: 'caixa' }),
  item('Vodka Absolut 1L', B, 99.9, 74, 12, 0.6, { packName: 'caixa' }),
  item('Whisky Johnnie Walker Red Label 1L', B, 109.9, 82, 12, 0.8, {
    packName: 'caixa',
  }),
  item('Whisky Jack Daniels 1L', B, 169.9, 128, 12, 0.5, { packName: 'caixa' }),
  item('Gin Tanqueray 750ml', B, 129.9, 96, 12, 0.6, { packName: 'caixa' }),
  item('Cachaça 51 965ml', B, 15.9, 10.4, 12, 3, { packName: 'caixa' }),
  item('Cachaça Ypióca Ouro 965ml', B, 24.9, 16.8, 12, 1, {
    packName: 'caixa',
  }),
  item('Vinho Tinto Pérgola Suave 1L', B, 27.9, 18.5, 12, 1.5, {
    packName: 'caixa',
  }),
  item('Vinho Casillero del Diablo Cabernet 750ml', B, 54.9, 38, 6, 0.7, {
    packName: 'caixa',
  }),
  item('Campari 998ml', B, 59.9, 44, 12, 0.6, { packName: 'caixa' }),
  item('Skol Beats Senses Lata 269ml', B, 6.49, 4.4, 8, 4, { packPrice: 48.9 }),
  item('Ice Smirnoff Long Neck 275ml', B, 8.49, 5.7, 6, 3, { packPrice: 47.9 }),
  item('Cigarro Marlboro Vermelho', 'Cigarros', 1, 0.56, 20, 4, {
    packName: 'maço',
    packPrice: 14,
  }),
  item('Cigarro Dunhill Azul', 'Cigarros', 1.25, 0.62, 20, 2, {
    packName: 'maço',
    packPrice: 15.5,
  }),
  item('Cigarro Rothmans Azul', 'Cigarros', 0.75, 0.42, 20, 3, {
    packName: 'maço',
    packPrice: 10,
  }),
  item('Doritos Queijo Nacho 120g', 'Salgadinhos', 12.9, 8.5, 1, 3),
  item('Ruffles Original 115g', 'Salgadinhos', 11.9, 7.9, 1, 3),
  item('Amendoim Japonês Dori 150g', 'Salgadinhos', 6.5, 3.8, 1, 3),
  item('Torcida Churrasco 70g', 'Salgadinhos', 4, 2.3, 1, 3),
  item('Copo Descartável 300ml (100 un)', 'Mercearia', 9.9, 5.6, 1, 2),
  item('Isqueiro BIC Maxi', 'Mercearia', 6.5, 3.9, 1, 2),
  item('Bala Halls Extra Forte', 'Mercearia', 2.5, 1.35, 1, 3),
  item('Gelo em Cubos 5kg', 'Gelo e carvão', 12, 5.5, 1, 8),
  item('Gelo de Coco 190g', 'Gelo e carvão', 3.5, 1.8, 1, 4),
  item('Carvão Vegetal 3kg', 'Gelo e carvão', 17.9, 10.9, 1, 4),
  item('Carvão Vegetal 5kg', 'Gelo e carvão', 26.9, 16.8, 1, 2),
];
const BOTTLES: Record<string, number> = {
  'Garrafa 600ml': 3,
  'Litrão 1L': 4,
  'Pet Retornável 2L': 6,
  'Galão 20L': 30,
};

interface StoreDef {
  name: string;
  street: string;
  number: string;
  neighborhood: string;
  zip: string;
  /** movimento da loja: cerca de 1,75 × isto em vendas num dia médio */
  perDay: number;
  rent: number;
}
interface Member {
  name: string;
  job: string;
  salary: number;
  /** papel e índices das lojas */
  role: Role;
  stores: number[];
  general?: boolean;
}
interface OrgDef {
  slug: string;
  root: string;
  razao: string;
  fantasia: string;
  owner: string;
  ddd: string;
  city: string;
  uf: string;
  plan: string;
  daysAgo: number;
  /** dias atrás em que parou de operar */
  stopped?: number;
  stores: StoreDef[];
  members: Member[];
  outside: {
    name: string;
    job: string;
    store: number;
    salary?: number;
    daily?: number;
  }[];
  customers: { name: string; limit: number | null; business: boolean }[];
  referral?: 'rep1' | 'rep2' | 'org1';
}
const st = (
  name: string,
  street: string,
  number: string,
  neighborhood: string,
  zip: string,
  perDay: number,
  rent: number,
): StoreDef => ({ name, street, number, neighborhood, zip, perDay, rent });
const m = (
  name: string,
  job: string,
  salary: number,
  role: Role,
  stores: number[],
  general = false,
): Member => ({ name, job, salary, role, stores, general });
const c = (name: string, limit: number | null, business = true) => ({
  name,
  limit,
  business,
});

const ORGS: OrgDef[] = [
  {
    slug: 'adegaimperial',
    root: '41872653',
    razao: 'Imperial Comércio de Bebidas Ltda',
    fantasia: 'Adega Imperial',
    owner: 'Marcos Antônio Cavalcanti',
    ddd: '81',
    city: 'Recife',
    uf: 'PE',
    plan: 'Profissional',
    daysAgo: 90,
    stores: [
      st(
        'Boa Viagem',
        'Rua dos Navegantes',
        '1420',
        'Boa Viagem',
        '51020010',
        20,
        6800,
      ),
      st(
        'Casa Amarela',
        'Estrada do Arraial',
        '3105',
        'Casa Amarela',
        '52070230',
        15,
        3900,
      ),
      st(
        'Boa Vista',
        'Rua da Soledade',
        '287',
        'Boa Vista',
        '50070040',
        11,
        3400,
      ),
    ],
    members: [
      m(
        'Patrícia Cavalcanti de Melo',
        'Gerente geral',
        4800,
        'MANAGER',
        [0, 1, 2],
        true,
      ),
      m('Renato Barbosa da Silva', 'Gerente de loja', 3200, 'MANAGER', [0]),
      m('Juliana Ferreira Lins', 'Gerente de loja', 3000, 'MANAGER', [1]),
      m('Wellington dos Santos', 'Operador de caixa', 1720, 'EMPLOYEE', [0]),
      m('Camila Rodrigues Alves', 'Operadora de caixa', 1720, 'EMPLOYEE', [0]),
      m('Jefferson Lima do Nascimento', 'Balconista', 1650, 'EMPLOYEE', [1]),
      m('Tatiane Gomes Pereira', 'Balconista', 1650, 'EMPLOYEE', [1]),
      m('Everton Souza Marinho', 'Balconista', 1650, 'EMPLOYEE', [2]),
      m('Larissa Araújo Campos', 'Operadora de caixa', 1720, 'EMPLOYEE', [2]),
    ],
    outside: [
      {
        name: 'Severino José da Silva',
        job: 'Entregador',
        store: 0,
        salary: 1850,
      },
      {
        name: 'Edvaldo Pereira Torres',
        job: 'Estoquista',
        store: 1,
        salary: 1680,
      },
      {
        name: 'Maria das Dores Santana',
        job: 'Faxineira',
        store: 0,
        daily: 130,
      },
      { name: 'Rosângela Batista', job: 'Faxineira', store: 1, daily: 120 },
    ],
    customers: [
      c('Bar do Tonho', 2500),
      c('Restaurante Sabor do Mar', 4000),
      c('Espetinho da Praça', 1500),
      c('Pousada Maré Alta', 3000),
      c('Pizzaria Bella Massa', 2000),
      c('Lanchonete Dois Irmãos', 1200),
      c('Quiosque Sol Nascente', 1800),
      c('Buffet Encanto Festas', 5000),
      c('José Carlos Monteiro', 400, false),
      c('Ana Paula Tavares', 300, false),
      c('Rodrigo Albuquerque', 500, false),
      c('Fernanda Lopes Guimarães', null, false),
      c('Luiz Henrique Duarte', 250, false),
      c('Cícero Romão Bezerra', 200, false),
    ],
  },
  {
    slug: 'diskgelada',
    root: '37915428',
    razao: 'Oliveira e Prado Distribuidora de Bebidas Ltda',
    fantasia: 'Disk Gelada BH',
    owner: 'Cristiane Oliveira Prado',
    ddd: '31',
    city: 'Belo Horizonte',
    uf: 'MG',
    plan: 'Básico',
    daysAgo: 70,
    referral: 'rep1',
    stores: [
      st('Savassi', 'Rua Pernambuco', '1182', 'Savassi', '30130151', 15, 5200),
      st(
        'Padre Eustáquio',
        'Rua Padre Eustáquio',
        '2240',
        'Padre Eustáquio',
        '30720100',
        11,
        3100,
      ),
    ],
    members: [
      m('Anderson Moreira Dias', 'Gerente', 3100, 'MANAGER', [0, 1]),
      m('Bruna Martins Resende', 'Operadora de caixa', 1700, 'EMPLOYEE', [0]),
      m('Thiago Henrique Fonseca', 'Balconista', 1620, 'EMPLOYEE', [0]),
      m('Gleice Aparecida Rocha', 'Balconista', 1620, 'EMPLOYEE', [1]),
    ],
    outside: [
      {
        name: 'Geraldo Magela Teixeira',
        job: 'Entregador',
        store: 0,
        salary: 1800,
      },
      {
        name: 'Lourdes Aparecida Costa',
        job: 'Faxineira',
        store: 0,
        daily: 140,
      },
    ],
    customers: [
      c('Boteco do Juca', 2000),
      c('Churrascaria Fogo Mineiro', 3500),
      c('Bar Esquina da Serra', 1500),
      c('Cantina Dona Lucinha Reis', 1000),
      c('Paulo Sérgio Andrade', 300, false),
      c('Vanessa Cristina Nunes', 250, false),
      c('Leonardo Vilela Matos', null, false),
    ],
  },
  {
    slug: 'emporiodasaguas',
    root: '29463817',
    razao: 'Empório das Águas Comércio Varejista Ltda',
    fantasia: 'Empório das Águas',
    owner: 'Roberto Conceição Sacramento',
    ddd: '71',
    city: 'Salvador',
    uf: 'BA',
    plan: 'Avançado',
    daysAgo: 75,
    referral: 'rep2',
    stores: [
      st('Pituba', 'Rua Minas Gerais', '410', 'Pituba', '41830020', 13, 4500),
      st('Itapuã', 'Rua da Música', '95', 'Itapuã', '41610200', 10, 2600),
    ],
    members: [
      m('Daniela Sacramento Reis', 'Gerente', 2900, 'MANAGER', [0]),
      m('Uelinton Jesus dos Anjos', 'Balconista', 1600, 'EMPLOYEE', [0]),
      m('Jaqueline Bispo Sena', 'Balconista', 1600, 'EMPLOYEE', [1]),
      m('Ícaro Nascimento Paixão', 'Operador de caixa', 1650, 'EMPLOYEE', [1]),
    ],
    outside: [
      {
        name: 'Antônio Carlos Bispo',
        job: 'Entregador',
        store: 0,
        salary: 1750,
      },
      { name: 'Neuza Santos Barreto', job: 'Faxineira', store: 1, daily: 110 },
    ],
    customers: [
      c('Barraca Lua Cheia', 2500),
      c('Acarajé da Nininha', 800),
      c('Restaurante Dendê e Cia', 2500),
      c('Edmilson Ferreira Góes', 300, false),
      c('Ivone Souza Cerqueira', 200, false),
    ],
  },
  {
    slug: 'depositodogaucho',
    root: '33586192',
    razao: 'Schneider e Filhos Bebidas Ltda',
    fantasia: 'Depósito do Gaúcho',
    owner: 'Volnei Schneider',
    ddd: '51',
    city: 'Porto Alegre',
    uf: 'RS',
    plan: 'Essencial',
    daysAgo: 60,
    stopped: 10,
    referral: 'rep1',
    stores: [
      st(
        'Cidade Baixa',
        'Rua da República',
        '533',
        'Cidade Baixa',
        '90050321',
        12,
        3300,
      ),
    ],
    members: [
      m('Gustavo Schneider', 'Gerente', 2700, 'MANAGER', [0]),
      m('Aline Müller Kraemer', 'Balconista', 1750, 'EMPLOYEE', [0]),
    ],
    outside: [
      {
        name: 'Jair Antunes Machado',
        job: 'Entregador',
        store: 0,
        salary: 1800,
      },
    ],
    customers: [
      c('Galeteria Serra Alta', 1800),
      c('Bar Opinião do Povo', 1200),
      c('Marlene Becker', 200, false),
    ],
  },
  {
    slug: 'centralgelada',
    root: '58237401',
    razao: 'Central Gelada Distribuidora Ltda',
    fantasia: 'Central Gelada',
    owner: 'Leandro Borges Naves',
    ddd: '62',
    city: 'Goiânia',
    uf: 'GO',
    plan: 'Trial',
    daysAgo: 8,
    referral: 'org1',
    stores: [
      st(
        'Setor Bueno',
        'Avenida T-4',
        '1078',
        'Setor Bueno',
        '74230030',
        10,
        3800,
      ),
    ],
    members: [
      m('Kátia Borges Naves', 'Gerente', 2500, 'MANAGER', [0]),
      m('Diego Ribeiro Arantes', 'Balconista', 1600, 'EMPLOYEE', [0]),
    ],
    outside: [],
    customers: [
      c('Pamonharia Goiás Velho', 800),
      c('Espetinho do Divino', 700),
      c('Sebastião Camargo', 200, false),
    ],
  },
  {
    slug: 'canecaobebidas',
    root: '46109375',
    razao: 'Canecão Comércio de Bebidas Ltda',
    fantasia: 'Canecão Bebidas',
    owner: 'Simone Kowalski Ramos',
    ddd: '41',
    city: 'Curitiba',
    uf: 'PR',
    plan: 'Trial',
    daysAgo: 32,
    stopped: 18,
    stores: [
      st(
        'Água Verde',
        'Avenida República Argentina',
        '1960',
        'Água Verde',
        '80620010',
        7,
        2900,
      ),
    ],
    members: [m('Rafael Kowalski', 'Balconista', 1700, 'EMPLOYEE', [0])],
    outside: [],
    customers: [c('Bar Pinhão Assado', 900), c('Osvaldo Zanetti', 150, false)],
  },
];

const ascii = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const emailOf = (name: string, slug: string) => {
  const parts = ascii(name).split(' ');
  return `${parts[0]}.${parts[parts.length - 1]}@${slug}.example`;
};
const phone = (ddd: string) => `${ddd}990${int(100000, 999999)}`;

/** Instante de `daysAgo` dias atrás às h:min no horário de Brasília. */
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(
  REAL_NOW,
);
const at = (daysAgo: number, h: number, min = 0) =>
  RealDate.parse(`${TODAY}T03:00:00.000Z`) -
  daysAgo * DAY +
  (h * 60 + min) * 60_000;
const errors = new Map<string, number>();

class Populator {
  private readonly prisma: PrismaService;
  private readonly audit: AuditContext;
  private passwordHash = '';
  private codes: Record<string, string> = {};
  private logins: { empresa: string; papel: string; e_mail: string }[] = [];

  constructor(private readonly app: INestApplicationContext) {
    this.prisma = app.get(PrismaService);
    this.audit = app.get(AuditContext);
  }

  /** Executa como o usuário, na rota e no instante dados. */
  private async as<T>(
    userId: string,
    endpoint: string,
    time: number,
    fn: () => Promise<T>,
  ): Promise<T> {
    clock = time;
    return this.audit.run({ userId, endpoint, withDeleted: false }, fn);
  }

  /** Operação que a regra de negócio pode recusar (limite, estoque): conta e segue. */
  private async attempt<T>(fn: () => Promise<T>): Promise<T | undefined> {
    try {
      return await fn();
    } catch (error) {
      const e = error as { status?: number; message: string };
      if (!e.status) throw error;
      const key = e.message.replace(/"[^"]*"|[\d.,]+/g, '#').slice(0, 90);
      errors.set(key, (errors.get(key) ?? 0) + 1);
      return undefined;
    }
  }

  async run() {
    if (
      await this.prisma.company.findFirst({
        where: { cnpj: buildCnpj(`${ORGS[0].root}0001`) },
      })
    )
      throw new Error('O banco já foi populado.');
    const admin = await this.prisma.user.findFirst({
      where: { platformRole: 'SUPERADMIN' },
    });
    if (!admin) throw new Error('Rode antes: npm run db:seed');
    this.passwordHash = await bcrypt.hash(PASSWORD, 10);

    const referrals = this.app.get(ReferralsService);
    for (const [key, name, code] of [
      ['rep1', 'Sandra Regina Valadares', 'SANDRA-VAL'],
      ['rep2', 'Fábio Lacerda Pinto', 'FABIO-LAC'],
    ]) {
      const email = emailOf(name, 'representantes');
      await this.as(
        admin.id,
        'POST /api/platform/representatives',
        at(95, 10),
        () =>
          referrals.createRepresentative({
            name,
            code,
            email,
            phone: phone('11'),
            pixKey: email,
          }),
      );
      this.codes[key] = code;
    }
    for (const def of ORGS) await this.organization(def, admin.id);
    await this.platformExtras(admin.id);
    clock = null;
    console.table(this.logins);
    console.log(`Senha de todos: ${PASSWORD}`);
    console.log('Operações recusadas pelas regras (normal):', errors);
  }

  private async organization(def: OrgDef, adminId: string) {
    const { prisma, app } = this;
    console.log(`> ${def.fantasia} (${def.daysAgo} dias)`);
    const memberships = app.get(MembershipsService);
    const expenses = app.get(ExpensesService);
    const employees = app.get(EmployeesService);
    const platform = app.get(PlatformService);

    // ---- cadastro ----
    const t0 = at(def.daysAgo, 8);
    clock = t0;
    const ownerEmail = emailOf(def.owner, def.slug);
    const first = def.stores[0];
    const session = await this.audit.run(
      { userId: null, endpoint: 'POST /api/auth/signup', withDeleted: false },
      () =>
        app.get(AuthService).signup({
          name: def.owner,
          email: ownerEmail,
          password: PASSWORD,
          phone: phone(def.ddd),
          cnpj: buildCnpj(`${def.root}0001`),
          razaoSocial: def.razao,
          nomeFantasia: def.fantasia,
          storeName: first.name,
          acceptTerms: true,
          referralCode: def.referral ? this.codes[def.referral] : undefined,
          discoverySource: def.referral?.startsWith('rep')
            ? 'REPRESENTATIVE'
            : def.referral
              ? 'WORD_OF_MOUTH'
              : (['GOOGLE', 'INSTAGRAM', 'WHATSAPP'] as const)[
                  Number(def.ddd) % 3
                ],
          storeAddress: {
            phone: phone(def.ddd),
            zipCode: first.zip,
            street: first.street,
            number: first.number,
            neighborhood: first.neighborhood,
            city: def.city,
            state: def.uf,
          },
        }),
    );
    const owner = session.user;
    const company = await prisma.company.findFirstOrThrow({
      where: { cnpj: buildCnpj(`${def.root}0001`) },
    });
    const companyId = company.id;
    const keys = { companyId, organizationId: company.organizationId };
    const own = <T>(route: string, time: number, fn: () => Promise<T>) =>
      this.as(owner.id, route, time, fn);
    this.logins.push({
      empresa: def.fantasia,
      papel: 'Dono',
      e_mail: ownerEmail,
    });

    if (def.slug === 'adegaimperial') {
      const mine = await own('GET /api/organizations/:id/referrals', t0, () =>
        app.get(ReferralsService).forOrganization(keys.organizationId),
      );
      const org = await prisma.organization.findFirstOrThrow({
        where: { id: keys.organizationId },
      });
      if (!org.referralCode) throw new Error(JSON.stringify(mine));
      this.codes.org1 = org.referralCode;
    }

    for (const [i, s] of def.stores.slice(1).entries())
      await own(
        'POST /api/companies/:companyId/stores',
        at(def.daysAgo, 8, 10 + i),
        () =>
          app.get(StoresService).create(companyId, {
            name: s.name,
            cnpj: buildCnpj(`${def.root}000${i + 2}`),
            phone: phone(def.ddd),
            zipCode: s.zip,
            street: s.street,
            number: s.number,
            neighborhood: s.neighborhood,
            city: def.city,
            state: def.uf,
          }),
      );
    const rows = await prisma.store.findMany({ where: { companyId } });
    const stores = def.stores.map((d) => ({
      ...d,
      id: rows.find((r) => r.name === d.name)!.id,
    }));

    // ---- equipe ----
    const ownerMembership = await prisma.membership.findFirstOrThrow({
      where: { companyId, userId: owner.id },
    });
    const actor = {
      companyId,
      organizationId: keys.organizationId,
      membershipId: ownerMembership.id,
      role: 'OWNER',
    } as unknown as CompanyTenant;
    const month = monthInTz(new RealDate(t0), TZ);
    const cost = (
      employeeId: string,
      time: number,
      dto: Parameters<ExpensesService['createEmployeeCost']>[2],
    ) =>
      own('POST /api/companies/:companyId/employees/:id/costs', time, () =>
        expenses.createEmployeeCost(companyId, employeeId, dto),
      );
    const payroll = async (
      employeeId: string,
      salary: number,
      time: number,
    ) => {
      await cost(employeeId, time, { kind: 'SALARY', month, amount: salary });
      await cost(employeeId, time, {
        kind: 'EMPLOYEE_COST',
        name: 'FGTS',
        month,
        percent: 8,
      });
      await cost(employeeId, time, {
        kind: 'EMPLOYEE_COST',
        name: 'Vale-transporte',
        month,
        amount: 198,
      });
    };
    const team: { userId: string; role: Role; storeIds: string[] }[] = [
      { userId: owner.id, role: 'OWNER', storeIds: stores.map((s) => s.id) },
    ];
    for (const [i, member] of def.members.entries()) {
      const time = at(def.daysAgo, 8, 20 + i);
      const email = emailOf(member.name, def.slug);
      const storeIds = member.stores.map((x) => stores[x].id);
      const invited = await own(
        'POST /api/companies/:companyId/members',
        time,
        () =>
          memberships.invite(actor, owner, {
            name: member.name,
            email,
            stores: storeIds.map((storeId) => ({ storeId, role: member.role })),
          }),
      );
      // O convidado "criou a senha" pelo link.
      await this.as(
        invited.userId,
        'POST /api/auth/reset-password',
        time,
        async () => {
          await prisma.user.update({
            where: { id: invited.userId },
            data: { passwordHash: this.passwordHash, phone: phone(def.ddd) },
          });
        },
      );
      if (member.general)
        await own(
          'PUT /api/companies/:companyId/members/:id/general-manager',
          time,
          () =>
            memberships.setGeneralManager(
              companyId,
              ownerMembership.id,
              invited.membershipId,
              true,
            ),
        );
      const employee = await own(
        'PUT /api/companies/:companyId/members/:id/employee',
        time,
        () =>
          employees.saveMember(companyId, invited.membershipId, {
            jobTitle: member.job,
            payType: EmployeePayType.MONTHLY,
          }),
      );
      await payroll(employee.id, member.salary, time);
      team.push({ userId: invited.userId, role: member.role, storeIds });
      this.logins.push({
        empresa: def.fantasia,
        papel: member.general
          ? 'Gerente geral'
          : member.role === 'MANAGER'
            ? 'Gerente'
            : 'Atendente',
        e_mail: email,
      });
    }
    const dailyWorkers: { id: string; storeId: string; rate: number }[] = [];
    for (const person of def.outside) {
      const time = at(def.daysAgo, 8, 40);
      const storeId = stores[person.store].id;
      const employee = await own(
        'POST /api/companies/:companyId/employees',
        time,
        () =>
          employees.create(keys, {
            name: person.name,
            jobTitle: person.job,
            payType: person.daily ? 'DAILY' : 'MONTHLY',
            dailyRate: person.daily ?? null,
            storeId,
          }),
      );
      if (person.daily)
        dailyWorkers.push({ id: employee.id, storeId, rate: person.daily });
      else await payroll(employee.id, person.salary!, time);
    }

    // ---- contas da loja (a luz muda todo mês) ----
    const lights: { id: string; base: number }[] = [];
    for (const s of stores)
      for (const [name, amount] of [
        ['Aluguel', s.rent],
        ['Luz', 900 + s.perDay * 25],
        ['Água', 145],
        ['Internet', 119.9],
        ['Contador', 350],
      ] as const) {
        await own(
          'POST /api/companies/:companyId/stores/:targetStoreId/bills',
          at(def.daysAgo, 8, 45),
          () => expenses.createBill(companyId, s.id, { name, month, amount }),
        );
        if (name === 'Luz') {
          const e = await prisma.expense.findFirstOrThrow({
            where: { storeId: s.id, name: 'Luz' },
          });
          lights.push({ id: e.id, base: amount });
        }
      }

    // ---- catálogo ----
    const categories = await prisma.productCategory.findMany({
      where: { companyId },
    });
    const bottleTypes: Record<string, string> = {};
    for (const [name, price] of Object.entries(BOTTLES))
      bottleTypes[name] = (
        await own(
          'POST /api/companies/:companyId/bottle-types',
          at(def.daysAgo, 8, 50),
          () => app.get(BottleTypesService).create(companyId, { name, price }),
        )
      ).id;
    const suppliers: string[] = [];
    for (const name of [
      'Ambev',
      'Coca-Cola FEMSA',
      'Grupo Petrópolis',
      `Águas Minerais ${def.city}`,
    ])
      suppliers.push(
        (
          await own(
            'POST /api/companies/:companyId/suppliers',
            at(def.daysAgo, 8, 50),
            () => app.get(SuppliersService).create(companyId, { name }),
          )
        ).id,
      );
    for (const [i, p] of CATALOG.entries())
      await own(
        'POST /api/companies/:companyId/products',
        at(def.daysAgo, 8, 51),
        () =>
          app.get(ProductsService).create(companyId, {
            name: p.name,
            code: ean(i),
            packQuantity: p.pack,
            packName: p.packName,
            bottleTypeId: p.bottle ? bottleTypes[p.bottle] : undefined,
            categoryId: categories.find((x) => x.name === p.cat)!.id,
            stores: stores.map((s, si) => {
              // Cada loja tem o seu preço; em bebida, terminado em 9 centavos.
              const factor = 1 + si * 0.03;
              const shop = (v: number) =>
                si === 0 || p.cat === 'Cigarros'
                  ? v
                  : money(Math.round(v * factor * 10) / 10 - 0.01);
              return {
                storeId: s.id,
                price: shop(p.price),
                packPrice: p.packPrice && shop(p.packPrice),
                costPrice: p.cost,
              };
            }),
          }),
      );

    // ---- clientes ----
    const customers: { id: string; business: boolean; storeId: string }[] = [];
    for (const [i, cust] of def.customers.entries()) {
      const s = stores[i % stores.length];
      const created = await own(
        'POST /api/companies/:companyId/customers',
        at(def.daysAgo, 8, 53),
        () =>
          app.get(CustomersService).create(
            companyId,
            {
              name: cust.name,
              phone: phone(def.ddd),
              creditLimit: cust.limit,
              zipCode: s.zip,
              street: s.street,
              number: String(int(20, 2900)),
              neighborhood: s.neighborhood,
              city: def.city,
              state: def.uf,
            },
            'OWNER',
          ),
      );
      customers.push({
        id: created.id,
        business: cust.business,
        storeId: s.id,
      });
    }
    const channels = await prisma.saleChannel.findMany({
      where: { companyId },
    });
    const channel = (name: string) =>
      channels.find((x) => x.name.startsWith(name))!.id;
    const channelWeights = [
      [channel('Balcão'), 62],
      [channel('WhatsApp'), 20],
      [channel('iFood'), 8],
      [channel('Zé'), 8],
      [channel('Anota'), 2],
    ] as const;

    for (const s of stores)
      for (const typeId of Object.values(bottleTypes))
        await own(
          'POST /api/stores/:storeId/bottle-movements',
          at(def.daysAgo, 8, 55),
          () =>
            app.get(BottleMovementsService).registerManual(s.id, companyId, {
              bottleTypeId: typeId,
              type: 'MANUAL_ADJUSTMENT',
              quantity: 240,
              description: 'Contagem inicial',
            }),
        );

    // ---- operação dia a dia ----
    const last = def.stopped ?? 0;
    const planRow = await prisma.plan.findFirstOrThrow({
      where: { name: def.plan },
    });
    for (let d = def.daysAgo; d >= last; d--) {
      // Assinatura: paga (ou compra) ao fim dos 14 dias de teste.
      if (d === def.daysAgo - 13 && def.plan !== 'Trial') {
        if (def.slug === 'emporiodasaguas') {
          const purchases = app.get(PurchasesService);
          await own('POST /api/organizations/:id/purchases', at(d, 9), () =>
            purchases.request(keys.organizationId, owner.id, planRow.id),
          );
          const p = await prisma.planPurchase.findFirstOrThrow({
            where: { organizationId: keys.organizationId },
          });
          await this.as(
            adminId,
            'POST /api/platform/purchases/:id/confirm',
            at(d, 14),
            () => purchases.confirm(p.id),
          );
        } else
          await this.as(
            adminId,
            'PATCH /api/platform/organizations/:id',
            at(d, 9),
            () =>
              platform.updateOrganization(keys.organizationId, {
                planId: planRow.id,
                subscriptionStatus: 'ACTIVE',
              }),
          );
      }
      const day = new RealDate(at(d, 12));
      if (day.getUTCDate() === 1 && d !== def.daysAgo)
        for (const light of lights)
          await own(
            'PUT /api/companies/:companyId/expenses/:id',
            at(d, 9),
            () =>
              expenses.setValue(companyId, light.id, {
                month: monthInTz(day, TZ),
                amount: money(light.base * (0.88 + rnd() * 0.3)),
              }),
          );
      for (const s of stores)
        await this.storeDay({
          d,
          isLast: d === last,
          store: s,
          companyId,
          team: team.filter((x) => x.storeIds.includes(s.id)),
          customers: customers.filter((x) => x.storeId === s.id),
          dailyWorkers: dailyWorkers.filter((x) => x.storeId === s.id),
          channelWeights,
          suppliers,
          newStore: d === def.daysAgo,
        });
    }

    if (def.slug === 'depositodogaucho')
      await this.as(
        adminId,
        'PATCH /api/platform/organizations/:id',
        at(9, 9),
        () =>
          platform.updateOrganization(keys.organizationId, {
            subscriptionStatus: 'PAST_DUE',
          }),
      );
    if (def.slug === 'diskgelada') {
      const avancado = await prisma.plan.findFirstOrThrow({
        where: { name: 'Avançado' },
      });
      await own('POST /api/organizations/:id/purchases', at(2, 15), () =>
        app
          .get(PurchasesService)
          .request(keys.organizationId, owner.id, avancado.id),
      );
    }
  }

  private async storeDay(ctx: {
    d: number;
    isLast: boolean;
    newStore: boolean;
    store: StoreDef & { id: string };
    companyId: string;
    team: { userId: string; role: Role; storeIds: string[] }[];
    customers: { id: string; business: boolean; storeId: string }[];
    dailyWorkers: { id: string; storeId: string; rate: number }[];
    channelWeights: readonly (readonly [string, number])[];
    suppliers: string[];
  }) {
    const { app, prisma } = this;
    const { d, store, companyId, team } = ctx;
    const storeId = store.id;
    const sales = app.get(SalesService);
    const cash = app.get(CashRegisterService);
    const tabs = app.get(CommandTabsService);
    const bottles = app.get(BottleMovementsService);
    const boss = team.find((x) => x.role === 'MANAGER') ?? team[0];
    const sellers = team.filter((x) => x.role === 'EMPLOYEE');
    const seller = () =>
      sellers.length && chance(0.88) ? pick(sellers) : boss;
    const weekday = new RealDate(at(d, 12)).getUTCDay();

    // ---- reposição de manhã (hoje alguns produtos ficam baixos, para o aviso de estoque) ----
    const offers = await prisma.storeProduct.findMany({
      where: { storeId },
      include: { product: true },
    });
    const info = offers.map((o) => ({
      ...o,
      def: CATALOG.find((x) => x.name === o.product.name)!,
    }));
    for (const o of info) {
      const target = Math.max(40, Math.round(o.def.w * 45));
      if (o.stock >= target * 0.4 || (d < 6 && o.stock > 15)) continue;
      const packs = Math.ceil((target - o.stock) / o.def.pack);
      const quantity = packs * o.def.pack;
      await this.as(
        boss.userId,
        'POST /api/stores/:storeId/products/:id/stock-entry',
        at(d, 8, int(56, 58)),
        () => app.get(StoreProductsService).stockEntry(storeId, o.id, quantity),
      );
      const typeId = o.product.bottleTypeId;
      if (typeId && !ctx.newStore) {
        // Troca de vazios por cheios com o fornecedor; às vezes fica devendo alguns.
        const supplierId = o.def.name.startsWith('Água')
          ? ctx.suppliers[3]
          : o.def.name.startsWith('Coca')
            ? ctx.suppliers[1]
            : ctx.suppliers[0];
        for (const [type, n] of [
          ['SUPPLIER_RECEIVE', quantity],
          ['SUPPLIER_SEND', Math.max(1, quantity - pick([0, 0, 2, 6]))],
        ] as const)
          await this.as(
            boss.userId,
            'POST /api/stores/:storeId/bottle-movements',
            at(d, 8, 59),
            () =>
              this.attempt(() =>
                bottles.registerManual(storeId, companyId, {
                  bottleTypeId: typeId,
                  type,
                  quantity: n,
                  supplierId,
                }),
              ),
          );
      }
    }

    const events: {
      t: number;
      fn: () => Promise<unknown>;
      who: string;
      route: string;
    }[] = [];
    const add = (
      t: number,
      who: string,
      route: string,
      fn: () => Promise<unknown>,
    ) => events.push({ t, who, route, fn: () => this.attempt(fn) });

    const opener = seller();
    add(
      at(d, 9, int(0, 12)),
      opener.userId,
      'POST /api/stores/:storeId/cash-register/open',
      () => cash.open(storeId, 200),
    );

    const basket = (business: boolean) => {
      const items = new Map<
        string,
        { storeProductId: string; quantity: number; packs: number }
      >();
      const bottlesOut = new Map<string, number>();
      for (
        let i = weighted([
          [1, 40],
          [2, 33],
          [3, 18],
          [4, 9],
        ]);
        i > 0;
        i--
      ) {
        const o = weighted(info.map((x) => [x, x.def.w] as const));
        if (items.has(o.id)) continue;
        const byPack = o.def.packPrice && chance(business ? 0.75 : 0.3);
        const expensive = o.price > 20;
        const packs = byPack ? (business ? int(1, 3) : 1) : 0;
        const quantity = byPack
          ? 0
          : expensive
            ? 1
            : int(1, o.def.cat === B ? 5 : 2);
        items.set(o.id, { storeProductId: o.id, quantity, packs });
        const type = o.product.bottleTypeId;
        if (type)
          bottlesOut.set(
            type,
            (bottlesOut.get(type) ?? 0) + quantity + packs * o.def.pack,
          );
      }
      return { items: [...items.values()], bottlesOut };
    };
    /** Sem cliente: troca 1 por 1 ou compra o casco. Com cliente: às vezes leva emprestado. */
    const bottlePlan = (out: Map<string, number>, hasCustomer: boolean) => {
      const bottleReturns: { bottleTypeId: string; quantity: number }[] = [];
      const bottlePurchases: typeof bottleReturns = [];
      for (const [bottleTypeId, n] of out) {
        const bought = !hasCustomer && n <= 5 && chance(0.12) ? n : 0;
        if (bought) bottlePurchases.push({ bottleTypeId, quantity: bought });
        const back =
          hasCustomer && chance(0.35) ? Math.floor(n * rnd()) : n - bought;
        if (back > 0) bottleReturns.push({ bottleTypeId, quantity: back });
      }
      return { bottleReturns, bottlePurchases };
    };
    const time = () => {
      const h = weighted([
        [9, 2],
        [10, 4],
        [11, 6],
        [12, 7],
        [13, 5],
        [14, 4],
        [15, 5],
        [16, 7],
        [17, 11],
        [18, 15],
        [19, 16],
        [20, 14],
        [21, 9],
      ]);
      return at(d, h, h === 9 ? int(15, 59) : int(0, 59)) + int(0, 59_000);
    };
    const spot = (): PaymentMethod =>
      weighted([
        ['PIX', 46],
        ['MONEY', 22],
        ['DEBIT', 17],
        ['CREDIT', 15],
      ]);

    // ---- vendas ----
    const factor = [1.1, 0.55, 0.6, 0.7, 0.9, 1.4, 1.65][weekday];
    const count = Math.max(
      2,
      Math.round(store.perDay * 1.75 * factor * (0.8 + rnd() * 0.4)),
    );
    for (let i = 0; i < count; i++) {
      const who = seller();
      const customer =
        ctx.customers.length && chance(0.17) ? pick(ctx.customers) : null;
      const t = time();
      const { items, bottlesOut } = basket(!!customer?.business);
      const fiado = customer && chance(customer.business ? 0.6 : 0.45);
      const base = {
        channelId: weighted(ctx.channelWeights),
        customerId: customer?.id,
        items,
        ...bottlePlan(bottlesOut, !!customer),
        discount:
          chance(0.05) && items.some((x) => x.packs) ? pick([1, 2, 3, 5]) : 0,
      };
      const cancels = chance(0.012);
      add(t, who.userId, 'POST /api/stores/:storeId/sales', async () => {
        let sale = fiado
          ? await this.attempt(() =>
              sales.create(
                storeId,
                companyId,
                who.userId,
                { ...base, paymentMethod: 'CREDIT_STORE' },
                who.role,
              ),
            )
          : undefined;
        sale ??= await sales.create(
          storeId,
          companyId,
          who.userId,
          { ...base, paymentMethod: spot() },
          who.role,
        );
        if (cancels)
          await this.as(
            boss.userId,
            'POST /api/stores/:storeId/sales/:id/cancel',
            t + 240_000,
            () => this.attempt(() => sales.cancel(storeId, sale.id)),
          );
      });
    }

    // ---- comandas (as de hoje, as últimas, ficam abertas) ----
    const tabCount = weekday === 0 || weekday >= 5 ? int(1, 3) : int(0, 1);
    for (
      let i = 0;
      i < Math.max(tabCount, ctx.isLast && d === 0 ? 2 : 0);
      i++
    ) {
      const t =
        d === 0
          ? REAL_NOW - int(20, 70) * 60_000
          : at(d, int(17, 19), int(0, 59));
      const who = seller();
      const chosen = info.filter(
        (o) =>
          !o.product.bottleTypeId && o.def.cat !== 'Cigarros' && o.price < 15,
      );
      const name = pick([
        'Mesa 1',
        'Mesa 2',
        'Mesa 4',
        'Mesa 7',
        'Seu Nelson',
        'Turma do futebol',
        'Balcão 3',
        'Dona Célia',
        'Beto',
      ]);
      add(t, who.userId, 'POST /api/stores/:storeId/command-tabs', async () => {
        const tab = await tabs.create(storeId, companyId, { name });
        for (let k = int(2, 4); k > 0; k--)
          await this.attempt(() =>
            tabs.addItem(storeId, tab.id, {
              storeProductId: weighted(
                chosen.map((x) => [x.id, x.def.w] as const),
              ),
              quantity: int(1, 4),
            }),
          );
        if (d > 0)
          await this.as(
            who.userId,
            'POST /api/stores/:storeId/command-tabs/:id/close',
            t + int(50, 120) * 60_000,
            () =>
              tabs.close(
                storeId,
                companyId,
                who.userId,
                tab.id,
                { paymentMethod: spot() },
                who.role,
              ),
          );
      });
    }

    // ---- fiado recebido e vasilhames devolvidos ----
    for (const customer of ctx.customers)
      if (chance(customer.business ? 0.18 : 0.1)) {
        const t = time();
        const who = seller();
        add(
          t,
          who.userId,
          'POST /api/stores/:storeId/customers/:customerId/payments',
          async () => {
            const debt = await prisma.customerStoreBalance.findFirst({
              where: { customerId: customer.id, storeId },
            });
            if (!debt || debt.balance < 20) return;
            const amount = chance(0.5)
              ? debt.balance
              : Math.max(
                  10,
                  Math.floor((debt.balance * (0.3 + rnd() * 0.5)) / 10) * 10,
                );
            await app
              .get(CustomerPaymentsService)
              .pay(storeId, companyId, customer.id, {
                amount: money(amount),
                paymentMethod: pick(['PIX', 'PIX', 'MONEY', 'DEBIT']),
                allocations: [{ storeId, amount: money(amount) }],
              });
          },
        );
        add(
          t + 60_000,
          who.userId,
          'POST /api/stores/:storeId/customers/:customerId/bottle-returns',
          async () => {
            const owed = await prisma.customerStoreBottleBalance.findMany({
              where: { customerId: customer.id, storeId, balance: { gt: 0 } },
            });
            for (const o of owed)
              await bottles.customerReturn(storeId, companyId, customer.id, {
                bottleTypeId: o.bottleTypeId,
                quantity: Math.ceil(o.balance * (0.4 + rnd() * 0.6)),
              });
          },
        );
      }

    // ---- diária, sangria e fechamento ----
    if (weekday === 2 || weekday === 5)
      for (const w of ctx.dailyWorkers)
        add(
          at(d, 16, 30),
          boss.userId,
          'POST /api/stores/:storeId/daily-payments',
          () =>
            app.get(DailyPaymentsService).create(companyId, storeId, {
              employeeId: w.id,
              day: new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(
                at(d, 12),
              ),
              amount: w.rate,
              paidFromCash: chance(0.6),
            }),
        );
    if (chance(0.12))
      add(
        at(d, 14, int(0, 50)),
        boss.userId,
        'POST /api/stores/:storeId/cash-register/movements',
        () =>
          cash.addMovement(storeId, {
            type: 'OUT',
            amount: pick([18.5, 25, 32, 40, 55]),
            description: pick([
              'Compra de sacolas',
              'Gasolina da moto de entrega',
              'Material de limpeza',
              'Troco para o entregador',
            ]),
          }),
      );
    if (chance(0.5))
      add(
        at(d, 20, int(0, 40)),
        boss.userId,
        'POST /api/stores/:storeId/cash-register/movements',
        async () => {
          const current = await cash.current(storeId);
          const amount =
            Math.floor(((current?.currentBalance ?? 0) * 0.4) / 50) * 50;
          if (amount >= 50)
            await cash.addMovement(storeId, {
              type: 'OUT',
              amount,
              description: 'Recolhimento para o cofre',
            });
        },
      );
    if (d > 0) {
      if (chance(0.06) && !ctx.isLast)
        events.push({
          t: at(d, 24),
          who: 'system',
          route: 'job:cash-auto-close',
          fn: async () => {
            const open = await cash.current(storeId);
            if (open) await cash.closeAutomatically(storeId, open.id);
          },
        });
      else
        add(
          at(d, 22, int(5, 55)),
          boss.userId,
          'POST /api/stores/:storeId/cash-register/close',
          () => cash.close(storeId),
        );
    }

    events.sort((a, b) => a.t - b.t);
    for (const e of events)
      if (e.t < REAL_NOW - 360_000 && e.t > 0)
        await this.as(e.who, e.route, e.t, e.fn);
  }

  /** Comissão paga e avisos da plataforma, com uma enquete votada pelos donos. */
  private async platformExtras(adminId: string) {
    const { prisma, app } = this;
    const confirmed = await prisma.referral.findFirst({
      where: { status: 'CONFIRMED', commissionInCents: { gt: 0 } },
      orderBy: { confirmedAt: 'asc' },
    });
    if (confirmed)
      await this.as(
        adminId,
        'POST /api/platform/referrals/:id/commission-paid',
        at(30, 11),
        () => app.get(ReferralsService).markCommissionPaid(confirmed.id),
      );
    const notifications = app.get(NotificationsService);
    const notify = (
      daysAgo: number,
      dto: Parameters<NotificationsService['create']>[1],
    ) =>
      this.as(
        adminId,
        'POST /api/platform/notifications',
        at(daysAgo, 10),
        () => notifications.create(adminId, dto),
      );
    await notify(25, {
      title: 'Origem da venda no painel',
      body: 'Agora você vê quanto vendeu por balcão, WhatsApp, iFood e Zé Delivery no painel da loja.',
      type: 'UPDATE',
    });
    await notify(6, {
      title: 'Manutenção programada',
      body: 'No domingo, das 3h às 4h, o sistema pode ficar instável por uma atualização.',
      type: 'MAINTENANCE',
    });
    await notify(3, {
      title: 'Qual recurso você quer ver primeiro?',
      body: 'Sua resposta ajuda a decidir o que fazemos em seguida.',
      type: 'POLL',
      pollOptions: [
        'Entrada de mercadoria por nota',
        'Relatório em PDF',
        'Aplicativo para entregador',
      ],
      pollEndsAt: new RealDate(REAL_NOW + 10 * DAY),
    });
    const poll = await prisma.notification.findFirstOrThrow({
      where: { type: 'POLL' },
      include: { pollOptions: true },
    });
    const users = await prisma.user.findMany({
      where: { email: { endsWith: '.example' }, memberships: { some: {} } },
    });
    for (const u of users.filter(() => chance(0.6)))
      await this.as(
        u.id,
        'PUT /api/me/notifications/:id/vote',
        at(int(1, 2), 12),
        () =>
          this.attempt(() =>
            notifications.vote(u.id, poll.id, [pick(poll.pollOptions).id]),
          ),
      );
  }
}

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  if (
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1'].includes(host)
  )
    throw new Error('Só roda num banco local.');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    // Os jobs (fechar caixa, e-mails) não podem rodar com o relógio simulado.
    for (const job of app.get(SchedulerRegistry).getCronJobs().values())
      await job.stop();
    await new Populator(app).run();
  } finally {
    clock = null;
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
