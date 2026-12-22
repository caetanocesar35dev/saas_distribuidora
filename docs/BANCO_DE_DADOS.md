# Banco de Dados

PostgreSQL 16, acessado via Prisma 7. A fonte da verdade é o [schema.prisma](../backend/prisma/schema.prisma); este documento explica como ler e usar esse modelo. Se os dois divergirem, vale o schema.

> **Estado atual:** o banco, o schema e o backend (`backend/src`) estão no modelo multi-tenant com auditoria, implementados conforme o [plano_implementacao_backend.md](../plano_implementacao_backend.md). Só a cobrança com Asaas (que usa os campos `billing*` e a `tb_billing_events`) ainda não tem código. As rotas estão em [API.md](API.md).

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Diagramas por domínio](#2-diagramas-por-domínio)
3. [Dicionário de tabelas](#3-dicionário-de-tabelas)
4. [Auditoria e histórico](#4-auditoria-e-histórico)
5. [Soft delete](#5-soft-delete)
6. [O que a aplicação precisa fazer](#6-o-que-a-aplicação-precisa-fazer)
7. [Migrations e dia a dia](#7-migrations-e-dia-a-dia)

---

## 1. Visão geral

São 45 tabelas de negócio (`tb_*`) e 45 tabelas de histórico (`th_*_history`, uma para cada). Elas se organizam nestes domínios:

| Domínio | Tabelas | Em uma frase |
|---|---|---|
| Identidade e multi-tenancy | `tb_plans`, `tb_organizations`, `tb_users`, `tb_companies`, `tb_stores`, `tb_memberships`, `tb_membership_stores` | Quem paga, quem é o dono de quê e quem pode acessar qual loja |
| Sessão | `tb_refresh_tokens` | Refresh tokens com rotação: cada login é uma sessão que pode ser encerrada |
| Catálogo e estoque | `tb_products`, `tb_product_categories`, `tb_store_products`, `tb_stock_movements`, `tb_stock_transfers` | Produto e categoria são da distribuidora; preço, custo e estoque são de cada loja, com cada entrada, ajuste e transferência entre lojas registrada |
| Vasilhames | `tb_bottle_types`, `tb_store_bottle_types`, `tb_bottle_movements`, `tb_suppliers` | Tipos de vasilhame, estoque físico por loja, o registro de cada movimentação e os fornecedores |
| Clientes e fiado | `tb_customers`, `tb_customer_store_balances`, `tb_customer_store_bottle_balances`, `tb_customer_payments`, `tb_customer_payment_allocations` | Cadastro único por distribuidora, dívida separada por loja |
| Vendas e caixa | `tb_sales`, `tb_sale_items`, `tb_sale_channels`, `tb_quotes`, `tb_quote_items`, `tb_command_tabs`, `tb_command_items`, `tb_cash_registers`, `tb_cash_movements` | Tudo que acontece no PDV, por loja, inclusive os orçamentos; as origens da venda são da distribuidora |
| Avisos | `tb_notifications`, `tb_notification_reads`, `tb_notification_poll_options`, `tb_notification_poll_votes` | Comunicados do sistema, quem já leu e as enquetes (opções e votos) |
| Cobrança (Asaas) | campos `billing*` de `tb_organizations`, `tb_billing_events` | Assinatura no cartão ou Pix Automático e o registro dos webhooks do gateway |
| Indicação e descontos | `tb_sales_representatives`, `tb_referrals`, `tb_subscription_discounts`, `tb_organizations.referralCode` | Quem indicou quem, a comissão do representante e os meses de desconto na mensalidade |
| Funcionários e despesas | `tb_employees`, `tb_expenses`, `tb_expense_values`, `tb_daily_payments` | Quem trabalha (com ou sem acesso), as contas e salários por mês e as diárias, para o lucro depois das despesas |

### A hierarquia multi-tenant

```
Plan ──< Organization ──< Company ──< Store
                (cobrança)   (distribuidora)   (loja física)
```

- **Organization** é quem contrata e paga o plano (`Plan`). Tem um usuário responsável (`ownerUserId`).
- **Company** é a distribuidora (tenant). Tem catálogo, clientes e tipos de vasilhame próprios, compartilhados entre as suas lojas.
- **Store** é a loja física. Estoque, caixa, vendas e comandas pertencem a ela.
- O acesso de um usuário é definido por `Membership` (vínculo com a Company) e `MembershipStore` (papel dele em cada loja). Um mesmo usuário pode ser `MANAGER` na loja A e `EMPLOYEE` na loja B.

Regra geral: todo dado operacional pertence a uma `Company` (catálogo compartilhado) ou a uma `Store` (operação física). Nenhuma consulta deve ler ou escrever sem validar esse escopo.

### Convenções

- **IDs** são `TEXT` com UUID, gerados pelo Prisma (`@default(uuid())`). Exceção: `tb_membership_stores`, `tb_notification_reads` e `tb_notification_poll_votes` têm chave primária composta.
- **Nomes:** tabelas em `snake_case` com prefixo (`tb_` negócio, `th_` histórico); colunas em `camelCase`. Como o Postgres converte nomes sem aspas para minúsculas, **em SQL puro as colunas precisam de aspas duplas**: `"storeId"`, `"historyEnd"`.
- **Dinheiro** está em `Float` (R$ com casas decimais). A única exceção é o preço do plano, em centavos inteiros (`Plan.priceInCents`).
- **Datas** são `timestamp` sem fuso, gravadas em UTC.
- **Toda tabela de negócio** tem `modifierId`, `modifiedEndpoint` e `deletedAt` (ver seções 4 a 6).

---

## 2. Diagramas por domínio

Os diagramas mostram só entidades e relações. As colunas estão no [dicionário](#3-dicionário-de-tabelas). A notação é a crow's foot: `||` = exatamente um, `o|` = zero ou um, `o{` = zero ou muitos.

### 2.1 Identidade e multi-tenancy

```mermaid
erDiagram
    Plan ||--o{ Organization : "contratado por"
    User ||--o{ Organization : "é responsável (ownerUserId)"
    Organization ||--o{ Company : "agrupa"
    Company ||--o{ Store : "tem"
    User ||--o{ Membership : "participa"
    Company ||--o{ Membership : "tem membros"
    Membership ||--o{ MembershipStore : "papel por loja"
    Store ||--o{ MembershipStore : "tem acessos"
    User ||--o{ Notification : "cria"
    Notification ||--o{ NotificationRead : "lida por"
    User ||--o{ NotificationRead : "leu"
    Notification ||--o{ NotificationPollOption : "opções da enquete"
    NotificationPollOption ||--o{ NotificationPollVote : "votos"
    User ||--o{ NotificationPollVote : "votou"
    User ||--o{ RefreshToken : "sessões"
    Organization |o--o{ BillingEvent : "webhooks do gateway"
```

### 2.2 Catálogo, estoque e vasilhames

```mermaid
erDiagram
    Company ||--o{ Product : "catálogo"
    Company ||--o{ BottleType : "catálogo"
    Company ||--o{ ProductCategory : "catálogo"
    ProductCategory |o--o{ Product : "agrupa"
    Product ||--o{ StoreProduct : "ofertado em"
    Store ||--o{ StoreProduct : "oferta"
    BottleType |o--o{ Product : "embalagem retornável"
    BottleType ||--o{ StoreBottleType : "estoque em"
    Store ||--o{ StoreBottleType : "estoque de"
    Store ||--o{ BottleMovement : "movimenta"
    BottleType ||--o{ BottleMovement : "movimentado"
    Customer |o--o{ BottleMovement : "envolve"
    Sale |o--o{ BottleMovement : "originou"
    StockTransfer |o--o{ BottleMovement : "levou"
    Company ||--o{ StockTransfer : "transfere"
    Store ||--o{ StockTransfer : "envia / recebe"
    StoreProduct ||--o{ StockMovement : "movimenta"
    StockTransfer |o--o{ StockMovement : "gerou"
```

### 2.3 Clientes e fiado

```mermaid
erDiagram
    Company ||--o{ Customer : "cadastro único"
    Customer ||--o{ CustomerStoreBalance : "deve (R$) por loja"
    Store ||--o{ CustomerStoreBalance : "credora"
    Customer ||--o{ CustomerStoreBottleBalance : "deve vasilhame por loja"
    Store ||--o{ CustomerStoreBottleBalance : "credora"
    BottleType ||--o{ CustomerStoreBottleBalance : "tipo devido"
    Customer ||--o{ CustomerPayment : "paga"
    Store ||--o{ CustomerPayment : "recebe fisicamente"
    CustomerPayment ||--o{ CustomerPaymentAllocation : "é dividido em"
    Store ||--o{ CustomerPaymentAllocation : "dívida abatida"
```

### 2.4 Vendas, comandas e caixa

```mermaid
erDiagram
    Store ||--o{ Sale : "realiza"
    User |o--o{ Sale : "vendeu"
    Customer |o--o{ Sale : "comprou"
    CommandTab |o--o| Sale : "fechada em"
    Sale ||--o{ SaleItem : "itens"
    StoreProduct ||--o{ SaleItem : "vendido"
    Store ||--o{ Quote : "orça"
    Customer |o--o{ Quote : "pediu"
    Quote ||--o{ QuoteItem : "itens"
    StoreProduct ||--o{ QuoteItem : "orçado"
    Quote |o--o{ Sale : "virou"
    Store ||--o{ CommandTab : "abre"
    Customer |o--o{ CommandTab : "dono"
    CommandTab ||--o{ CommandItem : "consumo"
    StoreProduct ||--o{ CommandItem : "consumido"
    Store ||--o{ CashRegister : "caixa"
    CashRegister ||--o{ CashMovement : "movimentações"
```

---

## 3. Dicionário de tabelas

Todas as tabelas abaixo também têm `modifierId`, `modifiedEndpoint` e `deletedAt` (omitidos para não repetir). `createdAt` e `updatedAt` existem na maioria; onde não existem, está indicado.

### 3.1 Identidade e multi-tenancy

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_plans` | Planos de assinatura | `name` (único), `priceInCents`, `maxStores` (lojas da organização) e `maxEmployees` (funcionários: quem tem acesso a alguma loja ativa, inclusive convidado que não entrou, **sem** o responsável pela assinatura), `null` = ilimitado. Decidido pelo usuário em 2026-11-27, no lugar de `maxCompanies`/`maxStoresPerCompany`: a organização tem **uma só company** (não há rota para criar outra). A conferência fica em `src/account/plan-limits.ts`. `purchasePriceInCents`: preço para **comprar** o plano de uma vez, para sempre (`null` = não vendido; no seed, 36 mensalidades; decidido pelo usuário, 2026-11-27). `subscriptionCommissionInCents` e `purchaseCommissionInCents`: comissão **fixa** do representante quando o indicado assina ou compra este plano (0 = não paga; começaram em meia mensalidade; decidido pelo usuário, 2026-11-27). Só a plataforma vê: `GET /plans` não traz |
| `tb_plan_purchases` | Pedido de compra do plano (pagamento único) | `organizationId`, `planId`, `fromPlanId` (plano já comprado antes, quando é a diferença para subir; `null` = 1ª compra), `amountInCents` (gravado no pedido: preço único, ou preço de hoje do plano novo − preço de hoje do comprado), `status` (`PENDING`, `PAID`, `CANCELED`), `requestedById`, `paidAt`, `canceledAt`, `termsAcceptedAt` e `termsVersion` (o "Li e aceito" dos termos ao pedir: quando e qual versão; obrigatório desde 2026-12-18, `null` nos pedidos de antes). Confirmar (`PAID`, pela plataforma) põe a organização em `EXEMPT` vitalícia com o plano. Um pedido novo cancela o `PENDING` anterior |
| `tb_organizations` | Entidade de cobrança | `ownerUserId` (responsável), `planId`, `subscriptionStatus` (`TRIAL`, `ACTIVE`, `PAST_DUE`, `CANCELED`, `EXEMPT` = isenta de mensalidade), `trialEndsAt`, `pastDueSince`, `exemptUntil` (isenta: data limite; null = vitalícia; passou = somente leitura) e `exemptReason` (por que é isenta; só a plataforma vê) e os campos de cobrança `billing*` (ver 3.7). A isenta nunca é cobrada, mantém os limites do plano escolhido pela plataforma e não troca de plano sozinha (decidido pelo usuário, 2026-11-22). `discoverySource` (como conheceu o sistema, a resposta obrigatória do cadastro, um dos códigos de `src/auth/discovery.ts`; null = conta de antes da pergunta) e `discoveryDetail` (o texto, só em `OTHER`) |
| `tb_users` | Login | `email` (único), `passwordHash`, `isActive`, `platformRole` (`SUPPORT`/`SUPERADMIN`, `null` = usuário comum), `phone` (celular/WhatsApp, só dígitos; obrigatório no cadastro público, null em contas por convite ou do seed), `termsAcceptedAt` e `termsVersion` (aceite dos termos de uso e da política de privacidade no cadastro público; `null` em contas por convite ou do seed), `mustChangePassword` (a plataforma redefiniu a senha de quem perdeu o acesso ao e-mail: até criar uma nova, o `AuthGuard` só libera o perfil e a troca de senha). **Não tem papel fixo**: o papel é por loja |
| `tb_companies` | A distribuidora (tenant) | `cnpj` (único; numérico ou **alfanumérico**, gravado sem máscara e em maiúsculas, validado em `src/common/utils/document.ts`), `razaoSocial`, `nomeFantasia`, `organizationId` |
| `tb_stores` | Loja física | `companyId`, `name`, `cnpj` (opcional; quando vem, é conferido e gravado como o da company), `phone` e o endereço (`zipCode`, `street`, `number`, `complement`, `neighborhood`, `city`, `state`). O endereço (menos `complement`) é **obrigatório na API ao criar ou editar a loja** (decisão do usuário); as colunas continuam opcionais no banco, porque a primeira loja do cadastro pode ficar sem endereço quando a consulta do CNPJ falha. `cashAutoCloseTime`: horário em que o caixa esquecido aberto fecha sozinho (padrão `00:00`, o dono muda). `lowStockThreshold`: estoque mínimo padrão da loja (padrão 20; o dono e o gerente geral mudam) |
| `tb_memberships` | Vínculo usuário ↔ company | Único por (`userId`, `companyId`). `isGeneralManager` (padrão `false`): **gerente geral** (decisão do usuário, 2026-10-30), papel da empresa; a pessoa tem `MANAGER` em todas as lojas ativas em `tb_membership_stores` (as lojas novas e reativadas entram sozinhas) e acessa o painel da empresa, a equipe e a edição de lojas. `lowStockEmail`: receber o e-mail de estoque baixo (null = o padrão: o dono recebe, o gerente não; atendente nunca) |
| `tb_membership_stores` | Papel do vínculo em cada loja | PK composta (`membershipId`, `storeId`); `role`: `OWNER`, `MANAGER`, `EMPLOYEE`. Sem `id`, `createdAt` e `updatedAt` |

### 3.1.1 Sessão (refresh tokens)

A autenticação usa **dois tokens**: um *access token* (JWT de vida curta, 15 minutos por padrão, não fica no banco) e um *refresh token* opaco, com **rotação**, que fica em `tb_refresh_tokens`.

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_refresh_tokens` | Uma linha por refresh token emitido | `userId`; `familyId` (todos os tokens de um mesmo login, ou seja, uma sessão/dispositivo); `tokenHash` (**único**; só o hash SHA-256, o token em si nunca é guardado); `expiresAt` (30 dias por padrão); `revokedAt`; `replacedById` (o token que o substituiu na rotação); `userAgent` e `ip` (para o usuário reconhecer o dispositivo) |

Como funciona:

1. **Login ou cadastro** cria uma nova família com o primeiro refresh token.
2. **Renovar** (`POST /api/auth/refresh`) troca o refresh token por um par novo: o token usado é revogado (`revokedAt`, `replacedById`) e o novo nasce na **mesma família**. Se duas requisições tentarem usar o mesmo token ao mesmo tempo, só uma vence.
3. **Reuso detectado:** apresentar um token que já foi revogado indica que ele foi copiado. A **família inteira é revogada** (a sessão cai nos dois lados) e o usuário precisa entrar de novo. Outras sessões do mesmo usuário (outros dispositivos) não são afetadas.
4. **Logout** revoga a família; **logout geral**, trocar ou redefinir a senha revogam todos os refresh tokens do usuário.
5. Usuário desativado não consegue renovar, e o access token dele deixa de valer na hora porque o guard confere o usuário a cada requisição.

Cuidados com os dados:
- `tokenHash` **não existe** na tabela de histórico (`th_refresh_token_history`): o hash é um segredo e uma consulta de auditoria nunca deve expô-lo.
- Tokens expirados ou revogados antigos podem ser limpos por soft delete (`deletedAt`) em rotina agendada.

### 3.2 Catálogo e estoque

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_products` | Produto "mestre" da company | `code` (único **por company**), `name`, `packQuantity` (unidades por embalagem), `packName` (nome da embalagem; null = "fardo", só muda o texto), `bottleTypeId` (vasilhame retornável, opcional), `categoryId` (categoria, opcional) |
| `tb_product_categories` | Categoria de produto (Bebidas, Cigarros...), editável por company | Única por (`companyId`, `name`), inclusive entre as excluídas. Toda company nova começa com uma lista sugerida. Só exclui sem produtos |
| `tb_store_products` | O produto numa loja | Único por (`storeId`, `productId`). `price` (unidade), `packPrice` (preço próprio da embalagem; null = unidade × `packQuantity`), `costPrice` (custo da unidade, até 4 casas), `stock` e `isActive` são independentes por loja. Alterar o preço numa loja não afeta a outra nem o `Product`. `minStock`: estoque mínimo próprio (null = o da loja); `lowStockNotifiedAt`: quando o e-mail de estoque baixo saiu (o produto não avisa de novo até o job limpar a marca, depois de reposto acima do mínimo) |
| `tb_stock_transfers` | Transferência de estoque entre duas lojas da company (decidido pelo usuário, 2026-12-18) | `companyId`, `fromStoreId`, `toStoreId` (diferentes), `note` (opcional). **Chega na hora**: na mesma transação o estoque sai da origem e entra no destino. Os itens são as linhas de `tb_stock_movements` e de `tb_bottle_movements` com o `transferId` dela. Quem fez = `modifierId`. Não se desfaz: chegou diferente, o destino faz um ajuste |
| `tb_stock_movements` | Movimentação do estoque de um produto na loja (append-only) | `storeProductId`, `type` (`ENTRY`, `ADJUSTMENT`, `TRANSFER_OUT`, `TRANSFER_IN`), `quantity` **com sinal**, `stockAfter`, `costPrice` (custo da unidade na movimentação: na transferência, o da origem), `reason` (motivo do ajuste ou "Estoque inicial"), `transferId` (opcional). Venda e cancelamento **ainda não** entram aqui (ficam nas vendas). Sem `updatedAt`; autor = `modifierId` |

`isActive` é regra de negócio ("não vender mais este item") e é diferente de `deletedAt` (registro excluído).

**Custo na transferência.** A loja guarda um custo só por produto, então o custo do destino vira a **média ponderada** do que já tinha com o que chegou (10 a R$ 5 + 10 a R$ 4 = 20 a R$ 4,50; estoque negativo conta como 0). O **preço de venda é o do destino**. Produto que o destino não tinha é criado lá com o preço, o preço da embalagem e o custo da origem; produto excluído lá volta (`deletedAt = null`, ativo) com o preço que tinha. Só transfere quem é MANAGER ou mais nas **duas** lojas. Produto com vasilhame leva o casco cheio (`TRANSFER_OUT`/`TRANSFER_IN` em `tb_bottle_movements`, podendo deixar o tipo negativo na origem, como a venda); cascos vazios mandados à parte não podem passar do estoque.

### 3.3 Vasilhames

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_bottle_types` | Tipo de vasilhame (litrão, 600 ml, engradado…) | Único por (`companyId`, `name`). `price` = preço do casco da empresa quando o cliente compra o vasilhame (vale nas lojas sem preço próprio; `null` = o casco não é vendido nelas) |
| `tb_store_bottle_types` | Estoque físico do tipo em cada loja | Único por (`storeId`, `bottleTypeId`); `stock` (sem histórico) e `price` (preço próprio do casco nesta loja, com histórico; `null` = vale o da empresa; decidido pelo usuário, 2026-11-24). Definir o preço cria a linha com `stock` 0 se ela não existir, sem mexer no estoque. Sem `createdAt` |
| `tb_bottle_movements` | Registro de cada movimentação | `type`: `CUSTOMER_BORROW`, `CUSTOMER_RETURN`, `CUSTOMER_PURCHASE`, `SUPPLIER_SEND`, `SUPPLIER_RECEIVE`, `MANUAL_ADJUSTMENT`, `TRANSFER_OUT`, `TRANSFER_IN` (transferência entre lojas, com `transferId`). `quantity` **com sinal** (positivo entra na loja, negativo sai), `unitPrice` (só na compra do casco: preço de cada um na hora), `customerId` e `saleId` opcionais, `supplierId` (opcional, só em `SUPPLIER_SEND`/`SUPPLIER_RECEIVE`; o ajuste manual recusa). Tem **um único `storeId`**. Sem `updatedAt` |
| `tb_suppliers` | Fornecedor da company (decidido pelo usuário, 2026-11-24; cadastro completo em 2026-12-18), sem login nem acesso | `name` e, opcionais, `cnpj` (sem máscara, validado), `phone` (só dígitos), `contactName` e `notes`. Único por (`companyId`, `name`), inclusive entre os excluídos. Excluir só tira da escolha: as movimentações continuam com ele. O **saldo de cascos** com cada um não é gravado: é a soma de `quantity` dos envios e recebimentos com aquele `supplierId` na loja (recebidos − enviados; positivo = a loja deve ao fornecedor) |

**Compra do casco (decidido pelo usuário, 2026-11-09).** Na venda (PDV, venda antiga e fechamento de comanda), cada unidade de produto com vasilhame leva um vasilhame. Desses, o cliente pode **comprar** o casco (`bottlePurchases`): ele fica do cliente, sai do estoque da loja num `CUSTOMER_PURCHASE` e **não vira dívida**; o resto vai emprestado (`CUSTOMER_BORROW`), e os vazios que ele traz são `CUSTOMER_RETURN`. O preço vem de `tb_store_bottle_types.price` da loja e, sem ele, de `tb_bottle_types.price` (nunca da tela), fica gravado em `unitPrice`, e o valor entra no total da venda em `tb_sales.bottlesTotal`, pelo preço cheio (o desconto vale só nos produtos). Só dá para comprar até o número de vasilhames que saem na venda, e só tipo com preço. Quem só troca 1 por 1 ou compra todos os cascos não precisa ser identificado. Cancelar a venda devolve o casco ao estoque com um `CUSTOMER_PURCHASE` positivo, e o dinheiro sai junto com o resto. No painel e no histórico de vendas, o valor dos cascos aparece **à parte** (não é faturamento de produto nem tem lucro); no caixa, o dinheiro entra normalmente.

**Regra: devolução de vasilhame só na mesma loja da dívida.** O saldo que o cliente deve (`tb_customer_store_bottle_balances`) é por loja, e o `tb_bottle_movements` registra uma loja só. Por isso o schema não consegue representar "o cliente devolveu na loja B para abater a dívida da loja A" (diferente do fiado em dinheiro, que tem alocação entre lojas). A aplicação, então, **só aceita a devolução na própria loja onde o cliente deve**: se ele deve na loja A e tenta devolver na B, a operação é recusada com mensagem explicando. Isso foi uma decisão do produto; permitir devolução entre lojas exigiria mudar o schema (o movimento teria de guardar a loja da dívida) e passa por aprovação.

O estoque de vasilhame da loja e os saldos dos clientes **só mudam junto com um registro em `tb_bottle_movements`** (não têm histórico próprio, ver seção 4).

### 3.4 Clientes e fiado

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_customers` | Cliente da distribuidora | Cadastro único na company; pode comprar e dever em qualquer loja. `creditLimit` (opcional): limite de crédito do fiado, comparado com a dívida somada em todas as lojas; só gerente e dono definem; acima dele o atendente não vende no fiado e gerente/dono confirmam. Endereço opcional (`zipCode`, `street`, `number`, `complement`, `neighborhood`, `city`, `state`), no mesmo formato do endereço da loja |
| `tb_customer_store_balances` | Dívida em dinheiro (fiado) | Único por (`customerId`, `storeId`); `balance`. O total do cliente é a **soma das linhas**, calculada na hora |
| `tb_customer_store_bottle_balances` | Vasilhames que o cliente deve | Único por (`customerId`, `storeId`, `bottleTypeId`); `balance` (inteiro) |
| `tb_customer_payments` | Pagamento recebido | `storeId` = loja onde o dinheiro foi **fisicamente recebido**; `amount`, `paymentMethod` |
| `tb_customer_payment_allocations` | Para qual dívida o pagamento foi | `paymentId`, `storeId` = loja **cuja dívida foi abatida**, `amount` |

**Abatimento cruzado:** o cliente pode pagar, na loja B, a dívida da loja A. O pagamento fica registrado em B (`CustomerPayment.storeId`) e uma alocação em A reduz o `CustomerStoreBalance` de A. A soma das alocações de um pagamento deve ser igual a `CustomerPayment.amount`; isso é validado na aplicação, não no banco.

### 3.5 Vendas, comandas e caixa

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_sales` | Venda no PDV | `total` (o que o cliente pagou: produtos − desconto + cascos), `totalCost`, `discount` (só sobre os produtos), `bottlesTotal` (cascos de vasilhame comprados, já dentro de `total`; fora do faturamento e do lucro do painel), `paymentMethod` (`MONEY`, `PIX`, `DEBIT`, `CREDIT`, `CREDIT_STORE` = fiado), `status` (`COMPLETED`/`CANCELED`). `userId` (vendedor), `customerId` e `commandTabId` opcionais. `commandTabId` é único: uma comanda gera no máximo uma venda. `channelId` (FK para `tb_sale_channels`, `Restrict`): de onde veio a venda; toda venda nova tem (sem escolha, a padrão da company), `null` = venda de antes de existir a origem. `createdAt` é quando a venda aconteceu; `registeredAt` (opcional) marca a **venda antiga lançada depois** (quando foi lançada; `null` = lançada na hora). No resumo do caixa, a venda antiga conta pelo `registeredAt`. `quoteId` (opcional, **não único**): o orçamento que virou esta venda; cancelar a venda devolve o orçamento a Aberto, e ele pode virar outra venda |
| `tb_sale_channels` | Origem da venda (Balcão, WhatsApp/Telefone, iFood, Zé Delivery, Anota AI...), editável por company | Única por (`companyId`, `name`), inclusive entre as excluídas. `isDefault`: a que o PDV já deixa marcada (uma por company; não pode ser excluída). Toda company nova começa com a lista padrão, com Balcão como padrão. Excluir só tira da escolha: as vendas continuam apontando para ela (decidido pelo usuário, 2026-11-22) |
| `tb_sale_items` | Itens da venda | `quantity`, `price` e `costPrice` **copiados no momento da venda** (preço histórico). Sem `createdAt`. **Venda em lote:** `quantity` é sempre o total em unidades; `packs` (fardos contidos nela, 0 = só unidades) , `packSize` (unidades por fardo na hora da venda) e `packPrice` (preço próprio da embalagem na hora da venda; null = unidade × `packSize`). O valor do item é avulsas × `price` + `packs` × preço da embalagem |
| `tb_quotes` | Orçamento da loja (decidido pelo usuário, 2026-12-22) | `number` sequencial por loja (único com `storeId`, gerado com a loja travada), `customerId` opcional ou `contactName`/`contactPhone` (quem não tem cadastro), `userId` (quem fez), `validUntil` (fim do último dia, no fuso da aplicação; padrão hoje + 7), `discount`, `total` (produtos − desconto), `note`, `status` (`OPEN`, `REJECTED`, `CONVERTED`; **Vencido não é gravado**: é o `OPEN` com `validUntil` no passado), `rejectedAt`/`rejectReason`. Não reserva nem baixa estoque. Sem exclusão: recusa-se |
| `tb_quote_items` | Produtos do orçamento | `storeProductId`, `quantity` (total em unidades), `packs`, `packSize`, `price` e `packPrice` (o preço da embalagem da loja, sempre, para valer se a venda levar embalagens) **lidos do banco ao salvar**. Alterar o orçamento exclui (soft delete) os itens e grava os novos, com os preços do dia. Na venda dentro da validade, esses preços substituem os da loja para os mesmos produtos |
| `tb_command_tabs` | Comanda (conta aberta) | `name`, `status` (`OPEN`/`CLOSED`), `customerId` opcional |
| `tb_command_items` | Consumo da comanda | Mesmo padrão do item de venda (inclusive `packs`/`packSize`/`packPrice`), com `addedAt` |
| `tb_cash_registers` | Sessão de caixa | `openedAt`, `closedAt`, `initialBalance`, `finalBalance`, `status` (`OPEN`/`CLOSED`), `autoClosed` (fechado sozinho pelo job `cash-auto-close` no horário da loja). **Abre sozinho** na primeira operação com dinheiro, com `initialBalance` = `finalBalance` do último fechamento (decisão do usuário) |
| `tb_cash_movements` | Entradas e saídas do caixa | `type`: `IN`, `OUT`, `SALE`; `amount`, `description` |

### 3.6 Avisos

| Tabela | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_notifications` | Comunicado do sistema | `type`: `NEWS`, `UPDATE`, `MAINTENANCE`, `ALERT`, `POLL` (enquete); `publishedAt` (pode ser futuro = agendado), `expiresAt` (`null` = não expira), `createdByUserId`. Na enquete: `pollEndsAt` (prazo para votar, obrigatório) e `pollMultiple` (aceita várias respostas) |
| `tb_notification_reads` | Quem leu | PK composta (`notificationId`, `userId`). Sem linha = não lida |
| `tb_notification_poll_options` | Opções da enquete | `notificationId`, `label`, `position` (ordem). De 2 a 10. Trocar as opções (só sem votos) exclui as antigas (soft delete) e cria as novas |
| `tb_notification_poll_votes` | Votos da enquete | PK composta (`optionId`, `userId`); `notificationId` repetido da opção. Mudar o voto exclui (soft delete) a linha da opção desmarcada; marcar de novo a reativa |

**Enquete (decidido pelo usuário, 2026-11-18):** qualquer pessoa logada vota, uma vez cada, e muda o
voto até `pollEndsAt`. Quem votou vê o resultado na hora; quem não votou, só depois do prazo. A
plataforma vê sempre os totais, nunca quem votou em quê (o `userId` só existe para impedir voto
duplicado). Com voto, as opções e o `pollMultiple` não mudam mais; a notificação não pode expirar
antes do prazo.

### 3.7 Cobrança (Asaas)

A assinatura do SaaS é cobrada pelo **Asaas**, de duas formas, ambas automáticas a cada
ciclo: **cartão de crédito** (assinatura no cartão) e **Pix Automático** (o cliente
autoriza uma vez no app do banco). Os nomes das colunas são genéricos (`billing*`, enum
`BillingProvider`) para permitir outro gateway no futuro sem renomear nada.

| Tabela / colunas | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_organizations` (`billing*`) | Vínculo da organização com o gateway | `billingProvider` (`ASAAS`); `billingMethod` (`CREDIT_CARD` \| `PIX_AUTOMATIC`); `billingDocument` (CPF/CNPJ do pagador, exigido pelo Asaas); `billingEmail`; `billingCustomerId` (cliente no Asaas); `billingSubscriptionId` (assinatura no cartão); `billingPixAuthorizationId` (autorização do Pix Automático). Os três ids são únicos. Tudo nulo = ainda não assinou (ex.: em trial) |
| `tb_billing_events` | Cada webhook recebido do Asaas | Único por (`provider`, `externalEventId`): é a **idempotência** (o Asaas pode reenviar o mesmo evento). `eventType`, `externalId` (cobrança, assinatura ou autorização), `payload` (JSON bruto), `organizationId` (pelo `externalReference`; nulo se não identificada), `processedAt` (nulo = pendente ou falhou), `error` |

**Acesso pela assinatura.** Inadimplência nunca bloqueia o sistema inteiro; no máximo
deixa em somente leitura. O modo é calculado na hora pela aplicação, sem job que mude
status:

| Coluna | Uso |
|---|---|
| `trialEndsAt` | Fim do trial (14 dias), gravado no cadastro. Vencido e ainda em `TRIAL` = somente leitura. A plataforma pode estender |
| `pastDueSince` | Quando a mensalidade venceu sem pagamento. Até 5 dias depois = acesso completo (carência); passou disso = somente leitura. Volta a `null` quando o pagamento é confirmado |

Em somente leitura continuam liberados: consultar tudo, fechar o caixa que já estava
aberto e pagar a assinatura. `CANCELED` também é somente leitura. Regras completas na
Fase 2 do [plano do backend](../plano_implementacao_backend.md).

O cartão é digitado na página do Asaas: **nenhum dado de cartão é guardado no banco.**
Faturas não têm tabela local; são consultadas na API do Asaas. `subscriptionStatus`
muda pelos webhooks (`PAYMENT_CONFIRMED` → `ACTIVE`, `PAYMENT_OVERDUE` → `PAST_DUE`
etc.), sempre com `modifierId = system` e `modifiedEndpoint = webhook:asaas`. O fluxo
completo está na Fase 10 do [plano do backend](../plano_implementacao_backend.md).

### 3.8 Indicação e descontos (decisão do usuário, 2026-10-30)

Dois jeitos de indicar: o **cliente** (o responsável pela assinatura, pelo código da organização)
e o **representante** (não usa o sistema; a plataforma o cadastra e paga a comissão por Pix).
Quem se cadastra com qualquer código ganha desconto. **A recompensa de quem indicou só vale
quando o indicado paga a 1ª mensalidade** (hoje: a plataforma pôr a assinatura em `ACTIVE`; na
Fase 10, o webhook do pagamento). Regras e valores em `backend/src/referrals/referral-rules.ts`;
cadastro e confirmação em `referral-rewards.ts`.

| Tabela / coluna | Para que serve | Colunas e regras principais |
|---|---|---|
| `tb_organizations.referralCode` | Código de indicação do cliente | Único; nulo até o responsável abrir "Indique e ganhe" (criado na hora, ex.: `DISTRI-7K2`). Único também em relação a `tb_sales_representatives.code` (conferido pela aplicação, inclusive contra excluídos) |
| `tb_sales_representatives` | Representante (indica sem usar o sistema) | `name`, `phone` (só dígitos), `email`, `pixKey`, `code` (único), `notes`. `userId` (único, nulo = sem acesso): a conta de login do **portal do representante**, ligada pelo convite da plataforma; com ela, `email` é o login. `pixKeyChangedAt`: quando o próprio representante trocou a chave pelo portal (a plataforma vê o aviso; volta a nulo quando a plataforma edita a chave). A comissão não é do representante: é o valor fixo do plano (`tb_plans`). Excluído = o código deixa de valer no cadastro e o portal fecha |
| `tb_referrals` | Uma indicação | `code` (o usado no cadastro); `referredOrganizationId` (**único**: cada organização é indicada uma vez só, no cadastro); `referrerOrganizationId` **ou** `representativeId`; `status` (`PENDING` → `CONFIRMED` no 1º pagamento, a 1ª mensalidade ou a compra do sistema, ou `CANCELED` pela plataforma); `confirmedAt`, `canceledAt`, `note`; na confirmação, `confirmedPlanId` (o plano comprado, na compra), `confirmedPlanPriceInCents` e `confirmedPurchaseId` (a compra que confirmou; null = a 1ª mensalidade); do representante, `commissionInCents` (o valor fixo do plano na confirmação, de assinatura ou de compra; uma só por indicação), `commissionPaidAt` ("Pix enviado") e `commissionNote` |
| `tb_subscription_discounts` | Meses de desconto na mensalidade | `organizationId`, `referralId`, `reason` (`REFERRED` = quem se cadastrou, criado no cadastro; `REFERRER` = o cliente que indicou, criado na confirmação), `percent`, `months`, `monthsUsed` (avançado pela cobrança na Fase 10). Único por (`referralId`, `reason`). Os descontos se acumulam e são usados um depois do outro; quem indica acumula até 12 meses a usar |

Cancelar uma indicação marca os descontos dela ainda não usados como excluídos (os já usados
em parte ficam com `months = monthsUsed`). Comissão já paga não pode ser cancelada.

### 3.9 Funcionários e despesas (decisão do usuário, 2026-12-02)

Para o lucro depois das despesas. Só o **dono** vê salários, contas e o resultado; o gerente lança
as diárias da loja dele; o gerente geral cadastra quem não tem acesso (sem ver salário).

| Tabela | O que guarda | Campos e regras importantes |
|---|---|---|
| `tb_employees` | Quem trabalha na empresa, com ou sem acesso ao sistema | `membershipId` (único) liga a quem tem acesso: nome e lojas vêm de lá. Vazio = sem acesso (faxineira, entregador): usa `name` e `storeId` (vazio = mais de uma loja) e **conta no limite de funcionários do plano** (`plan-limits.ts`). `jobTitle` é texto livre (**não é papel**: `Role` continua só para acesso). `payType` `MONTHLY` ou `DAILY`; `dailyRate` é o valor combinado da diária. Quem tem acesso ganha o registro quando o dono anota algo |
| `tb_expenses` | A despesa que se repete por mês | `kind`: `BILL` (conta da loja, com `storeId`), `SALARY` (um por funcionário) ou `EMPLOYEE_COST` (encargo), com `employeeId`. Mesmo nome, dono e tipo é uma despesa só (o service confere) |
| `tb_expense_values` | O valor **a partir** de um mês | `month` é `DATE` no dia 1º, único por despesa. Vale até o próximo valor; **0 = deixou de existir**. `amount` em R$ ou `percent` (% do salário do mês, só `EMPLOYEE_COST`). `storeId` = loja em que o valor pesa; **vazio = custo da empresa** |
| `tb_employee_advances` | Vales e empréstimos ao funcionário e o que voltou (2026-12-09) | `kind`: `ADVANCE` (vale) e `LOAN` (empréstimo) aumentam a dívida; `SALARY_DEDUCTION` (descontado no salário) e `CASH_RETURN` (devolveu em dinheiro) baixam. `employeeId`, `storeId` (onde foi lançado), `day`, `amount`, `note`. `cashMovementId` (único) é a sangria do vale ou a entrada da devolução que passou pela gaveta. **Não é despesa** e o saldo **não é gravado**: sai da soma (`advance-rules.ts`), nunca negativo |
| `tb_daily_payments` | Cada diária paga | `employeeId`, `storeId` (onde trabalhou no dia), `day` (`DATE`), `amount`, `note`. `cashMovementId` (único) é a sangria criada junto quando saiu da gaveta; cancelar lança a entrada de volta e reativar lança outra sangria |

- **Onde pesa o custo mensal:** quem trabalha em uma loja só pesa nela; em mais de uma, é custo da
  empresa. A loja fica gravada em cada `tb_expense_values`, então o passado não muda.
  `syncEmployeePlacements` (`src/expenses/employee-costs.ts`) acerta do mês atual em diante e precisa
  ser chamada na mesma transação de **toda** mudança de acesso (equipe, gerente geral, loja criada,
  excluída ou reativada).
- **Saída e volta:** o custo conta até o mês da saída (o `deletedAt` do vínculo ou do cadastro).
  Quem volta tem os meses inteiros fora zerados (`resumeEmployeeCosts`).
- **Conta do mês:** `src/expenses/expense-rules.ts` (sem banco) e `ResultsService`. Lucro depois das
  despesas = lucro recebido do mês (`DashboardService.monthSales`) − contas − custos − diárias, do mês
  **inteiro** mesmo em andamento. Nada disso é gravado: sai dos valores.
- O histórico de `tb_expenses` e `tb_expense_values` só o dono lê (`ownerOnly` em `AUDITABLE`).
- **Fixo ou só deste mês (2026-12-09):** não há coluna para isso. Um custo é **pagamento só deste
  mês** (`oneOff` na resposta) quando tem valor no próprio mês, não valia no anterior e tem 0 no
  seguinte (o "só neste mês" grava esse 0). O resto é custo fixo. A tela única grava salário e custos
  fixos de uma vez (`ExpensesService.saveFixedCosts`, uma transação).

---

## 4. Auditoria e histórico

Cada `tb_x` tem uma `th_x_history` com **todas as versões** do registro. Quem escreve nela é só o banco, por trigger; o código da aplicação nunca grava nem altera `th_*`.

### Como funciona

```
INSERT / UPDATE em tb_x
        │
        ▼  trigger tr_auditoria_tb_x  (AFTER, uma vez por linha, na mesma transação)
fc_auditoria()
   ├─ UPDATE: nada relevante mudou?  → não faz nada
   ├─ UPDATE: fecha a versão vigente → historyEnd = agora
   └─ grava a nova versão            → historyStart = agora, historyEnd = NULL
```

É o padrão **SCD Tipo 2**: cada linha do histórico vale para um intervalo de tempo, e `historyEnd IS NULL` marca a versão vigente. Como roda na mesma transação, se o trigger falhar a alteração inteira sofre rollback.

### Colunas do histórico

| Coluna | Significado |
|---|---|
| `historyId` | PK própria da versão (UUID gerado pelo banco) |
| `id` (ou a PK composta) | Referência ao registro original. Sem FK de propósito, o histórico sobrevive a qualquer mudança no original |
| colunas de negócio | Cópia das da `tb_` (mesmo nome e tipo) |
| `modifierId` | ID do usuário que fez a alteração |
| `modifiedEndpoint` | Rota que fez a alteração |
| `historyStart` / `historyEnd` | Início e fim da vigência dessa versão (UTC) |

### Regras que valem para todas as tabelas

- **Uma função só.** `fc_auditoria` é genérica: casa as colunas por **nome** entre a `tb_` e a `th_`. Cada trigger apenas informa qual é a tabela de histórico e quais são as colunas da chave.
- **Só gera versão se algo auditado mudou.** Um UPDATE que altera somente `updatedAt`, `modifierId`, `modifiedEndpoint` ou colunas fora do histórico **não** cria versão.
- **Uma alteração = uma versão**, mesmo em updates em lote: o trigger roda uma vez por linha afetada.
- **`now()` é o início da transação.** Várias alterações do mesmo registro na mesma transação geram versões com `historyStart` igual ao `historyEnd` da anterior (intervalo de duração zero). É esperado.

### O que NÃO vai para o histórico (de propósito)

| Coluna | Motivo |
|---|---|
| `tb_users.passwordHash` | Segurança: não guardar hashes antigos de senha |
| `tb_store_bottle_types.stock` | Toda variação já fica em `tb_bottle_movements` |
| `tb_customer_store_balances.balance` | Já fica em `tb_sales` (fiado) e `tb_customer_payment_allocations` |
| `tb_customer_store_bottle_balances.balance` | Já fica em `tb_bottle_movements` |
| `tb_billing_events.payload` | O corpo do webhook é imutável e já fica na própria `tb_` |
| `tb_refresh_tokens.tokenHash` | É um segredo: uma consulta de auditoria nunca pode expô-lo |
| `updatedAt` | `historyStart` cumpre esse papel |

Já o `tb_store_products.stock` **é** versionado: entrada de mercadoria e ajuste manual não são registrados em nenhuma outra tabela. A consequência é que cada venda também gera uma versão do `StoreProduct`, já que baixa o estoque.

### Consultas úteis

Histórico de um registro (note as aspas nas colunas):

```sql
SELECT * FROM th_store_product_history
WHERE id = '<uuid>'
ORDER BY "historyStart";
```

Como o registro estava em um momento (`$1` = data/hora em UTC):

```sql
SELECT * FROM th_store_product_history
WHERE id = '<uuid>'
  AND "historyStart" <= $1
  AND ("historyEnd" IS NULL OR "historyEnd" > $1);
```

Tudo que um usuário alterou:

```sql
SELECT 'store_product' AS tabela, id, "historyStart", "modifiedEndpoint"
FROM th_store_product_history WHERE "modifierId" = '<uuid do usuário>'
ORDER BY "historyStart" DESC;
```

No Prisma, os modelos são `StoreProductHistory`, `SaleHistory` etc. (`prisma.storeProductHistory.findMany(...)`), apenas para leitura.

### Limitação conhecida: autoria "herdada"

O trigger copia `NEW."modifierId"`. Se um UPDATE **não** preencher `modifierId`/`modifiedEndpoint`, essas colunas mantêm o valor da alteração anterior, e a mudança é atribuída ao usuário errado. Por isso a regra da seção 6 é obrigatória: toda escrita precisa informar os dois campos.

---

## 5. Soft delete

Nada é apagado de verdade.

- Toda `tb_*` tem `deletedAt`. "Excluir" é `UPDATE ... SET "deletedAt" = now()`; a alteração gera uma versão no histórico como qualquer outra.
- **O banco recusa DELETE físico** (trigger `tr_bloqueia_delete_tb_x`) com a mensagem `DELETE físico não permitido em "tb_x"`.
- Todas as chaves estrangeiras usam `ON DELETE RESTRICT`; não há `CASCADE` em lugar nenhum. Excluir um pai não exclui os filhos: se for necessário, a aplicação faz o soft delete de cada nível.
- **As consultas precisam filtrar `deletedAt: null`**, o banco não faz isso sozinho.
- **Índices únicos continuam globais.** Um `code` de produto ou um `email` de usuário excluído não pode ser reaproveitado: o fluxo correto é reativar o registro (`deletedAt = null`) em vez de criar outro.
- `deletedAt` (excluído) não é o mesmo que `isActive` (desativado por regra de negócio, como um usuário bloqueado ou um produto fora de venda).

---

## 6. O que a aplicação precisa fazer

O banco cuida do histórico, mas depende de a aplicação informar **quem** e **de onde**:

1. **Toda escrita** (`create`, `update`, `updateMany`, `upsert`, SQL puro) em tabela `tb_*` define:
   - `modifierId` = ID do usuário autenticado (o `sub` do JWT);
   - `modifiedEndpoint` = rota no formato `MÉTODO /api/rota/:parametros` (ex.: `POST /api/stores/:storeId/sales`), sempre o padrão da rota, sem ids nem query string.
2. **Como isso é feito (já implementado):** um **interceptor global** (`AuditContextInterceptor`) captura o usuário e a rota de cada requisição e abre um contexto (`AuditContext`, baseado em `AsyncLocalStorage`). Uma **extensão do Prisma Client** lê esse contexto e preenche os dois campos em toda escrita, inclusive dentro de `$transaction`, sem os services ou DTOs precisarem repassar nada. Se não houver contexto, a escrita **falha** (melhor falhar do que gravar sem autor). A extensão também:
   - recusa `delete`/`deleteMany`;
   - recusa escrita aninhada (`create: { ... }` dentro de outro `create`, `connectOrCreate` etc.), porque o registro filho ficaria sem autor: o filho é criado com uma chamada própria na mesma transação;
   - esconde registros com `deletedAt` nas leituras e `update` (para enxergá-los, `AuditContext.withDeleted`);
   - deixa os modelos `*History` somente leitura.
3. **Exclusão** = `deletedAt`; **leituras** de relações dentro de `include`/`select` precisam filtrar `deletedAt: null` explicitamente (a extensão só filtra o nível de cima).
4. **Nunca** escrever em `th_*`.
5. **Gravações sem usuário logado** usam `AuditContext.runAsSystem(origem, fn)`, com `modifierId = 'system'` e `modifiedEndpoint` igual à origem informada: `seed`, `webhook:asaas` ou `job:<nome>`. Quando a ação é de um usuário ainda não autenticado (cadastro, esqueci a senha, login), usa-se `AuditContext.actAs(idDoUsuario, fn)`, que mantém a rota e define o autor.
6. SQL puro (`$executeRaw`) **não passa** pela extensão: se for inevitável usar em tabela de negócio, informe `modifierId` e `modifiedEndpoint` à mão.

---

## 7. Migrations e dia a dia

### Migrations existentes

| Migration | O que faz |
|---|---|
| `20261007000000_init` | Cria todas as tabelas, enums, índices e chaves estrangeiras, gerada a partir do schema |
| `20261007000001_auditoria_triggers` | Cria `fc_auditoria`, `fc_bloqueia_delete` e os 50 triggers (auditoria e bloqueio de DELETE nas 25 tabelas da época) |
| `20261008000000_billing_asaas` | Troca os campos do Stripe em `tb_organizations` pelos `billing*` (e no histórico), cria os enums `BillingProvider`/`BillingMethod`, a `tb_billing_events` com seu histórico e os 2 triggers dela |
| `20261008000001_subscription_access` | Adiciona `trialEndsAt` e `pastDueSince` em `tb_organizations` (e no histórico) |
| `20261013000000_refresh_tokens` | Cria `tb_refresh_tokens` (refresh token com rotação), `th_refresh_token_history` (sem `tokenHash`) e os 2 triggers |
| `20261021000000_credit_limit_and_terms` | Adiciona `creditLimit` em `tb_customers` e `termsAcceptedAt`/`termsVersion` em `tb_users` (e nos históricos) |
| `20261023000000_sale_registered_at` | Adiciona `registeredAt` em `tb_sales` (e no histórico): venda antiga lançada depois |
| `20261023010000_sale_packs` | Adiciona `packs` e `packSize` em `tb_sale_items` e `tb_command_items` (e nos históricos): venda em lote |
| `20261026000000_customer_address` | Adiciona o endereço opcional (`zipCode`, `street`, `number`, `complement`, `neighborhood`, `city`, `state`) em `tb_customers` (e no histórico) |
| `20261026010000_user_phone` | Adiciona `phone` (celular/WhatsApp) em `tb_users` (e no histórico) |
| `20261026020000_cash_auto_close` | Adiciona `cashAutoCloseTime` (HH:mm, padrão 00:00) em `tb_stores` e `autoClosed` em `tb_cash_registers` (e nos históricos): caixa que abre e fecha sozinho |
| `20261027000000_sale_credit_approver` | Adiciona `creditApprovedById` (FK para `tb_users`, `Restrict`) em `tb_sales` (e no histórico): gerente ou dono que autorizou a venda fiada acima do limite de crédito (null = não passou do limite) |
| `20261030000000_referrals` | Programa de indicação: enums `ReferralStatus`/`DiscountReason`, `referralCode` em `tb_organizations` (e no histórico), `tb_sales_representatives`, `tb_referrals` e `tb_subscription_discounts` com os históricos e os 6 triggers |
| `20261030010000_general_manager` | Adiciona `isGeneralManager` (padrão `false`) em `tb_memberships` (e no histórico): gerente geral da empresa |
| `20261103000000_product_categories_and_pack_name` | Cria `tb_product_categories`, `th_product_category_history` e os 2 triggers; adiciona `categoryId` e `packName` em `tb_products` (e no histórico); dá a lista sugerida de categorias às companies que já existem (`modifiedEndpoint = 'migration:product_categories'`) |
| `20261103010000_pack_price` | Adiciona `packPrice` em `tb_store_products`, `tb_sale_items` e `tb_command_items` (e nos históricos): preço próprio da embalagem |
| `20261109000000_bottle_purchase` | Compra do casco: valor `CUSTOMER_PURCHASE` em `BottleMovementType`, `price` em `tb_bottle_types`, `bottlesTotal` em `tb_sales` e `unitPrice` em `tb_bottle_movements` (e nos históricos) |
| `20261118000000_notification_polls` | Enquete nas notificações: valor `POLL` em `NotificationType`, `pollEndsAt` e `pollMultiple` em `tb_notifications` (e no histórico), `tb_notification_poll_options` e `tb_notification_poll_votes` com os históricos e os 4 triggers |
| `20261122000000_sale_channels` | Origem da venda: cria `tb_sale_channels`, `th_sale_channel_history` e os 2 triggers; adiciona `channelId` em `tb_sales` (e no histórico); dá a lista padrão às companies que já existem, com Balcão como padrão (`modifiedEndpoint = 'migration:sale_channels'`). As vendas antigas ficam sem origem |
| `20261122010000_subscription_exempt` | Conta isenta de mensalidade: valor `EXEMPT` em `SubscriptionStatus` e `exemptUntil`/`exemptReason` em `tb_organizations` (e no histórico) |
| `20261124000000_store_bottle_price` | Adiciona `price` (preço próprio do casco na loja; null = o da empresa) em `tb_store_bottle_types` (e no histórico) |
| `20261124100000_suppliers` | Fornecedores, o mínimo: cria `tb_suppliers`, `th_supplier_history` e os 2 triggers; adiciona `supplierId` em `tb_bottle_movements` (e no histórico) |
| `20261127000000_plan_store_employee_limits` | Planos por lojas e funcionários: troca `maxCompanies`/`maxStoresPerCompany` por `maxStores`/`maxEmployees` em `tb_plans` (e no histórico); o antigo limite de lojas por empresa vira `maxStores` (no histórico também, por ser a mesma coluna renomeada). Os valores novos vêm do seed |
| `20261127100000_plan_purchases` | Comprar o plano: `purchasePriceInCents` em `tb_plans` (e no histórico), enum `PlanPurchaseStatus` e `tb_plan_purchases`/`th_plan_purchase_history` com os 2 triggers. Os preços únicos vêm do seed |
| `20261127200000_plan_commissions` | Comissão fixa por plano: `subscriptionCommissionInCents` e `purchaseCommissionInCents` em `tb_plans` (e no histórico, nulos nas linhas antigas), preenchidos com meia mensalidade; `confirmedPurchaseId` em `tb_referrals` (e no histórico); sai `commissionPercent` de `tb_sales_representatives` (e do histórico). Aprovada pelo usuário |
| `20261127210000_representative_portal` | Portal do representante: `userId` (único, FK para `tb_users`, `Restrict`) e `pixKeyChangedAt` em `tb_sales_representatives` (e no histórico). Aprovada pelo usuário |
| `20261202000000_employees_expenses` | Funcionários, despesas e diárias: enums `EmployeePayType` e `ExpenseKind`; cria `tb_employees`, `tb_expenses`, `tb_expense_values` e `tb_daily_payments`, os históricos e os 8 triggers. Nenhuma coluna existente muda. Aprovada pelo usuário |
| `20261202100000_organization_discovery` | Como conheceu o sistema: `discoverySource` e `discoveryDetail` em `tb_organizations` (e no histórico), nulos nas contas antigas. Aprovada pelo usuário |
| `20261214100000_user_must_change_password` | `mustChangePassword` (padrão `false`) em `tb_users` (e no histórico): a plataforma redefiniu a senha e a pessoa precisa criar uma nova ao entrar. Aprovada pelo usuário |
| `20261218100000_plan_purchase_terms` | `termsAcceptedAt` e `termsVersion` em `tb_plan_purchases` (e no histórico): o pedido de compra do sistema grava o aceite dos termos. Aprovada pelo usuário (2026-12-18) |
| `20261218200000_stock_transfers` | Transferência entre lojas e movimentações de estoque: enum `StockMovementType`, valores `TRANSFER_OUT`/`TRANSFER_IN` em `BottleMovementType`, `tb_stock_transfers` e `tb_stock_movements` com os históricos e os 4 triggers, `transferId` em `tb_bottle_movements` e `cnpj`, `phone`, `contactName` e `notes` em `tb_suppliers` (e nos históricos). Aprovada pelo usuário (2026-12-18) |
| `20261222000000_low_stock_alerts` | Estoque baixo: `lowStockThreshold` (padrão 20) em `tb_stores`, `minStock` e `lowStockNotifiedAt` em `tb_store_products` e `lowStockEmail` em `tb_memberships` (e nos históricos). Aprovada pelo usuário (2026-12-22) |
| `20261222100000_quotes` | Orçamentos: enum `QuoteStatus`, `tb_quotes` e `tb_quote_items` com os históricos e os 4 triggers, e `quoteId` em `tb_sales` (e no histórico). Aprovada pelo usuário (2026-12-22) |

Em produção, as pendentes são aplicadas pela pipeline de deploy com
`npx prisma migrate deploy`, antes de subir a nova versão (a imagem Docker não roda
migrations). A pipeline ainda não existe.

### Comandos

```bash
cd backend
npx prisma migrate dev --name <descricao>   # cria e aplica uma migration (dev)
npx prisma migrate deploy                   # aplica as pendentes (produção/Docker)
npx prisma migrate status                   # confere se o banco está em dia
npx prisma migrate reset                    # APAGA o banco e recria (só dev)
```

Banco local de desenvolvimento: container `banco_saas_distribuidora`, porta `5437`, `DATABASE_URL` no `backend/.env`.

### Adicionar uma coluna em tabela existente

1. Adicione a coluna no modelo `tb_` do `schema.prisma`.
2. Se ela deve ser auditada, adicione **a mesma coluna (nome e tipo)** no modelo `*History` correspondente. **Não é necessário alterar nenhuma função SQL.**
3. `npx prisma migrate dev --name <descricao>`.

Se você esquecer o passo 2, a coluna existe, mas as mudanças dela não geram versão (a função ignora o que não existe no histórico).

### Criar uma tabela nova

1. Modelo `tb_` com `modifierId`, `modifiedEndpoint`, `deletedAt` e relações com `onDelete: Restrict`.
2. Modelo `*History` com `historyId`, as colunas espelhadas, `modifierId`, `modifiedEndpoint`, `deletedAt`, `historyStart`, `historyEnd` e o índice `(id, historyEnd)`. Copie um existente.
3. Gere a migration com `migrate dev --create-only` e acrescente, no `migration.sql`, os dois triggers (copie o bloco de uma tabela da migration `auditoria_triggers`):

```sql
CREATE TRIGGER tr_auditoria_tb_<x>
AFTER INSERT OR UPDATE ON "tb_<x>"
FOR EACH ROW EXECUTE FUNCTION fc_auditoria('th_<x>_history', 'id');

CREATE TRIGGER tr_bloqueia_delete_tb_<x>
BEFORE DELETE ON "tb_<x>"
FOR EACH ROW EXECUTE FUNCTION fc_bloqueia_delete();
```

   (Para PK composta, liste todas as colunas: `fc_auditoria('th_x_history', 'colA', 'colB')`.)
4. Aplique com `npx prisma migrate dev`.

Nunca crie função ou trigger direto no banco fora de uma migration, senão o ambiente de produção e o de desenvolvimento ficam diferentes.

### Cuidados

- **Seeds e testes não podem usar `deleteMany`**: o banco recusa. Para limpar, use `prisma migrate reset` ou `TRUNCATE ... CASCADE` (TRUNCATE não dispara o trigger de bloqueio).
- **Alterar uma coluna que já existe** (tipo ou nome) exige alterá-la também na `th_` correspondente na mesma migration; o `jsonb_populate_record` casa por nome.
- Valores em `Float` para dinheiro acumulam erro de arredondamento; a conversão para inteiro (centavos) ou `Decimal` é uma melhoria futura. Enquanto isso, a aplicação arredonda cada conta para centavos e atualiza o saldo de fiado por **comparação-e-troca** (o `UPDATE` só vale se o saldo ainda for o que foi lido), o que evita resíduos de ponto flutuante e perda de atualização concorrente.
- **Testes** rodam no banco `distribuidora_test` (mesmo servidor do `DATABASE_URL`), criado e migrado automaticamente pelo `globalSetup` do Jest. O banco de desenvolvimento nunca é tocado: os testes recusam rodar em outro banco.
