import type { DiscoverySource } from "@/lib/discovery";

/**
 * Contratos da API do backend. O Swagger do backend não descreve corpos nem respostas, então estes
 * tipos foram escritos a partir dos DTOs e dos services (backend/src/**). Datas chegam como texto
 * ISO 8601; dinheiro como número (reais, 2 casas). Fonte única: nenhuma tela declara o formato
 * de uma resposta por conta própria.
 */

// ---- Enumerações -----------------------------------------------------------------------------

export type Role = "OWNER" | "MANAGER" | "EMPLOYEE";
export type PlatformRole = "SUPPORT" | "SUPERADMIN";
export type PaymentMethod = "MONEY" | "PIX" | "DEBIT" | "CREDIT" | "CREDIT_STORE";
export type SaleStatus = "COMPLETED" | "CANCELED";
export type CashStatus = "OPEN" | "CLOSED";
export type CashMovementType = "IN" | "OUT" | "SALE";
export type TabStatus = "OPEN" | "CLOSED";
export type BottleMovementType =
  | "CUSTOMER_BORROW"
  | "CUSTOMER_RETURN"
  | "CUSTOMER_PURCHASE"
  | "SUPPLIER_SEND"
  | "SUPPLIER_RECEIVE"
  | "MANUAL_ADJUSTMENT"
  | "TRANSFER_OUT"
  | "TRANSFER_IN";
export type ManualBottleMovementType = "SUPPLIER_SEND" | "SUPPLIER_RECEIVE" | "MANUAL_ADJUSTMENT";
/** EXEMPT = isenta de mensalidade (parceira ou valor único), até `exemptUntil` (null = vitalícia). */
export type SubscriptionStatus = "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXEMPT";
export type NotificationType = "NEWS" | "UPDATE" | "MAINTENANCE" | "ALERT" | "POLL";
export type AccessMode = "FULL" | "GRACE" | "READ_ONLY";
export type ReadOnlyReason = "TRIAL_EXPIRED" | "PAST_DUE" | "CANCELED" | "EXEMPTION_EXPIRED";

// ---- Genéricos -------------------------------------------------------------------------------

export interface PageMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface MessageResponse {
  message: string;
}

export interface PageQuery {
  page?: number;
  limit?: number;
}

// ---- Autenticação e conta --------------------------------------------------------------------

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  platformRole: PlatformRole | null;
  /** A plataforma redefiniu a senha: só usa o sistema depois de criar uma nova (`/trocar-senha`). */
  mustChangePassword: boolean;
}

export interface Profile extends SessionUser {
  /** Celular (WhatsApp), só dígitos; null em contas antigas ou por convite. */
  phone: string | null;
  /** Tem acesso ao portal do representante (`/representante`). */
  isRepresentative: boolean;
  createdAt: string;
}

/** O BFF devolve só o usuário: os tokens ficam em cookies httpOnly. */
export interface AuthResponse {
  user: SessionUser;
}

export interface LoginBody {
  email: string;
  password: string;
}

export interface SignupBody {
  name: string;
  email: string;
  password: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string;
  storeName: string;
  planId?: string;
  /** Aceite dos termos de uso e da política de privacidade (obrigatório). */
  acceptTerms: boolean;
  /** Celular (WhatsApp) do dono, obrigatório; só dígitos com DDD. */
  phone: string;
  /** Como conheceu o sistema (obrigatório); `discoveryDetail` só em "OTHER". */
  discoverySource: DiscoverySource;
  discoveryDetail?: string;
  /** Código de indicação de um cliente ou representante (opcional; desconhecido → 400). */
  referralCode?: string;
  /** Endereço e telefone da primeira loja: o que a consulta pública do CNPJ trouxe (opcional). */
  storeAddress?: {
    phone?: string;
    zipCode?: string;
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
  };
}

export interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}

export interface ResetPasswordBody {
  token: string;
  newPassword: string;
}

export interface SubscriptionAccess {
  status: SubscriptionStatus;
  accessMode: AccessMode;
  reason: ReadOnlyReason | null;
  trialEndsAt: string | null;
  pastDueSince: string | null;
  graceEndsAt: string | null;
  /** Conta isenta: até quando (null = vitalícia, ou não é isenta). */
  exemptUntil: string | null;
}

export interface MembershipStoreView {
  storeId: string;
  storeName: string;
  role: Role;
}

export interface Membership {
  companyId: string;
  companyName: string;
  organizationId: string;
  isCompanyOwner: boolean;
  /** Gerente geral: gerente em todas as lojas, com o painel da empresa, a equipe e as lojas. */
  isGeneralManager: boolean;
  isBillingOwner: boolean;
  subscription: SubscriptionAccess;
  stores: MembershipStoreView[];
}

export interface Plan {
  id: string;
  name: string;
  priceInCents: number;
  /** Lojas da assinatura (uma só empresa). null = ilimitado. */
  maxStores: number | null;
  /** Funcionários, sem contar o responsável pela assinatura. null = ilimitado. */
  maxEmployees: number | null;
  /** Preço para comprar de uma vez, para sempre, sem mensalidade. null = não é vendido assim. */
  purchasePriceInCents: number | null;
}

// ---- Compra do plano (pagamento único) -------------------------------------------------------

export type PlanPurchaseStatus = "PENDING" | "PAID" | "CANCELED";

export interface PlanPurchase {
  id: string;
  organizationId: string;
  plan: { id: string; name: string };
  /** Plano que já tinha sido comprado (subir de plano pagando a diferença); null = 1ª compra. */
  fromPlan: { id: string; name: string } | null;
  amountInCents: number;
  status: PlanPurchaseStatus;
  requestedBy: { id: string; name: string; email: string };
  paidAt: string | null;
  canceledAt: string | null;
  /** "Li e aceito" os termos ao pedir: quando e qual versão. Null nos pedidos de antes da regra. */
  termsAcceptedAt: string | null;
  termsVersion: string | null;
  createdAt: string;
}

/** `POST /organizations/:id/purchase`: sem `acceptTerms: true` a API recusa (400). */
export interface RequestPurchaseBody {
  planId: string;
  acceptTerms: boolean;
}

/** `GET /organizations/:id/purchase` (só o responsável pela assinatura). */
export interface OrganizationPurchase {
  /** null = não comprou. */
  purchasedPlan: Pick<Plan, "id" | "name" | "purchasePriceInCents"> | null;
  /** Isenta sem compra (parceira): só o suporte muda o plano. */
  exemptWithoutPurchase: boolean;
  pending: PlanPurchase | null;
  paid: PlanPurchase[];
}

/** `GET /platform/purchases`. */
export interface PlatformPurchase extends PlanPurchase {
  organization: { id: string; name: string };
}

export interface PlatformPurchasesQuery extends PageQuery {
  status?: PlanPurchaseStatus;
}

// ---- Empresa, lojas e equipe -----------------------------------------------------------------

export interface Company {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  organizationId: string;
  createdAt?: string;
}

export interface UpdateCompanyBody {
  razaoSocial?: string;
  nomeFantasia?: string;
}

export interface Store {
  id: string;
  companyId: string;
  name: string;
  cnpj: string | null;
  phone: string | null;
  zipCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  /** Horário (HH:mm) em que o caixa esquecido aberto fecha sozinho; padrão "00:00". */
  cashAutoCloseTime: string;
  createdAt: string;
}

/** Loja excluída (`GET /stores/deleted`, só o dono). */
export interface DeletedStore extends Store {
  deletedAt: string;
}

export interface StoreBody {
  name: string;
  cnpj?: string;
  phone?: string;
  zipCode?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  cashAutoCloseTime?: string;
}

/** Cadastro de funcionário ligado a quem tem acesso (o salário só vem em `EmployeeCostsView`). */
export interface MemberEmployee {
  id: string;
  jobTitle: string | null;
  payType: EmployeePayType;
}

export interface Member {
  membershipId: string;
  isGeneralManager: boolean;
  /**
   * Responsável pela assinatura (quem criou a conta): só ele mesmo altera os próprios acessos,
   * nem outro dono pode (a API responde 403). Não vem na lista de removidos.
   */
  isBillingOwner?: boolean;
  user: { id: string; name: string; email: string; isActive: boolean };
  /** null = nada anotado ainda. Não vem na lista de removidos. */
  employee?: MemberEmployee | null;
  stores: MembershipStoreView[];
}

/** Pessoa removida da empresa, com as lojas e os papéis que tinha ao sair (os que voltam). */
export interface RemovedMember extends Member {
  removedAt: string;
}

export interface InviteMemberBody {
  email: string;
  name: string;
  stores: { storeId: string; role: Role }[];
  /** Dá o acesso a um funcionário que já está na equipe sem acesso. */
  employeeId?: string;
}

export interface InviteMemberResponse {
  membershipId: string;
  userId: string;
  invitedNewUser: boolean;
  /** true = o e-mail levou o link para criar a senha (conta nova ou que nunca entrou). */
  passwordSetupSent: boolean;
}

export interface PlanUsage {
  stores: number;
  employees: number;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  pastDueSince: string | null;
  /** Conta isenta: até quando (null = vitalícia). */
  exemptUntil: string | null;
  plan: Pick<Plan, "id" | "name" | "maxStores" | "maxEmployees">;
  /** `storeCount` = lojas ativas da empresa. */
  companies: {
    id: string;
    razaoSocial: string;
    nomeFantasia: string | null;
    storeCount: number;
  }[];
  /** O que a organização usa do plano (funcionários sem o responsável pela assinatura). */
  usage: PlanUsage;
  isBillingOwner: boolean;
}

/** `PATCH /organizations/:id/plan` (só o responsável pela assinatura). */
export interface ChangePlanResponse {
  message: string;
  plan: Plan;
}

// ---- Catálogo --------------------------------------------------------------------------------

export interface BottleType {
  id: string;
  companyId: string;
  name: string;
  /** Preço do casco quando o cliente compra (vale para a empresa toda). null = não é vendido. */
  price: number | null;
  createdAt: string;
}

/** Ausente não mexe; `price: null` tira o preço do casco. */
export interface BottleTypeBody {
  name?: string;
  price?: number | null;
}

export interface BottleTypeRef {
  id: string;
  name: string;
}

export interface ProductCategoryRef {
  id: string;
  name: string;
}

export interface ProductCategory extends ProductCategoryRef {
  companyId: string;
  createdAt: string;
  deletedAt: string | null;
}

export interface Product {
  id: string;
  companyId: string;
  code: string;
  name: string;
  packQuantity: number;
  /** Nome da embalagem (caixa, pacote...). null = "fardo". */
  packName: string | null;
  bottleTypeId: string | null;
  bottleType: BottleTypeRef | null;
  categoryId: string | null;
  category: ProductCategoryRef | null;
  createdAt: string;
  /** Só vem na listagem (`GET /products`); preenchido nos excluídos (`deleted=true`). */
  deletedAt?: string | null;
}

export interface ProductOfferSummary {
  id: string;
  storeId: string;
  price: number;
  packPrice: number | null;
  /** Não vem para o atendente (o backend tira custo e lucro das respostas). */
  costPrice?: number;
  stock: number;
  isActive: boolean;
}

export interface ProductDetail extends Product {
  storeProducts: ProductOfferSummary[];
}

export interface CreateProductBody {
  name: string;
  code?: string;
  packQuantity?: number;
  packName?: string;
  bottleTypeId?: string;
  categoryId?: string;
  costPrice?: number;
  stores?: { storeId: string; price: number; packPrice?: number; costPrice?: number }[];
}

export interface UpdateProductBody {
  name?: string;
  packQuantity?: number;
  /** Vazio ou null volta ao padrão ("fardo"). */
  packName?: string | null;
  bottleTypeId?: string | null;
  categoryId?: string | null;
}

/** Oferta de um produto numa loja (o que o PDV e o estoque listam). */
export interface StoreProduct {
  id: string;
  storeId: string;
  productId: string;
  /** Preço da unidade. */
  price: number;
  /** Preço próprio da embalagem. null = preço da unidade × unidades da embalagem. */
  packPrice: number | null;
  /** Custo da unidade, com até 4 casas. Não vem para o atendente. */
  costPrice?: number;
  stock: number;
  isActive: boolean;
  /** Estoque mínimo próprio nesta loja. null = vale o mínimo da loja. */
  minStock: number | null;
  product: {
    code: string;
    name: string;
    packQuantity: number;
    packName: string | null;
    bottleTypeId: string | null;
    bottleType: BottleTypeRef | null;
    categoryId: string | null;
    category: ProductCategoryRef | null;
  };
}

export interface AddStoreProductBody {
  productId: string;
  price: number;
  packPrice?: number;
  costPrice?: number;
  stock?: number;
}

export interface UpdateStoreProductBody {
  price?: number;
  /** null tira o preço próprio da embalagem. */
  packPrice?: number | null;
  costPrice?: number;
  isActive?: boolean;
  /** Estoque mínimo próprio; null volta a valer o mínimo da loja. */
  minStock?: number | null;
}

/** Item de `GET /store-products/low-stock`: o produto com o mínimo que vale para ele. */
export interface LowStockProduct extends StoreProduct {
  effectiveMinStock: number;
}

/** Configurações › Estoque baixo. */
export interface LowStockSettings {
  /** Estoque mínimo padrão da loja (produto com estoque igual ou menor está baixo). */
  threshold: number;
  /** Só o dono e o gerente geral mudam o mínimo da loja. */
  canEditThreshold: boolean;
  /** Se quem está logado recebe o e-mail de estoque baixo desta loja. */
  receiveEmail: boolean;
}

// ---- Vasilhames ------------------------------------------------------------------------------

export interface BottleStockLine {
  bottleTypeId: string;
  bottleTypeName: string;
  /** Preço do casco que vale nesta loja: o da loja ou, sem ele, o da empresa (null = não é vendido). */
  price: number | null;
  /** Preço da empresa (Vasilhames › Tipos). */
  companyPrice: number | null;
  /** Preço próprio desta loja (null = vale o da empresa). */
  storePrice: number | null;
  stock: number;
}

/** `PUT /stores/:storeId/bottle-types/:id/price`: `null` volta ao preço da empresa. */
export interface StoreBottlePriceBody {
  price: number | null;
}

export interface BottleMovement {
  id: string;
  storeId: string;
  bottleTypeId: string;
  bottleType: BottleTypeRef;
  quantity: number;
  type: BottleMovementType;
  /** Compra do casco: preço de cada um. null nos outros tipos. */
  unitPrice: number | null;
  description: string | null;
  customerId: string | null;
  customer: { id: string; name: string } | null;
  /** Envio ou recebimento: o fornecedor (null = não informado). */
  supplierId: string | null;
  supplier: { id: string; name: string } | null;
  saleId: string | null;
  createdAt: string;
}

export interface ManualBottleMovementBody {
  bottleTypeId: string;
  type: ManualBottleMovementType;
  quantity: number;
  description?: string;
  /** Só no envio e no recebimento (opcional). */
  supplierId?: string;
}

/** Fornecedor da empresa (não tem acesso ao sistema). Cadastro completo: tudo opcional, menos o nome. */
export interface Supplier {
  id: string;
  companyId: string;
  name: string;
  /** CNPJ sem máscara, em maiúsculas. */
  cnpj: string | null;
  /** Telefone ou WhatsApp, só dígitos. */
  phone: string | null;
  contactName: string | null;
  notes: string | null;
  createdAt: string;
  deletedAt: string | null;
}

/** Criar ou editar fornecedor. Na edição, texto vazio apaga o campo. */
export interface SupplierBody {
  name: string;
  cnpj?: string;
  phone?: string;
  contactName?: string;
  notes?: string;
}

// ---- Transferência entre lojas e movimentações de estoque ------------------------------------

export type StockMovementType = "ENTRY" | "ADJUSTMENT" | "TRANSFER_OUT" | "TRANSFER_IN";

export interface StoreRef {
  id: string;
  name: string;
}

/** `GET /stores/:storeId/stock-transfers`: enviada ou recebida pela loja. */
export interface StockTransfer {
  id: string;
  fromStore: StoreRef;
  toStore: StoreRef;
  note: string | null;
  createdAt: string;
  /** Nome de quem fez. */
  author: string | null;
  items: {
    storeProductId: string;
    code: string;
    name: string;
    packQuantity: number;
    /** Unidades transferidas. */
    quantity: number;
    /** Custo da unidade na origem. */
    costPrice?: number;
  }[];
  /** Cascos: dentro dos produtos cheios (`empty: false`) ou mandados vazios. */
  bottles: { bottleType: StoreRef; quantity: number; empty: boolean }[];
}

export interface StockTransferBody {
  toStoreId: string;
  /** Unidades avulsas e embalagens (fardos), como na venda. */
  items?: { storeProductId: string; quantity: number; packs?: number }[];
  /** Cascos vazios mandados sozinhos. */
  bottles?: { bottleTypeId: string; quantity: number }[];
  note?: string;
}

/** `GET /stores/:storeId/stock-movements`: entradas, ajustes (com motivo) e transferências. */
export interface StockMovement {
  id: string;
  type: StockMovementType;
  /** Positivo entra na loja, negativo sai. */
  quantity: number;
  stockAfter: number;
  costPrice?: number;
  reason: string | null;
  createdAt: string;
  storeProductId: string;
  product: { code: string; name: string };
  /** A outra loja da transferência (para onde foi ou de onde veio). */
  otherStore: StoreRef | null;
  transferId: string | null;
  author: string | null;
}

/** `GET /stores/:storeId/supplier-bottle-balances`: cascos com cada fornecedor nesta loja. */
export interface SupplierBottleBalance {
  supplierId: string;
  supplierName: string;
  /** Fornecedor excluído que ainda tem saldo. */
  deleted: boolean;
  bottleTypes: {
    bottleTypeId: string;
    bottleTypeName: string;
    sent: number;
    received: number;
    /** recebidos − enviados: positivo = a loja deve ao fornecedor; negativo = ele deve à loja. */
    balance: number;
  }[];
}

export interface CustomerBottleBody {
  bottleTypeId: string;
  quantity: number;
  description?: string;
}

export interface BottleMovementsQuery extends PageQuery {
  type?: BottleMovementType;
  customerId?: string;
  bottleTypeId?: string;
  supplierId?: string;
  from?: string;
  to?: string;
}

// ---- Caixa -----------------------------------------------------------------------------------

export interface CashMovement {
  id: string;
  type: CashMovementType;
  amount: number;
  description: string | null;
  createdAt: string;
}

export interface CashRegister {
  id: string;
  storeId: string;
  openedAt: string;
  closedAt: string | null;
  initialBalance: number;
  finalBalance: number | null;
  status: CashStatus;
  /** Fechado sozinho no horário da loja (tinha ficado aberto), e não por uma pessoa. */
  autoClosed: boolean;
}

export interface CurrentCashRegister extends CashRegister {
  movements: CashMovement[];
  currentBalance: number;
}

export interface PaymentSummaryLine {
  paymentMethod: PaymentMethod;
  count: number;
  total: number;
}

export interface CashRegisterDetail extends CurrentCashRegister {
  summary: PaymentSummaryLine[];
}

export interface CloseCashResponse {
  register: CashRegister;
  summary: PaymentSummaryLine[];
}

export interface CashMovementBody {
  type: "IN" | "OUT";
  amount: number;
  description?: string;
}

// ---- Vendas e comandas -----------------------------------------------------------------------

export interface SaleItem {
  id: string;
  storeProductId: string;
  /** Total em unidades (já com os fardos). */
  quantity: number;
  /** Venda em lote: quantos fardos estão em `quantity`. */
  packs: number;
  /** Unidades por fardo na hora da venda (null = vendido só por unidade). */
  packSize: number | null;
  /** Preço próprio da embalagem na hora da venda. null = preço da unidade × unidades dela. */
  packPrice: number | null;
  price: number;
  costPrice?: number; // não vem para o atendente
  storeProduct: { product: { code: string; name: string; packName: string | null } };
}

export interface SaleBottleMovement {
  id: string;
  type: BottleMovementType;
  quantity: number;
  /** Compra do casco: preço de cada um. */
  unitPrice: number | null;
  bottleTypeId: string;
  bottleType: { name: string };
  description: string | null;
}

export interface Sale {
  id: string;
  storeId: string;
  /** O que o cliente pagou: produtos − desconto + cascos comprados. */
  total: number;
  totalCost?: number; // não vem para o atendente
  discount: number;
  /** Cascos de vasilhame comprados (já dentro de `total`). */
  bottlesTotal: number;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  /** Quando a venda aconteceu. */
  createdAt: string;
  /** Venda antiga lançada depois: quando foi lançada. null = lançada na hora. */
  registeredAt: string | null;
  userId: string;
  user: { id: string; name: string };
  /** Venda fiada acima do limite de crédito: gerente ou dono que autorizou. null = não passou. */
  creditApprovedBy: { id: string; name: string } | null;
  customerId: string | null;
  customer: { id: string; name: string; phone: string | null } | null;
  commandTabId: string | null;
  /** Orçamento que virou esta venda. */
  quoteId: string | null;
  quote: { id: string; number: number } | null;
  /** De onde veio a venda. null = venda de antes de existir a origem. */
  channel: SaleChannelRef | null;
  items: SaleItem[];
  bottleMovements: SaleBottleMovement[];
}

/** Origem da venda (balcão, iFood...), editável por empresa. */
export interface SaleChannelRef {
  id: string;
  name: string;
}

export interface SaleChannel extends SaleChannelRef {
  companyId: string;
  /** A que já vem marcada no PDV (uma por empresa). */
  isDefault: boolean;
  createdAt: string;
  deletedAt: string | null;
}

export interface SalesPage extends Paginated<Sale> {
  /**
   * `totalRevenue` é só dos produtos; os cascos comprados vêm em `totalBottles`. `totalProfit`
   * não vem para o atendente.
   */
  meta: PageMeta & { totalRevenue: number; totalProfit?: number; totalBottles: number };
}

export interface BottleReturnLine {
  bottleTypeId: string;
  quantity: number;
}

/** Preço e custo NUNCA vão na venda: o backend lê do banco. */
export interface CreateSaleBody {
  paymentMethod: PaymentMethod;
  /** Origem da venda; sem ela, o backend usa a padrão da empresa. */
  channelId?: string;
  customerId?: string;
  discount?: number;
  /** `quantity` = unidades avulsas; `packs` = fardos (o backend converte em unidades). */
  items: { storeProductId: string; quantity: number; packs?: number }[];
  bottleReturns?: BottleReturnLine[];
  /** Cascos que o cliente compra (o preço vem do tipo de vasilhame, nunca da tela). */
  bottlePurchases?: BottleReturnLine[];
  /** Gerente ou dono confirmou a venda fiada acima do limite de crédito. */
  allowOverCreditLimit?: boolean;
  /** Atendente: e-mail e senha do gerente/dono que autorizou passar do limite (nunca guardados). */
  managerApproval?: ManagerApproval;
  /** Orçamento que vira esta venda (dentro da validade, os produtos dele saem com o preço dele). */
  quoteId?: string;
}

export interface ManagerApproval {
  email: string;
  password: string;
}

/** Venda antiga lançada depois (só gerente e dono): o mesmo corpo, mais quando ela aconteceu. */
export interface CreateLateSaleBody extends CreateSaleBody {
  /** Data e hora da venda (ISO). Não pode ser no futuro. */
  soldAt: string;
}

// ---- Orçamentos ------------------------------------------------------------------------------

/** Gravada no banco. "Vencido" não é gravado: é o aberto fora da validade. */
export type QuoteStatus = "OPEN" | "REJECTED" | "CONVERTED";
/** Situação mostrada na tela. */
export type QuoteDisplayStatus = QuoteStatus | "EXPIRED";

export interface QuoteItem {
  id: string;
  storeProductId: string;
  /** Total em unidades (já com as embalagens). */
  quantity: number;
  packs: number;
  packSize: number | null;
  /** Preço prometido da unidade e da embalagem. */
  price: number;
  packPrice: number | null;
  total: number;
  /** O produto como está hoje na loja (preço atual, estoque). Nunca traz o custo. */
  storeProduct: StoreProduct & {
    deletedAt: string | null;
    product: StoreProduct["product"] & { deletedAt: string | null };
  };
}

export interface Quote {
  id: string;
  storeId: string;
  /** Número sequencial na loja. */
  number: number;
  customerId: string | null;
  customer: { id: string; name: string; phone: string | null } | null;
  /** Sem cliente cadastrado: nome e telefone (só dígitos) de quem pediu. */
  contactName: string | null;
  contactPhone: string | null;
  user: { id: string; name: string } | null;
  /** Fim do último dia da validade. */
  validUntil: string;
  subtotal: number;
  discount: number;
  total: number;
  note: string | null;
  status: QuoteStatus;
  displayStatus: QuoteDisplayStatus;
  expired: boolean;
  rejectedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuoteItem[];
  /** Vendas que saíram dele (a cancelada devolve o orçamento a Aberto). */
  sales: { id: string; status: SaleStatus; total: number; createdAt: string }[];
}

export interface SaveQuoteBody {
  items: { storeProductId: string; quantity: number; packs?: number }[];
  customerId?: string;
  contactName?: string;
  contactPhone?: string;
  /** Último dia (AAAA-MM-DD). Sem ele, hoje + 7 dias. */
  validUntil?: string;
  discount?: number;
  note?: string;
}

export interface QuotesQuery extends PageQuery {
  status?: QuoteDisplayStatus;
  customerId?: string;
  number?: number;
  startDate?: string;
  endDate?: string;
}

export interface SalesQuery extends PageQuery {
  search?: string;
  paymentMethod?: PaymentMethod;
  status?: SaleStatus;
  customerId?: string;
  userId?: string;
  /** Id da origem, ou `none` para as vendas sem origem. */
  channelId?: string;
  startDate?: string;
  endDate?: string;
}

export interface CommandItem {
  id: string;
  storeProductId: string;
  /** Total em unidades (já com os fardos). */
  quantity: number;
  packs: number;
  packSize: number | null;
  /** Preço próprio da embalagem na hora da venda. null = preço da unidade × unidades dela. */
  packPrice: number | null;
  price: number;
  costPrice?: number; // não vem para o atendente
  addedAt: string;
  storeProduct: { product: { code: string; name: string; packName: string | null } };
}

export interface CommandTab {
  id: string;
  storeId: string;
  name: string;
  status: TabStatus;
  createdAt: string;
  customerId: string | null;
  customer: { id: string; name: string } | null;
  items: CommandItem[];
  total: number;
}

export interface CloseCommandTabBody {
  paymentMethod: PaymentMethod;
  channelId?: string;
  discount?: number;
  customerId?: string;
  bottleReturns?: BottleReturnLine[];
  bottlePurchases?: BottleReturnLine[];
  allowOverCreditLimit?: boolean;
  managerApproval?: ManagerApproval;
}

// ---- Clientes e fiado ------------------------------------------------------------------------

export interface Customer {
  id: string;
  companyId: string;
  name: string;
  phone: string | null;
  /** Limite de crédito do fiado (soma de todas as lojas); null = sem limite. */
  creditLimit: number | null;
  /** Endereço (opcional), no mesmo formato do endereço da loja. */
  zipCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  createdAt: string;
}

/** Item da lista de clientes: já vem com a dívida de fiado por loja (só lojas que a pessoa vê). */
export interface CustomerListItem extends Customer {
  debts: { storeId: string; balance: number }[];
  /** Preenchido só na lista de excluídos (`deleted=true`, gerente ou dono). */
  deletedAt: string | null;
}

export interface CustomerBody {
  name: string;
  phone?: string;
  /** Só gerente e dono podem enviar. null tira o limite. */
  creditLimit?: number | null;
  /** Endereço opcional; texto vazio apaga o campo, ausente não mexe. */
  zipCode?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

export interface CustomerBalances {
  /** Só gerente e dono recebem o total; funcionário recebe null. */
  total: number | null;
  /** Limite de crédito do fiado; null = sem limite. */
  creditLimit: number | null;
  perStore: {
    storeId: string;
    storeName: string;
    balance: number;
    /** Vendas fiadas em aberto (o pagamento quita primeiro as mais antigas). */
    openCreditSales: number;
    /** Data da venda fiada em aberto mais antiga. */
    oldestOpenCreditSaleAt: string | null;
  }[];
  bottles: {
    storeId: string;
    storeName: string;
    bottleTypeId: string;
    bottleTypeName: string;
    balance: number;
  }[];
}

export interface CustomerPayment {
  id: string;
  customerId: string;
  storeId: string;
  store: { name: string };
  amount: number;
  paymentMethod: PaymentMethod;
  createdAt: string;
  allocations: { storeId: string; amount: number; store: { name: string } }[];
}

export interface CreatePaymentBody {
  amount: number;
  paymentMethod: Exclude<PaymentMethod, "CREDIT_STORE">;
  allocations?: { storeId: string; amount: number }[];
}

// ---- Painéis ---------------------------------------------------------------------------------

export interface PeriodStats {
  /** Tudo o que foi vendido em produtos (inclusive no fiado), sem os cascos comprados. */
  revenue: number;
  /**
   * Lucro recebido: o das vendas à vista do período mais o do fiado pago no período (de vendas de
   * qualquer data, proporcional ao pagamento). Fiado não pago não entra.
   */
  profit: number;
  count: number;
  /** Vendido no fiado no período: parte do faturamento e o lucro dessas vendas (fora de `profit`). */
  fiado: { revenue: number; profit: number };
  /** Parte de `profit` que veio de pagamentos de fiado no período. Não vem para o atendente. */
  fiadoProfitReceived?: number;
  /** Pagamentos de fiado recebidos na loja no período (de vendas de qualquer data). */
  fiadoReceived: number;
  /** Cascos de vasilhame vendidos no período (fora do faturamento e do lucro). */
  bottles: number;
}

/** "Primeiros passos" do Início (só o dono): true = já feito. */
export interface Onboarding {
  address: boolean;
  products: boolean;
  cashOpened: boolean;
  team: boolean;
}

export interface Dashboard {
  today: PeriodStats;
  week: PeriodStats;
  month: PeriodStats;
  topProducts: { productId: string; code: string; name: string; quantity: number }[];
  /**
   * Faturamento e lucro do mês por categoria. Aqui o lucro é o do que foi vendido (inclui o fiado
   * não pago). `profit` não vem para o atendente.
   */
  byCategory: { categoryId: string | null; name: string; revenue: number; profit?: number }[];
  /**
   * Vendas do mês por origem (`channelId` null = "Sem origem", vendas de antes). Faturamento sem os
   * cascos; `profit` é o lucro vendido.
   */
  byChannel: {
    channelId: string | null;
    name: string;
    count: number;
    revenue: number;
    profit?: number;
  }[];
  /** Por dia (`date` "AAAA-MM-DD") ou, no período longo da empresa, por mês ("AAAA-MM"). */
  chart: { date: string; revenue: number; profit: number; count: number }[];
  /**
   * Só no painel da empresa: o período escolhido (padrão: do dia 1º do mês até hoje). Nele valem
   * `period`, o gráfico, os mais vendidos, as categorias, as origens e `byStore[].period`.
   */
  range?: { from: string; to: string; granularity: "DAY" | "MONTH" };
  period?: PeriodStats;
  lowStock: {
    storeProductId: string;
    storeId: string;
    storeName: string;
    code: string;
    name: string;
    stock: number;
    /** O mínimo que vale para o produto (o próprio ou o da loja). */
    minStock: number;
  }[];
  debt: number;
  /** Lucro das vendas fiadas ainda não pago. Não vem para o atendente. */
  pendingFiadoProfit?: number;
  byStore?: {
    storeId: string;
    storeName: string;
    today: PeriodStats;
    week: PeriodStats;
    month: PeriodStats;
    period?: PeriodStats;
    debt: number;
    pendingFiadoProfit?: number;
  }[];
}

/** Filtro do painel da empresa: dias (inclusive) e lojas (sem lojas = todas). */
export interface CompanyDashboardQuery {
  from: string;
  to: string;
  storeIds?: string[];
}

// ---- Funcionários, despesas e resultado do mês -----------------------------------------------
// Meses são "AAAA-MM" e dias, "AAAA-MM-DD".

export type EmployeePayType = "MONTHLY" | "DAILY";
export type ExpenseKind = "BILL" | "SALARY" | "EMPLOYEE_COST";

/** Funcionário: sem acesso ao sistema (`membershipId` null) ou o cadastro de quem tem acesso. */
export interface Employee {
  id: string;
  name: string;
  jobTitle: string | null;
  payType: EmployeePayType;
  /** Valor combinado da diária. */
  dailyRate: number | null;
  membershipId: string | null;
  /** Loja de quem não tem acesso; null = mais de uma (o custo mensal é da empresa). */
  storeId: string | null;
  storeName: string | null;
  deletedAt: string | null;
}

export interface EmployeeBody {
  name: string;
  jobTitle?: string | null;
  payType: EmployeePayType;
  dailyRate?: number | null;
  storeId: string | null;
}

/** Função e forma de pagamento de quem tem acesso (só o dono). */
export interface MemberEmployeeBody {
  jobTitle?: string | null;
  payType?: EmployeePayType;
  dailyRate?: number | null;
}

/** Diarista da loja. `canEdit` false = tem acesso ao sistema ou trabalha em mais de uma loja. */
export interface DailyWorker extends Employee {
  canEdit: boolean;
}

export interface DailyWorkerBody {
  name: string;
  jobTitle?: string | null;
  dailyRate?: number | null;
}

/** Uma despesa como aparece num mês. */
export interface ExpenseLine {
  id: string;
  kind: ExpenseKind;
  name: string;
  /** Registro do valor que vale no mês (histórico de alterações). */
  valueId: string;
  /** Mês em que esse valor foi informado: menor que o mês visto = repetido. */
  since: string;
  amount: number;
  /** % do salário, quando o custo é informado assim. */
  percent: number | null;
  /** Próximo mês com outro valor já informado. */
  nextChange: string | null;
  ended: boolean;
  /** Pagamento só deste mês (13º pago, bônus); os outros são custos fixos. */
  oneOff: boolean;
}

/** Despesa excluída, para reativar. */
export interface DeletedExpense {
  id: string;
  kind: ExpenseKind;
  name: string;
  deletedAt: string;
  amount: number;
  percent: number | null;
}

/** Valor a partir do mês: `amount` (R$) ou `percent` (% do salário, só custo de funcionário). */
export interface ExpenseValueBody {
  month: string;
  amount?: number;
  percent?: number;
  onlyThisMonth?: boolean;
}

export interface CreateBillBody extends ExpenseValueBody {
  name: string;
}

export interface CreateEmployeeCostBody extends ExpenseValueBody {
  kind: "SALARY" | "EMPLOYEE_COST";
  name?: string;
}

/** Um custo fixo da tela única: com `id`, muda o valor; sem, cria pelo nome. */
export interface FixedCostItem {
  id?: string;
  name?: string;
  amount?: number;
  percent?: number;
}

/** `PUT /employees/:id/costs`: salário e custos fixos de uma vez, do mês em diante. Só o que mudou. */
export interface SaveFixedCostsBody {
  month: string;
  /** Ausente = não mexe; null = o salário acaba neste mês. */
  salary?: number | null;
  costs: FixedCostItem[];
  /** Ids dos custos que deixam de contar do mês em diante. */
  ended: string[];
}

export interface MonthSummary {
  sales: { revenue: number; profit: number; count: number; fiadoRevenue: number };
  expenses: { bills: number; employees: number; daily: number; total: number };
  /** Lucro depois das despesas do mês inteiro. */
  netProfit: number;
}

/** Custos mensais de um funcionário no mês. */
export interface EmployeeCosts {
  employeeId: string;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  payType: EmployeePayType;
  /** Já saiu da equipe (conta até o mês da saída). */
  removed: boolean;
  storeId: string | null;
  lines: ExpenseLine[];
  total: number;
}

export interface DailyTotal {
  employeeId: string;
  name: string;
  jobTitle: string | null;
  payType: EmployeePayType;
  days: number;
  total: number;
}

/** Resultado do mês de uma loja (só o dono). */
export interface StoreResult extends MonthSummary {
  month: string;
  currentMonth: string;
  storeId: string;
  storeName: string;
  billLines: ExpenseLine[];
  employeeCosts: EmployeeCosts[];
  dailyTotals: DailyTotal[];
}

/** Custo mensal de quem trabalha em mais de uma loja, somado nos meses do resultado. */
export interface CompanyEmployeeCost {
  employeeId: string;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  removed: boolean;
  total: number;
}

/** Lucro bruto e líquido da empresa num mês ou intervalo de meses (só o dono). */
export interface CompanyResult extends MonthSummary {
  /** Primeiro e último mês somados (iguais quando é um mês só). */
  from: string;
  to: string;
  currentMonth: string;
  /** Só algumas lojas: os custos da empresa ficam de fora. */
  storesFiltered: boolean;
  /** Funcionários de mais de uma loja: não pesam em nenhuma loja. */
  companyCosts: { total: number; employeeCosts: CompanyEmployeeCost[] };
  byStore: (MonthSummary & { storeId: string; storeName: string })[];
}

/** Filtro do lucro bruto e líquido da empresa: meses (inclusive) e lojas (sem lojas = todas). */
export interface CompanyResultQuery {
  from: string;
  to: string;
  storeIds?: string[];
}

/** Salário e custos de um funcionário num mês (só o dono). */
export interface EmployeeCostsView {
  month: string;
  currentMonth: string;
  employee: {
    id: string;
    membershipId: string | null;
    name: string;
    jobTitle: string | null;
    payType: EmployeePayType;
    dailyRate: number | null;
    /** Mês em que saiu da equipe; null = faz parte dela. */
    endMonth: string | null;
  };
  /** Loja em que os custos pesam; null = empresa. */
  store: { id: string; name: string } | null;
  lines: ExpenseLine[];
  total: number;
}

export interface DailyPayment {
  id: string;
  employeeId: string;
  employeeName: string;
  jobTitle: string | null;
  day: string;
  amount: number;
  note: string | null;
  /** Pago com o dinheiro da gaveta (a sangria foi lançada junto). */
  paidFromCash: boolean;
  createdAt: string;
  deletedAt: string | null;
}

export interface DailyPaymentBody {
  employeeId: string;
  day: string;
  amount: number;
  note?: string | null;
  paidFromCash?: boolean;
}

// ---- Vales e empréstimos (pedido do usuário, 2026-12-09) -------------------------------------

/** Vale e empréstimo: a pessoa passa a dever. Desconto no salário e devolução: a dívida baixa. */
export type EmployeeAdvanceKind = "ADVANCE" | "LOAN" | "SALARY_DEDUCTION" | "CASH_RETURN";

export interface EmployeeAdvance {
  id: string;
  employeeId: string;
  employeeName: string;
  jobTitle: string | null;
  storeId: string;
  storeName: string;
  kind: EmployeeAdvanceKind;
  day: string;
  amount: number;
  note: string | null;
  /** O dinheiro passou pela gaveta (sangria no vale, entrada na devolução). */
  cash: boolean;
  createdAt: string;
  deletedAt: string | null;
}

/** Quem trabalha na loja, com quanto deve (somado em todas as lojas). */
export interface AdvancePerson {
  /** null = tem acesso e nada anotado ainda (o 1º vale cria o cadastro). */
  employeeId: string | null;
  membershipId: string | null;
  name: string;
  jobTitle: string | null;
  balance: number;
}

/** `GET /companies/:id/employees/:id/advances` (só o dono). */
export interface EmployeeAdvancesView {
  balance: number;
  entries: EmployeeAdvance[];
}

export interface EmployeeAdvanceBody {
  employeeId?: string;
  membershipId?: string;
  kind: EmployeeAdvanceKind;
  day: string;
  amount: number;
  note?: string | null;
  cash?: boolean;
}

// ---- Histórico de alterações -----------------------------------------------------------------

export type VersionAction = "CREATED" | "UPDATED" | "DELETED" | "RESTORED";

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface AuditVersion {
  version: number;
  historyStart: string;
  historyEnd: string | null;
  action: VersionAction;
  author: { id: string | null; name: string | null };
  endpoint: string | null;
  changes: FieldChange[] | null;
  snapshot: Record<string, unknown>;
}

export interface AuditHistory {
  entity: string;
  id: string;
  versions: AuditVersion[];
}

export type StoreAuditEntity =
  | "store-products"
  | "sales"
  | "quotes"
  | "command-tabs"
  | "cash-registers"
  | "bottle-movements"
  | "daily-payments"
  | "employee-advances";

export type CompanyAuditEntity =
  | "products"
  | "customers"
  | "bottle-types"
  | "product-categories"
  | "sale-channels"
  | "suppliers"
  | "employees"
  | "expenses"
  | "expense-values"
  | "stores"
  | "memberships"
  | "membership-stores";

// ---- Notificações ----------------------------------------------------------------------------

export interface Notification {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  publishedAt: string;
  expiresAt: string | null;
  createdAt: string;
  read: boolean;
  readAt: string | null;
  /** Só na enquete (type = POLL). */
  poll: Poll | null;
}

/**
 * Enquete (backend `buildPollView`). Quem não votou e a votação está aberta não vê os números
 * (`showResults` false, `votes` e `totalVoters` null). A plataforma vê sempre.
 */
export interface Poll {
  endsAt: string;
  multiple: boolean;
  closed: boolean;
  showResults: boolean;
  totalVoters: number | null;
  /** O que esta pessoa marcou (vazio = não votou; sempre vazio na plataforma). */
  myOptionIds: string[];
  options: { id: string; label: string; votes: number | null }[];
}

/** `PUT /me/notifications/:id/vote`: a escolha completa (substitui o voto anterior). */
export interface VoteBody {
  optionIds: string[];
}

export interface UnreadCount {
  count: number;
}

/** `POST /me/notifications/read-all`: quantas foram marcadas agora. */
export interface MarkAllReadResult {
  marked: number;
}

// ---- Plataforma (SUPERADMIN / SUPPORT) -------------------------------------------------------

export interface PlatformPlan extends Plan {
  /** Comissão fixa do representante quando o indicado assina este plano (0 = não paga). Só a plataforma vê. */
  subscriptionCommissionInCents: number;
  /** Comissão fixa do representante quando o indicado compra este plano (0 = não paga). */
  purchaseCommissionInCents: number;
  createdAt: string;
  organizations?: number;
  /** Só nos planos excluídos (`GET /platform/plans/deleted`). */
  deletedAt?: string;
}

export interface PlanBody {
  name: string;
  priceInCents: number;
  maxStores?: number | null;
  maxEmployees?: number | null;
  purchasePriceInCents?: number | null;
  subscriptionCommissionInCents?: number;
  purchaseCommissionInCents?: number;
}

/** Plataforma › Comissões: só os dois valores do plano (`PATCH /platform/plans/:id`). */
export type PlanCommissionBody = Pick<
  PlanBody,
  "subscriptionCommissionInCents" | "purchaseCommissionInCents"
>;

export interface PlatformOrganizationRow {
  id: string;
  name: string;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  pastDueSince: string | null;
  exemptUntil: string | null;
  createdAt: string;
  plan: { id: string; name: string };
  owner: { id: string; name: string; email: string };
  companies: number;
}

export interface PlatformOrganization {
  id: string;
  name: string;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  pastDueSince: string | null;
  /** Isenta: até quando (null = vitalícia) e por quê (só a plataforma vê). */
  exemptUntil: string | null;
  exemptReason: string | null;
  billingProvider: string | null;
  billingMethod: string | null;
  createdAt: string;
  plan: PlatformPlan;
  owner: { id: string; name: string; email: string };
  companies: {
    id: string;
    cnpj: string;
    razaoSocial: string;
    nomeFantasia: string | null;
    /** Inclui as lojas excluídas (`deletedAt` preenchido). */
    stores: { id: string; name: string; deletedAt: string | null }[];
  }[];
  userCount: number;
  /** Todos que já tiveram acesso, por empresa; `removedAt` preenchido = removido da empresa. */
  people: {
    user: { id: string; name: string; email: string; isActive: boolean };
    companyId: string;
    companyName: string;
    removedAt: string | null;
  }[];
  /** Como conheceu o sistema; null = conta de antes da pergunta. */
  discoverySource: string | null;
  discoveryDetail: string | null;
  /** Código de indicação da organização (null = o responsável ainda não abriu "Indique e ganhe"). */
  referralCode: string | null;
  /** Quem indicou esta organização (null = se cadastrou sem código). */
  referredBy: {
    id: string;
    code: string;
    status: ReferralStatus;
    createdAt: string;
    confirmedAt: string | null;
    referrerOrganization: { id: string; name: string } | null;
    representative: { id: string; name: string } | null;
  } | null;
  /** Quantas organizações ela indicou. */
  referralsMade: number;
  /** Meses de desconto ainda a usar. */
  discountRemainingMonths: number;
}

export interface UpdateOrganizationBody {
  subscriptionStatus?: SubscriptionStatus;
  planId?: string;
  trialEndsAt?: string | null;
  pastDueSince?: string | null;
  /** Só na situação Isenta: data limite (null = vitalícia) e motivo. */
  exemptUntil?: string | null;
  exemptReason?: string | null;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  platformRole: PlatformRole | null;
  /** A senha foi redefinida pela plataforma e a pessoa ainda não criou uma nova. */
  mustChangePassword: boolean;
  createdAt: string;
}

export interface PlatformNotification {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  publishedAt: string;
  expiresAt: string | null;
  createdAt: string;
  createdBy: { id: string; name: string };
  readCount: number;
  poll: Poll | null;
}

export interface NotificationBody {
  title: string;
  body: string;
  type?: NotificationType;
  publishedAt?: string;
  expiresAt?: string | null;
  /** Só na enquete: de 2 a 10 opções, prazo obrigatório e se aceita várias respostas. */
  pollOptions?: string[];
  pollEndsAt?: string;
  pollMultiple?: boolean;
}

// ---- Plataforma: administradores e painel ----------------------------------------------------

export interface PlatformAdmin {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  platformRole: PlatformRole;
  createdAt: string;
  /** Conta principal: o acesso dela é protegido. */
  isPrimary: boolean;
  /** Convidado que ainda não entrou. */
  invited: boolean;
}

export interface PlatformAdmins {
  /** false = falta PLATFORM_ADMIN_PIN no servidor: não dá para mudar nada. */
  pinConfigured: boolean;
  admins: PlatformAdmin[];
}

/** A mudança pedida (o PIN vai junto só no envio). */
export type AdminChange =
  | { action: "GRANT"; adminEmail: string; name: string; role: PlatformRole }
  | { action: "CHANGE_ROLE"; userId: string; role: PlatformRole }
  | { action: "REVOKE"; userId: string };

export interface AdminChangePending {
  id: string;
  expiresAt: string;
  /** Para onde o código foi ("ma***@gmail.com"). */
  sentTo: string;
  description: string;
}

/** Redefinir a senha de um usuário pela plataforma: o 1º passo manda o código (mesmo formato). */
export type PasswordResetPending = AdminChangePending;

export interface PasswordResetResult {
  message: string;
  email: string;
  /** A senha provisória, para passar à pessoa (ela cria uma nova ao entrar). */
  password: string;
}

export interface AdminChangeResult {
  message: string;
  passwordSetupSent: boolean;
}

export type AnalyticsStatus = SubscriptionStatus | "TRIAL_EXPIRED";
export type AnalyticsSource = "REPRESENTATIVE" | "CUSTOMER" | "DIRECT";
export type UsageBucket = "WEEK" | "MONTH" | "STOPPED" | "NEVER";

export interface ConversionStats {
  signups: number;
  converted: number;
  /** Ainda no teste (ou isentas sem compra). */
  undecided: number;
  /** % dos que já decidiram; null = ninguém ainda. */
  rate: number | null;
}

export interface PlaceRow {
  /** UF; null = sem endereço. */
  state: string | null;
  city?: string;
  organizations: number;
  paying: number;
  stores: number;
  share: number;
}

/** Painel da plataforma. Campos de dinheiro (`...InCents`, `money`) só vêm para o administrador. */
export interface PlatformAnalytics {
  period: { from: string | null; to: string | null; granularity: "DAY" | "MONTH" };
  totals: {
    /** Cadastradas no período. */
    organizations: number;
    /** De todas as datas. */
    allOrganizations: number;
    stores: number;
    paying: number;
    inTrial: number;
    /** Pagaram pela 1ª vez no período (cadastradas em qualquer data). */
    converted: number;
    canceled: number;
  };
  conversion: ConversionStats;
  money: { monthlyInCents: number; purchasesInCents: number; purchases: number } | null;
  series: {
    /** "AAAA-MM-DD" ou "AAAA-MM". */
    bucket: string;
    signups: number;
    converted: number;
    canceled: number;
    purchasesInCents?: number;
  }[];
  byStatus: { status: AnalyticsStatus; count: number; share: number }[];
  byState: PlaceRow[];
  byCity: PlaceRow[];
  byPlan: {
    planId: string;
    name: string;
    paying: number;
    purchased: number;
    share: number;
    monthlyInCents?: number;
  }[];
  /** Resposta do cadastro; null = conta de antes da pergunta. */
  byDiscovery: (ConversionStats & { source: string | null; share: number })[];
  discoveryOthers: { text: string; count: number }[];
  bySource: (ConversionStats & { source: AnalyticsSource; share: number })[];
  representatives: {
    id: string;
    name: string;
    code: string;
    removed: boolean;
    signups: number;
    rate: number | null;
    sales: number;
    bySubscription: number;
    byPurchase: number;
    monthlyInCents?: number;
    purchasesInCents?: number;
    commissionInCents?: number;
  }[];
  usage: {
    total: number;
    buckets: { bucket: UsageBucket; count: number; share: number }[];
    inactive: {
      organizationId: string;
      name: string;
      status: AnalyticsStatus;
      createdAt: string;
      lastSaleAt: string | null;
      sales30d: number;
      bucket: UsageBucket;
    }[];
  };
}

// ---- Indicação e descontos -------------------------------------------------------------------

/** PENDING = indicado ainda não pagou; CONFIRMED = pagou (recompensa liberada); CANCELED = anulada. */
export type ReferralStatus = "PENDING" | "CONFIRMED" | "CANCELED";
/** REFERRED = desconto de quem se cadastrou com código; REFERRER = de quem indicou. */
export type DiscountReason = "REFERRED" | "REFERRER";

export interface ReferralRules {
  /** Desconto de quem se cadastra com código (30% na 1ª mensalidade, desde 2026-12-14). */
  referredPercent: number;
  referredMonths: number;
  /** Desconto do cliente que indicou, quando o indicado paga pela 1ª vez. */
  referrerPercent: number;
  referrerMonths: number;
  maxMonths: number;
}

/** `GET /organizations/:organizationId/referral` ("Indique e ganhe"). */
export interface OrganizationReferral {
  code: string;
  rules: ReferralRules;
  remainingMonths: number;
  referredBy: { code: string; status: ReferralStatus; createdAt: string } | null;
  referrals: {
    id: string;
    organizationName: string;
    status: ReferralStatus;
    createdAt: string;
    confirmedAt: string | null;
  }[];
  discounts: {
    id: string;
    reason: DiscountReason;
    percent: number;
    months: number;
    monthsUsed: number;
    remaining: number;
    createdAt: string;
    /** Quem indicou (REFERRED) ou quem foi indicado (REFERRER). */
    from: string | null;
  }[];
}

/** Acesso ao portal: convidado (nunca entrou) ou ativo (já entrou alguma vez). */
export type PortalStatus = "INVITED" | "ACTIVE";

export interface SalesRepresentative {
  id: string;
  name: string;
  phone: string;
  /** Com acesso ao portal, é o login dele (a plataforma não troca pelo PATCH). */
  email: string | null;
  pixKey: string;
  /** Quando o próprio representante trocou a chave pelo portal (null = a plataforma conferiu). */
  pixKeyChangedAt: string | null;
  code: string;
  notes: string | null;
  createdAt: string;
  deletedAt: string | null;
  /** null = sem acesso ao portal do representante. */
  portal: { email: string; status: PortalStatus } | null;
  referrals: number;
  confirmed: number;
  toPayInCents: number;
  paidInCents: number;
}

/** Resposta do convite ao portal. */
export type RepresentativeInviteResult = Omit<
  SalesRepresentative,
  "referrals" | "confirmed" | "toPayInCents" | "paidInCents"
> & {
  /** true = foi o link para criar a senha; false = a pessoa já usa o sistema e só entra. */
  passwordSetupSent: boolean;
};

// ---- Portal do representante (/representante) --------------------------------------------------

export interface RepresentativeReferral {
  id: string;
  /** Nome da distribuidora indicada (o portal não mostra CNPJ, contato nem lojas). */
  organizationName: string;
  createdAt: string;
  status: ReferralStatus;
  confirmedAt: string | null;
  canceledAt: string | null;
  /** Como pagou pela 1ª vez (só nas confirmadas). */
  via: "SUBSCRIPTION" | "PURCHASE" | null;
  planName: string | null;
  commissionInCents: number | null;
  commissionPaidAt: string | null;
  /** Ainda não pagou e está no teste grátis: até quando. */
  trialEndsAt: string | null;
}

export interface RepresentativePortal {
  /** O que quem se cadastra pelo código ganha (vai na mensagem de divulgação). */
  rules: ReferralRules;
  id: string;
  name: string;
  code: string;
  phone: string;
  email: string | null;
  pixKey: string;
  pixKeyChangedAt: string | null;
  totals: { referrals: number; confirmed: number; toPayInCents: number; paidInCents: number };
  referrals: RepresentativeReferral[];
}

export interface PixKeyBody {
  pixKey: string;
  password: string;
}

export interface RepresentativeBody {
  name: string;
  phone: string;
  email?: string | null;
  pixKey: string;
  code?: string;
  notes?: string | null;
}

export interface PlatformReferral {
  id: string;
  code: string;
  status: ReferralStatus;
  createdAt: string;
  confirmedAt: string | null;
  canceledAt: string | null;
  note: string | null;
  confirmedPlanPriceInCents: number | null;
  commissionInCents: number | null;
  commissionPaidAt: string | null;
  commissionNote: string | null;
  confirmedPlan: { id: string; name: string } | null;
  /** A compra do sistema que confirmou (null = confirmada pela 1ª mensalidade, ou ainda não). */
  confirmedPurchase: { id: string; amountInCents: number } | null;
  referredOrganization: {
    id: string;
    name: string;
    subscriptionStatus: SubscriptionStatus;
    plan: { id: string; name: string; priceInCents: number };
    owner: { name: string; email: string };
  };
  referrerOrganization: { id: string; name: string } | null;
  representative: { id: string; name: string; code: string } | null;
}

export interface ReferralSummary {
  rules: ReferralRules;
  totals: {
    all: number;
    pending: number;
    confirmed: number;
    canceled: number;
    fromCustomers: number;
    fromRepresentatives: number;
  };
  commissions: {
    referrals: number;
    confirmed: number;
    toPayInCents: number;
    paidInCents: number;
  };
  representatives: {
    id: string;
    name: string;
    code: string;
    referrals: number;
    confirmed: number;
    toPayInCents: number;
    paidInCents: number;
  }[];
  topCustomers: {
    organizationId: string;
    name: string;
    code: string | null;
    referrals: number;
    confirmed: number;
  }[];
  discounts: {
    organizationId: string;
    name: string;
    subscriptionStatus: SubscriptionStatus;
    planName: string;
    percent: number;
    remainingMonths: number;
    usedMonths: number;
    discounts: number;
  }[];
}
