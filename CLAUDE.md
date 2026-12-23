# Minha Distribuidora Online

**Minha Distribuidora Online** é o nome do produto (decidido pelo usuário, 2026-11-02; no código: `Brand` no frontend e `APP_NAME` nos e-mails). SaaS multi-tenant para distribuidoras de bebidas: PDV, estoque, caixa, comandas,
vasilhames e fiado. Hierarquia: `Organization` (cobrança) → `Company` (distribuidora)
→ `Store` (loja). O acesso é por papel em cada loja (`OWNER` > `MANAGER` > `EMPLOYEE`;
não existe `ADMIN`), mais o **gerente geral** da empresa (`Membership.isGeneralManager`, ver abaixo).

- `backend/`: NestJS 11 + Prisma 7 (`@prisma/adapter-pg`) + PostgreSQL 16.
- `frontend/`: **Next.js (App Router) + React + TypeScript (strict) + Tailwind CSS +
  shadcn/ui** (decisão do usuário). Substituiu o legado em Vite, que só existe no git.

## Leia antes de mexer

| Documento | Quando |
|---|---|
| [docs/BANCO_DE_DADOS.md](docs/BANCO_DE_DADOS.md) | Qualquer coisa que toque o banco: tabelas, relações, auditoria, soft delete, migrations |
| [plano_implementacao_backend.md](plano_implementacao_backend.md) | Implementação do backend: fases, regras gerais e **paradas obrigatórias (P1–P10)** em que é preciso perguntar ao usuário |
| [plano_implementacao_frontend.md](plano_implementacao_frontend.md) | Implementação do frontend |
| [docs/API.md](docs/API.md) | Lista das rotas do backend e quem pode chamar cada uma (**gerada**: rode `npm run docs:api` em `backend/` ao mudar rotas ou permissões; não edite à mão) |
| [backend/prisma/schema.prisma](backend/prisma/schema.prisma) | Fonte da verdade do modelo de dados |

`GUIA_IMPLEMENTACAO_AUDITORIA.md` descreve **outro projeto**. Não siga o
`AuditInterceptor` dele (aqui o interceptor só abre o contexto de auditoria; quem grava
os campos é a extensão do Prisma).

## Estado atual

- O banco e o schema estão no modelo novo (multi-tenant, auditoria, cobrança com Asaas,
  refresh tokens).
- **Backend implementado** (`plano_implementacao_backend.md`, status e relatório nele):
  fundação, autenticação, empresas/lojas/membros, catálogo, vasilhames, clientes/fiado,
  caixa, vendas, comandas, dashboard, auditoria, plataforma e notificações, com 415
  testes (contados em 2026-10-28; os últimos pedidos têm testes escritos, mas a suíte não foi
  rodada de novo). **Só a cobrança com Asaas (Fase 10) não foi feita**, por decisão do usuário:
  hoje o status da assinatura é ajustado manualmente por `PATCH /api/platform/organizations/:id`.
  **Antes de começar a Fase 10 ou de cobrar de verdade**, repasse com o usuário a lista
  "Antes de cobrar de verdade: configurações financeiras" no topo de `docs/a_fazer.md` (CNPJ,
  conta e variáveis do Asaas, nota fiscal, taxas, termos da compra; pedido do usuário, 2026-11-30).
- **Frontend em Next.js implementado** (`plano_implementacao_frontend.md`, relatório nele):
  login/cadastro, seleção de empresa e loja, PDV, caixa, comandas, vendas, estoque, produtos,
  vasilhames, clientes/fiado, painéis, histórico de alterações, equipe, lojas, assinatura
  (aviso e somente leitura), área da plataforma (`/plataforma`) e Central de Dúvidas, com 121
  testes unitários e 48 de ponta a ponta (contados em 2026-11-03; os de ponta a ponta não foram
  todos rodados de novo). **Falta** só a tela de pagamento da assinatura
  (depende do Asaas, Fase 10 do backend). As regras de negócio do sistema antigo ficam no git
  (`git show a4ff703:<arquivo>`).

## Regras que nunca podem ser quebradas

**Banco**
- Toda tabela de negócio `tb_*` tem um histórico `th_*_history` gravado **só por
  trigger** (`fc_auditoria`). Nunca escrever em `th_*`.
- Toda escrita em `tb_*` precisa de `modifierId` (usuário) e `modifiedEndpoint` (rota).
  Sem isso, o histórico atribui a mudança ao autor anterior. **Isso já é automático:** um
  interceptor global (`AuditContextInterceptor`) guarda usuário e rota no `AuditContext` e
  a extensão do Prisma grava os campos; sem contexto, a escrita falha. **Não passe esses
  campos à mão** e não use escrita aninhada (`create: {...}` dentro de outro create): a
  extensão recusa, porque o filho ficaria sem autor. Jobs e seed usam
  `AuditContext.runAsSystem` (`modifierId = 'system'`).
- **Soft delete obrigatório:** o banco recusa `DELETE`. Excluir =
  `deletedAt = now()`. Consultas filtram `deletedAt: null`. Os únicos são globais:
  reative o registro em vez de recriar.
- **Excluído tem que ser visível e reativável pela tela (decidido pelo usuário, 2026-10-30):** é
  para isso que existe o soft delete. Hoje: produtos e clientes ("Mostrar só os excluídos",
  gerente/dono), lojas ("Mostrar as lojas excluídas") e equipe ("Mostrar quem foi removido",
  devolve os mesmos acessos), ambos só o dono, e planos na `/plataforma`; o detalhe da
  organização na plataforma mostra lojas excluídas e pessoas removidas. Exclusão nova: dê também
  a listagem (`withDeleted`) e o `restore`.
- Sem `onDelete: Cascade`; as relações usam `Restrict`.
- `StoreBottleType.stock` e os saldos de cliente (`CustomerStoreBalance.balance`,
  `CustomerStoreBottleBalance.balance`) **não têm histórico**: só mudam junto com o
  registro da movimentação (`BottleMovement`, `Sale` fiado,
  `CustomerPaymentAllocation`). Alterar só pelos helpers `src/bottles/bottle-ledger.ts` e
  `src/customers/customer-ledger.ts`.
- **Devolução de vasilhame só na mesma loja da dívida** (decisão do usuário): o schema não
  consegue registrar devolução entre lojas (`BottleMovement` tem um só `storeId`), então
  devolver na loja B uma dívida da loja A é recusado com 409. Mudar isso exige mudar o
  schema (pedir aprovação). Veja `docs/BANCO_DE_DADOS.md` §3.3.
- Dinheiro é `Float`: arredondar toda conta para centavos (`roundMoney`).
- **Mudança de schema exige aprovação do usuário.** Coluna nova vai também no
  `*History`; tabela nova ganha os dois triggers. Sempre por migration, nunca SQL
  manual. Detalhes em `docs/BANCO_DE_DADOS.md` §7.

**Gerente geral (decidido pelo usuário, 2026-10-30)**
- Papel da **empresa**, não da loja: `Membership.isGeneralManager`. Hierarquia: dono > gerente geral
  > gerente > atendente. Só o dono marca e desmarca (`PUT .../members/:membershipId/general-manager`,
  tela Equipe › "Tornar gerente geral"); dono não pode ser marcado.
- O acesso fica nas linhas de `MembershipStore` como o de todo mundo: o gerente geral é **MANAGER em
  todas as lojas ativas**, e as lojas criadas ou reativadas depois já entram para ele
  (`src/account/general-manager.ts`). O papel dele numa loja não muda nem é revogado enquanto for
  gerente geral (409: desmarque antes). Desmarcar não tira acessos.
- Pode o que o dono pode, **menos**: dados da empresa, assinatura/plano, nova empresa, criar/excluir/
  reativar loja, ver e reativar removidos da equipe e mexer em donos ou outro gerente geral (403) ou
  dar o papel de dono (403). Rotas "dono ou gerente geral" usam `@CompanyAdmin()` (painel e histórico
  da empresa, editar loja, equipe); o que ele não pode dentro da equipe o `MembershipsService` confere.
  No frontend: `isCompanyAdmin` no `useAccess()` e `RequireCompanyAdmin(Page)`.

**Papel de dono e responsável pela assinatura (decidido pelo usuário, 2026-11-13)**
- Não existe "dono só de uma loja": OWNER em qualquer loja é dono da **empresa inteira**. Por isso a
  tela Equipe pede confirmação ao escolher Dono numa loja e mostra um aviso no convite (`OWNER_WARNING`
  em `team-view.tsx`).
- O **responsável pela assinatura** (`Organization.ownerUserId`) é protegido: ninguém além dele mesmo
  muda o papel, revoga loja, remove, marca como gerente geral ou reconvida (403,
  `assertNotBillingOwner` no `MembershipsService`), nem outro dono. A lista da equipe traz
  `isBillingOwner` e a tela mostra o selo "Responsável pela assinatura" sem os controles.

**Multi-tenancy**
- Os ids da company/loja vêm na rota (`/companies/:companyId/...`,
  `/stores/:storeId/...`). Toda consulta é filtrada pelo tenant; ids recebidos no body
  também são validados. Recurso de outro tenant → 404.
- Em rotas de company, ids de recursos aninhados **não** podem se chamar `storeId` nem
  `companyId` (nomes reservados ao `TenantGuard`): use `:id`, `:targetStoreId` etc.

**Sessão (decidido pelo usuário)**
- **Access token** JWT de 15 min + **refresh token com rotação** (opaco, só o hash fica em
  `tb_refresh_tokens`, validade de 30 dias). Cada renovação devolve um par novo e invalida o
  refresh token usado; reutilizar um já usado derruba a sessão inteira. Troca de senha e
  logout geral revogam tudo. O guard confere a cada requisição se o usuário está ativo.
  Detalhes em `docs/BANCO_DE_DADOS.md` §3.1.1.
- Rate limit em memória (`@nestjs/throttler`); **sem Redis e sem cache** por enquanto. A chave é o
  usuário logado ou o IP; o frontend chama a API por um BFF e repassa o IP em `X-Forwarded-For`,
  por isso o backend confia nesse cabeçalho **só** de proxies de loopback/rede privada
  (`trust proxy` em `app.setup.ts`).

**Assinatura (decidido pelo usuário)**
- Trial de **14 dias**; carência de **5 dias** após a mensalidade vencer.
- Inadimplência ou trial vencido **nunca bloqueia o sistema inteiro**: vira **somente
  leitura**. Continuam liberados consultar tudo, **fechar o caixa já aberto** e
  **pagar a assinatura**. Todo o resto fica bloqueado, **inclusive receber pagamento
  de fiado**, até a assinatura ser paga.
- Gateway: **Asaas** (cartão recorrente + Pix Automático). O número do cartão nunca
  passa pela nossa API nem pelo nosso frontend.
- **Planos limitados por lojas e funcionários (decidido pelo usuário, 2026-11-27; substitui o limite
  por empresas):** `Plan.maxStores` e `Plan.maxEmployees`. Trial R$ 0 (3 lojas, 30 funcionários; só
  para o período de teste), Essencial R$ 99 (1 loja, 7), Básico R$ 179 (2 lojas, 15), Avançado R$ 249
  (3 lojas, 25), Profissional R$ 499 (10 lojas, 60) e Rede R$ 999 (30 lojas, 200; **nenhum plano
  ilimitado**, decidido pelo usuário: arriscado demais). Ficam no `db:seed:demo` (`syncPlans`, roda sempre e
  atualiza pelo nome) e se editam em Plataforma › Planos.
- **1 empresa (CNPJ) por assinatura** (decidido pelo usuário, 2026-11-27): não existe mais "Nova
  empresa"; outro CNPJ precisa de outra conta. Isso também impede comerciantes diferentes de
  dividirem uma assinatura (os Termos de Uso proíbem). As lojas são da mesma empresa.
- **Quem conta como funcionário:** toda pessoa da Equipe: com acesso à empresa (atendente, gerente, gerente
  geral e outros donos), **inclusive convidado que ainda não entrou**, e **sem acesso ao sistema**
  (`Employee`; decidido pelo usuário, 2026-12-02); o **responsável pela
  assinatura não conta** e removido não conta. Convidar ou reativar alguém além do limite → 409;
  criar ou reativar loja além do limite → 409. A conta é da organização inteira
  (`src/account/plan-limits.ts`).
- **O dono troca de plano sozinho** (`PATCH /organizations/:id/plan`, só o responsável pela
  assinatura; tela Assinatura › Planos): upgrade e downgrade valem **na hora**, o valor novo vale
  na próxima cobrança, e a situação da assinatura não muda. Downgrade que não cabe (mais empresas,
  ou uma empresa com mais lojas, que o plano novo) → 409. Plano gratuito (`priceInCents = 0`, o
  Trial) não pode ser escolhido na troca. Liberado em somente leitura. A plataforma continua
  podendo pôr qualquer plano (ajuste manual, sem essa conferência).

**Conta isenta de mensalidade (decidido pelo usuário, 2026-11-22)**
- A plataforma pode pôr uma organização na situação **Isenta** (`SubscriptionStatus.EXEMPT`): parceira
  ou que pagou um **valor único** (vendido pelo WhatsApp do suporte; a página de apresentação avisa).
  Acesso completo, sem cobrança, com o **plano que a plataforma escolheu** (os limites de empresas e
  lojas continuam valendo). Campos `exemptUntil` (data limite; **null = vitalícia**, checkbox na
  tela) e `exemptReason` (motivo, só a plataforma vê).
- Passou de `exemptUntil`: **somente leitura** (motivo `EXEMPTION_EXPIRED`), como o teste vencido, até
  assinar ou a plataforma mudar a situação.
- A isenta **não troca de plano sozinha** (só a plataforma) e pôr em Isenta **não confirma
  indicação** (a recompensa é pelo 1º pagamento; a compra do sistema confirma, ver abaixo).

**Comprar o sistema em vez de assinar (decidido pelo usuário, 2026-11-27)**
- Cada plano pode ter um **preço único** (`Plan.purchasePriceInCents`; null = não vendido): no seed,
  **36 mensalidades**; edita em Plataforma › Planos. A compra vale **para sempre**.
- Enquanto o Asaas não existe: o responsável pela assinatura pede a compra em Assinatura (pedido
  `PlanPurchase` com o valor, situação `PENDING`) e paga pelo WhatsApp; a plataforma confirma em
  Plataforma › Compras (`PAID`) e a conta vira **Isenta vitalícia** com o plano comprado. Um pedido
  novo cancela o que estava esperando; o dono pode cancelar o dele.
- **"Li e aceito" no pedido (decidido pelo usuário, 2026-12-18):** todo pedido de compra (inclusive o
  de subir de plano) exige `acceptTerms: true` (400 sem ele; caixa no diálogo, link para
  `/termos#compra`) e grava `PlanPurchase.termsAcceptedAt` e `termsVersion` (`TERMS_VERSION` em vigor),
  mostrados em Plataforma › Compras. Pedidos de antes ficam com null.
- **Subir de plano depois de comprar** paga só a **diferença pelos preços de hoje**: preço único do
  plano novo − preço único do plano comprado (só para plano mais caro; não existe descer nem
  reembolso). Isenta sem compra (parceira) não compra sozinha: fala com o suporte.
- **Mensalidades já pagas não abatem do preço único** (decidido pelo usuário, 2026-11-27): quem
  assinava e depois compra paga o preço cheio.
- A página de apresentação mostra os preços únicos e a regra da diferença.

**Indicação e descontos (decidido pelo usuário, 2026-10-30)**
- Dois jeitos de indicar: o **cliente** (o responsável pela assinatura, pelo código da organização,
  na tela "Indique e ganhe" do menu do usuário, `/indique`) e o **representante** (não usa o
  sistema; a plataforma o cadastra em Plataforma › Representantes com contato e chave Pix e pode
  liberar o **portal do representante**, ver abaixo). O código só é informado **no cadastro**
  (`referralCode`; o link `/cadastro?ref=` já preenche) e é único entre clientes e representantes.
- Quem se cadastra com qualquer código ganha **30% na 1ª mensalidade** depois do trial, e o cliente que
  indicou ganha o mesmo (**30% em 1 mensalidade** por indicação paga), **acumulando até 12
  mensalidades** (decidido pelo usuário, 2026-12-14; antes eram 20% por 2 meses para os dois, que
  continuam valendo para quem já tinha ganhado); o representante ganha uma comissão em
  dinheiro de **valor fixo por plano** (decidido pelo usuário, 2026-11-27; substitui o percentual por
  representante): `Plan.subscriptionCommissionInCents` quando o indicado assina e
  `Plan.purchaseCommissionInCents` quando ele compra o sistema, iguais para todos os representantes
  e editados em **Plataforma › Comissões** (começaram em meia mensalidade; R$ 0 = não paga). Os
  valores do desconto ficam em `backend/src/referrals/referral-rules.ts`. **Mudança decidida, ainda
  não feita** (2026-12-16, junto com o Asaas): a comissão da assinatura passa a ser as 3 primeiras
  mensalidades, paga em parcelas conforme o cliente paga e nunca acima do que ele pagou
  (`docs/a_fazer.md`, item 39).
- **A recompensa de quem indicou (desconto ou comissão) só vale quando o indicado paga pela 1ª
  vez**: a 1ª mensalidade ou a **compra do sistema** (decidido pelo usuário, 2026-11-27). Enquanto o
  Asaas não existe, "pagou" = a plataforma pôr a assinatura em `ACTIVE` ou confirmar a compra em
  Plataforma › Compras (`confirmReferral` em `referral-rewards.ts`, com a compra em
  `Referral.confirmedPurchaseId`); na Fase 10, o webhook do pagamento chama o mesmo e a cobrança
  aplica os descontos (`SubscriptionDiscount.monthsUsed`). **Uma comissão só por indicação:** quem
  assinou e depois compra, ou sobe de plano, não gera outra.
- O desconto aparece num selo ao lado do sino (`DiscountBadge`), só para o responsável pela
  assinatura. A plataforma vê tudo em Plataforma › Indicações (painel, lista com filtros, "Pix
  enviado" e cancelar indicação fraudulenta).

**Portal do representante (pedido do usuário, 2026-11-27)**
- O representante pode ter **login**: `SalesRepresentative.userId` (único). A plataforma libera em
  Plataforma › Representantes › coluna Portal › Convidar (`POST /platform/representatives/:id/portal`,
  só SUPERADMIN): e-mail novo vira conta com o link para criar a senha (7 dias); quem já tem conta
  (um dono de distribuidora, por exemplo) usa a mesma e recebe o login. "Tirar acesso" desliga a
  conta do representante (`userId = null`) sem apagá-la. Excluir o representante fecha o portal;
  reativar devolve. Com o portal, o e-mail do representante é o login (o `PATCH` não troca: 409).
- O portal (`/representante`; rotas `/representative`, `@RepresentativeOnly()` +
  `RepresentativeGuard`, que confere a cada requisição) mostra o código e o link para divulgar, os
  totais e as indicações. **Das distribuidoras indicadas, só o nome, a data do cadastro e a situação**
  (em teste até quando, pagou por assinatura ou compra e o plano, cancelada), com a comissão (a
  receber ou paga em). **Nunca CNPJ, contato, lojas nem vendas**, nem o motivo do cancelamento (LGPD;
  os Termos e a Política de Privacidade dizem isso).
- O próprio representante **troca a chave Pix** (`PUT /representative/pix-key`), **confirmando com a
  senha** (400 se errada), e recebe um e-mail de segurança com só o fim da chave nova. A troca grava
  `pixKeyChangedAt`: a plataforma vê "Trocada pelo representante em ..." por 30 dias em
  Representantes e no "Pix enviado" de Indicações; a plataforma editar a chave apaga a marca. Nome e
  telefone continuam só com a plataforma.
- Depois do login, quem é só representante cai direto no portal (`resolveHome`, `GET /me` traz
  `isRepresentative`); quem também tem loja acha o portal no menu do usuário. Seed: representante de
  demonstração `representante@exemplo.com` (código `RAFAEL-REP`), criado também num banco que já tem
  o seed e nunca em produção.

**Funcionários, despesas e lucro depois das despesas (decidido pelo usuário, 2026-12-02)**
- **Salários, contas da loja e o lucro depois das despesas são só do dono** (`@CompanyOwner()`, rotas
  de empresa com `:targetStoreId`): gerente geral e gerente não veem, nem o histórico (`ownerOnly` em
  `AUDITABLE`). O gerente lança só as **diárias** da loja dele (`@StoreRole(MANAGER)`); o gerente geral
  cadastra quem não tem acesso, sem ver salário. Atendente não vê nada.
- **Todo mundo que trabalha fica na Equipe**, com ou sem acesso ao sistema (`Employee`; faxineira,
  entregador). **Função não é papel:** `jobTitle` é texto livre; `Role` continua só para acesso. Quem
  não tem acesso **conta no limite de funcionários do plano** (`plan-limits.ts`). "Dar acesso" convida
  mantendo o mesmo cadastro (`InviteMemberDto.employeeId`).
- **O valor repete até mudar** (`ExpenseValue.month` = a partir de quando; 0 = encerrou; "só neste mês"
  não muda os outros) e a tela diz de que mês ele vem. Mudar hoje não altera os meses passados.
  Encargo em R$ ou **% do salário** (acompanha o salário). Não é folha de pagamento.
- **Salário e custos numa tela só (pedido do usuário, 2026-12-09):** o salário e tudo o que repete todo
  mês (FGTS, 13º, férias, VT, VR...) ficam em "Custos fixos (todo mês)", com um Salvar só
  (`PUT /companies/:companyId/employees/:id/costs`, numa transação; regras da tela em
  `lib/fixed-costs.ts`). À parte ficam os **pagamentos só deste mês** (13º pago, bônus, horas extras:
  `ExpenseLine.oneOff`, que não valia no mês anterior e volta a 0 no seguinte).
- **Vales e empréstimos (decidido pelo usuário, 2026-12-09):** `EmployeeAdvance` (tipos Vale, Empréstimo,
  Descontado no salário, Devolveu em dinheiro). **Não é despesa** (não entra no resultado): o saldo
  devedor = vales + empréstimos − descontos − devoluções, somado em todas as lojas, nunca negativo (baixa
  maior que a dívida → 409; cancelar vale já descontado → 409). **Dono e gerente lançam**, na loja
  (`/stores/:storeId/advances`, `@StoreRole(MANAGER)`; Menu › Diárias e vales do gerente, Despesas do
  dono); o dono também na tela Salário e custos (`GET /companies/:id/employees/:id/advances`). A
  devolução é **anotada à mão** (sem parcelas automáticas; não mexe no salário anotado). Dinheiro da
  gaveta lança sangria/entrada sem o nome da pessoa ("Vale de funcionário"). Regras em
  `src/expenses/advance-rules.ts`.
- **Uma loja só: pesa nela; mais de uma: custo da empresa** (não pesa em nenhuma loja). A loja fica
  gravada em cada valor; toda mudança de acesso chama `syncEmployeePlacements` na mesma transação
  (`src/expenses/employee-costs.ts`). Quem saiu conta até o mês da saída.
- O resultado **desconta o mês inteiro** mesmo em andamento ("Faltam R$ X para cobrir as despesas") e
  parte do lucro **recebido** (`ResultsService`, `expense-rules.ts`). Aparece em Menu › Despesas (loja),
  no Início da loja e no Painel da empresa, com a linha "Custos da empresa".
- **Diária** (`DailyPayment`): pesa na loja em que a pessoa trabalhou no dia, mesmo quem trabalha em
  várias. "Paguei com dinheiro do caixa" lança a sangria junto (sem o nome da pessoa, porque o atendente
  vê o caixa); cancelar devolve e reativar tira de novo. O gerente só altera diarista sem acesso e da
  loja dele. Detalhes em `docs/BANCO_DE_DADOS.md` §3.9.

**Administradores da plataforma (decidido pelo usuário, 2026-12-02)**
- Plataforma › Administradores (`/platform/admins`). Dar acesso, trocar o papel ou tirar o acesso exige
  **PIN + código por e-mail**: o PIN é um só, em `PLATFORM_ADMIN_PIN` no `.env` (6 a 12 números, que **só
  o usuário sabe**; sem ele a tela não deixa mudar nada), e o código de 6 números vai para o e-mail de
  quem pede, vale **10 minutos**, uma vez e só para aquela mudança (guardada no backend; a confirmação
  executa exatamente ela, conferindo as regras de novo). `AdminConfirmations`, em memória.
- Limites por administrador, além do throttler: 5 PINs errados travam 15 min e avisam todos por e-mail,
  5 erros cancelam o código, 5 códigos por hora. O DTO usa `adminEmail`, **nunca `email`** (o throttler
  põe `body.email` na chave, e trocar o e-mail escaparia do limite).
- **Conta principal protegida:** quem é `SUPERADMIN` há mais tempo, pelo histórico (não pela idade da
  conta). Ninguém troca o papel nem tira o acesso dela, e ninguém muda o próprio acesso. Cada mudança
  avisa todos os administradores. `setUserActive` recusa quem tem `platformRole` (409): senão seria um
  jeito de tirar um administrador sem o PIN.
- **Primeiro administrador:** `npm run db:seed` (`createFirstAdmin`, `src/platform/first-admin.ts`) cria só
  ele, com `PLATFORM_ADMIN_NAME`/`_EMAIL`/`_PASSWORD` do `.env` (senha **temporária**, o usuário troca em
  Minha conta; sem ela, mostra o link para criar), nunca com senha padrão no código, e só
  enquanto não existe nenhum. Serve para produção. Demonstração é `db:seed:demo`, **nunca em produção**.
- **Painel** (`/plataforma/painel`, a primeira tela; `GET /platform/analytics`): situação, estado e
  cidade (cada distribuidora conta uma vez, pela loja mais antiga com endereço), conversão, receita
  estimada, compras, origem, como conheceram, ranking de representantes e uso. O **suporte** recebe tudo menos dinheiro e
  comissões (o backend nem manda). Da distribuidora, só dados da conta, a **última venda e quantas em 30
  dias**: nunca valores, lucro nem clientes (Política de Privacidade). Contas em `analytics-rules.ts`.
  **Filtro por mês e intervalo** (decidido pelo usuário, 2026-12-02; `from`/`to`, sem filtro = tudo):
  situação, lugar, plano, origem, como conheceram e uso são das distribuidoras **cadastradas no período**;
  primeiros pagamentos, compras, cancelamentos e vendas dos representantes contam pela **data em que
  aconteceram**. Até 62 dias, gráfico por dia (`analytics-period.ts`).
  **Imprimir relatório** (pedido do usuário, 2026-12-22): botão ao lado do período, página A4 com os mesmos
  números e o período escolhido (`platformReportHtml` em `lib/platform-report.ts`, peças comuns com o relatório
  da empresa em `lib/report-html.ts`). Só o que a API mandou: no suporte, sem dinheiro. Só frontend.

**Comprovante não fiscal (pedido do usuário, 2026-12-02)**
- Da venda, do pagamento de fiado e do fechamento de caixa, impresso ou por WhatsApp. É **só frontend**
  (a API não mudou): `lib/receipt.ts` monta as linhas e gera a página do cupom (`receiptHtml`, todo texto
  por `escapeHtml`) e o texto do WhatsApp; `lib/print.ts` imprime num quadro escondido pelo navegador.
  Sempre com "NÃO É DOCUMENTO FISCAL" e **nunca** custo nem lucro.
- Troco e "Ainda deve" só na hora (não ficam gravados); "Ainda deve" só para quem vê a dívida total. Fiado
  sai com linha de assinatura; venda cancelada sai marcada.
- Preferências (bobina 80/58 mm, imprimir sozinho, página do tamanho do cupom) ficam no `localStorage`:
  a impressora é de cada computador. Imprimir sozinho: PDV e fechamento de comanda (`?nova=1` na tela da
  venda, tirado do endereço depois). Sem janela: Chrome com `--kiosk-printing` (artigo
  `vendas-comprovante`). **Ainda não testado numa impressora de verdade.**

**Código**
- Bodies tipados com classe DTO (class-validator), nunca `any` ou `Dto & {...}` (isso
  desliga a validação). Nunca retornar `passwordHash`. Preços sempre lidos do banco.
- **Atendente (EMPLOYEE) nunca recebe custo nem lucro:** o `HideCostInterceptor` global tira
  `costPrice`, `totalCost`, `totalProfit` e `profit` de toda resposta de rota de loja/empresa
  quando o papel é menor que MANAGER. Campo novo de custo ou lucro: use um desses nomes (ou
  inclua o nome novo em `COST_KEYS`).

**Fiado: limite de crédito (decidido pelo usuário)**
- `Customer.creditLimit` (null = sem limite) vale contra a dívida **somada em todas as lojas**.
  Só gerente e dono definem (403 para o atendente). Na venda fiada (PDV e fechamento de
  comanda), acima do limite o atendente é barrado (403) e gerente/dono só passam com
  `allowOverCreditLimit: true` (sem isso, 409). A conferência é `assertCreditLimit`
  (`src/customers/credit-limit.ts`), dentro da transação da venda.
- **Autorização do gerente no balcão (decidido pelo usuário):** o atendente não sai da conta. O
  gerente/dono digita e-mail e senha na tela do atendente e a venda vai com `managerApproval`
  (`src/customers/manager-approval.ts`): confere a senha e o papel ≥ MANAGER **nesta loja**, e a
  venda passa como confirmada. As credenciais nunca são gravadas (sem `<form>`, sem autocompletar);
  5 senhas erradas por e-mail travam 15 min (em memória). A venda que passou do limite grava quem
  autorizou em `Sale.creditApprovedById` (o próprio vendedor quando gerente/dono confirma; null =
  não passou), mostrado no detalhe da venda.

**Troco no recebimento de fiado (decidido pelo usuário, 2026-11-13)**
- Em dinheiro, a tela tem "Valor a abater" e "Valor entregue pelo cliente" (opcional): o troco é a
  diferença (entregou 200, abate 180: troco 20). Se o valor a abater passar da dívida total (modo
  Automático), quita a dívida e o resto também vira troco. Só o abatido vai à API e entra no caixa
  (`splitCashPayment` em `clientes/[customerId]/pay-change.ts`). A API continua recusando
  pagamento maior que a dívida (não existe saldo a favor). PIX e cartão não têm troco.

**Fiado no painel (decidido pelo usuário; lucro revisto em 2026-11-13)**
- **Faturamento** conta tudo o que foi vendido, inclusive o fiado (competência), mas **separado sem
  esconder**: cada período traz `fiado` (quanto do faturamento foi no fiado) e `fiadoReceived`
  (pagamentos de fiado recebidos na loja no período). Venda cancelada não conta.
- **Lucro** conta só o que virou dinheiro: o da venda à vista entra no dia da venda; o da venda fiada
  entra quando o cliente **paga**, proporcional ao valor pago (pagamento alocado à venda × lucro ÷
  total da venda). O pagamento não é ligado à venda, então quita primeiro a venda fiada mais antiga
  do cliente na loja (`src/dashboard/fiado-profit.ts`). O lucro do fiado ainda não pago aparece à
  parte (`pendingFiadoProfit`). Vale para os cards, a tabela por loja e o gráfico; a tabela por
  categoria segue com o lucro **vendido** ("Lucro vendido").

**Relatórios do Painel da empresa: período e lojas (decidido pelo usuário, 2026-12-22)**
- `GET /companies/:companyId/dashboard` aceita `from`/`to` (dias, inclusive; sem eles, do dia 1º do mês
  até hoje) e `storeIds` (lista separada por vírgula; sem ela, todas; loja de outra empresa ou excluída
  → 404). A resposta traz `range` e `period` (e `byStore[].period`): o gráfico, os mais vendidos, as
  categorias e as origens seguem o período; até 62 dias, o gráfico é por dia, acima disso por mês
  (`analyticsPeriod`). Hoje, 7 dias e mês continuam vindo; o painel da loja não mudou. Fiado em aberto e
  estoque baixo seguem só as lojas.
- **Lucro bruto e lucro líquido:** bruto = lucro das vendas dos produtos (o recebido, sem os cascos e sem
  despesas); líquido = bruto − contas, funcionários e diárias. O `GET .../result` da empresa aceita
  `from`/`to` em **meses** (as despesas são por mês; até 24, `MAX_RESULT_MONTHS`) e `storeIds`, e
  devolve `from`, `to` e `storesFiltered`. Com só algumas lojas, os **custos da empresa** (quem trabalha
  em mais de uma loja) **ficam de fora**. Só o dono vê; o filtro de lojas e o período das vendas valem
  também para o gerente geral.
- **Um filtro só no topo** (pedido do usuário, 2026-12-22): Lojas (`StoreFilter`), datas **De/Até sempre
  à vista** e atalhos de um clique (Hoje, 7 dias, 30 dias, Este mês, Mês passado, Este ano). Vale para a
  tela inteira: as vendas seguem os dias; o lucro bruto e líquido usa os **meses inteiros** desses dias
  (a tela avisa quando os dias não cobrem os meses). Tela em `company-home.tsx`, regras em
  `lib/report-period.ts`.
- **Imprimir relatório** (pedido do usuário, 2026-12-22): página A4 com o mesmo filtro (`companyReportHtml`
  em `lib/company-report.ts`, todo texto por `escapeHtml`; `printHtml` em `lib/print.ts`), com vendas,
  lucro bruto e líquido (só para o dono), por loja, origens, categorias e mais vendidos, e "NÃO É
  DOCUMENTO FISCAL". Só frontend (a API não mudou). A caixa "Imprimir com o lucro bruto e o lucro líquido"
  (marcada por padrão; pedido do usuário, 2026-12-22) desmarcada tira **todo** valor de lucro do papel
  (quadro bruto/líquido, lucro recebido e lucro vendido): `showProfit: false`.

**Venda antiga lançada depois (decidido pelo usuário)**
- `POST /stores/:storeId/sales/late` (só MANAGER ou mais): venda que aconteceu sem o sistema
  (internet caiu). `createdAt` = quando aconteceu (sem limite para trás, nunca no futuro);
  `registeredAt` = quando foi lançada (`null` nas vendas normais). Estoque baixa agora; à vista,
  o dinheiro entra no **caixa aberto agora** e o resumo do caixa conta a venda pelo
  `registeredAt`; fiado e limite de crédito valem igual. Tela: item "Lançar venda antiga" do menu, abaixo de Histórico de vendas (`/loja/[storeId]/lancar-venda-antiga`, decidido pelo usuário)
  (o PDV em modo `late`).

**Orçamentos (decidido pelo usuário, 2026-12-22)**
- Tabelas `Quote` e `QuoteItem` por loja (`/stores/:storeId/quotes`, `QuotesService`); **todos da loja**,
  inclusive o atendente, criam, alteram, recusam, reabrem e transformam em venda. Menu › Orçamentos (logo
  abaixo de Histórico de vendas e de Lançar venda antiga), `/loja/[storeId]/orcamentos`. Número
  sequencial por loja. Cliente cadastrado **opcional**; sem ele, nome e telefone de quem pediu. Não
  reserva nem baixa estoque (a tela só avisa quando passa do estoque de hoje). Sem exclusão: recusa-se.
- **Preço:** lido do banco ao salvar (o preço da embalagem fica gravado sempre). Validade padrão de **7
  dias** (`validUntil` = fim do dia no fuso da aplicação). Dentro da validade, a venda sai com os preços do
  orçamento para os produtos dele; **vencido, com os de hoje** (a tela avisa o que mudou). Alterar
  regrava os itens com os preços do dia.
- **Situações:** Aberto, **Vencido** (não é gravado: `OPEN` com `validUntil` no passado; filtro
  `EXPIRED`), Recusado (motivo opcional) e Virou venda. Recusado ou vencido volta a Aberto por "Reabrir",
  com validade nova e os mesmos preços; recusado precisa ser reaberto antes de alterar ou vender (409).
- **Virar venda:** "Transformar em venda" abre o PDV com `?orcamento=<id>` já preenchido (produtos,
  cliente e desconto; produto que saiu de venda fica de fora, com aviso) e a venda vai com
  `CreateSaleDto.quoteId`: `createInTx` trava o orçamento, confere que está Aberto (409 se já virou
  venda ou foi recusado), aplica os preços e grava `Sale.quoteId`, e o orçamento vira `CONVERTED`.
  `Sale.quoteId` **não é único**: cancelar a venda devolve o orçamento a Aberto, e ele pode virar outra.
  O detalhe da venda mostra "Veio do orçamento nº X".
- **Enviar ao cliente:** imprimir ou WhatsApp (`quoteReceipt` em `lib/receipt.ts`), com número,
  validade, "NÃO É DOCUMENTO FISCAL" e nunca custo. Regras da tela em `lib/quotes.ts`; histórico de
  alterações (`quotes` em `AUDITABLE`) para gerente e dono.

**Venda em lote (decidido pelo usuário)**
- Itens de venda e de comanda aceitam `packs` (fardos) além de `quantity` (unidades avulsas); o
  backend converte com o `packQuantity` do produto (`toUnits` em `src/sales/packs.ts`). Sem preço
  próprio (`StoreProduct.packPrice` null), o fardo vale preço da unidade × unidades do fardo.
  Estoque e vasilhames continuam em unidades; o item grava `quantity` (total), `packs`, `packSize`
  e `packPrice`, e toda conta de valor usa `itemTotalCents` (backend) ou `itemTotal` (frontend). Na tela, o botão
  "+ fardo (N)" (ou o nome da embalagem do produto, ver abaixo) no rodapé do cartão do produto na
  busca e os contadores da embalagem e de Unidades no carrinho.

**Compra do casco do vasilhame (decidido pelo usuário, 2026-11-09)**
- Na venda e no fechamento de comanda, dos vasilhames que saem o cliente pode **comprar o casco**
  (`bottlePurchases`): fica dele, sem dívida (`CUSTOMER_PURCHASE`); o resto é empréstimo, e os vazios
  trazidos são devolução. Preço **por tipo de vasilhame**: o da empresa (`BottleType.price`; null = não
  vende o casco), editado em Vasilhames › Tipos, e o **próprio da loja, opcional** (decidido pelo
  usuário, 2026-11-24: `StoreBottleType.price`, null = vale o da empresa), em Vasilhames › Estoque ›
  Preço nesta loja (`PUT /stores/:storeId/bottle-types/:id/price`); vale `loja ?? empresa`, os dois
  só gerente ou dono. Mudar o da empresa muda as lojas sem preço próprio. Fica gravado no
  movimento (`unitPrice`) e soma em `Sale.bottlesTotal`, dentro do `total`, **sem desconto**.
  Comprou todos os cascos ou trocou 1 por 1: não precisa de cliente. Painel e histórico de vendas
  mostram os cascos **à parte** (fora do faturamento e do lucro); o caixa recebe o dinheiro normal.
  Detalhes em `docs/BANCO_DE_DADOS.md` §3.3. Tela: `CheckoutDialog` (lógica em
  `components/app/pos/bottle-checkout.ts`).

**Fornecedores (decidido pelo usuário, 2026-11-24; cadastro completo em 2026-12-18)**
- Tabela `Supplier` por empresa: nome e, opcionais, `cnpj` (validado com `isValidCnpj`, grava sem
  máscara), `phone` (só dígitos), `contactName` e `notes` (Configurações › Fornecedores, diálogo
  "Novo fornecedor"/editar, com a consulta do CNPJ preenchendo nome e telefone; gerente ou dono
  criam, editam, excluem e reativam; todos listam). Campo ausente não mexe, texto vazio apaga. O
  fornecedor **não tem login nem papel**: o sistema só anota com quem a distribuidora trocou cascos.
- "Enviar ao fornecedor" e "Receber do fornecedor" aceitam `supplierId` **opcional** (o ajuste manual
  recusa, 400). A aba Vasilhames › Fornecedores mostra o **saldo de cascos** por fornecedor e tipo
  na loja (`GET /stores/:storeId/supplier-bottle-balances`: recebidos − enviados; positivo = a loja
  deve). O saldo não é gravado: sai das movimentações com fornecedor. O resto (entrada de
  mercadoria por nota, preço do casco do fornecedor, contas a pagar) ficou **adiado**
  (`docs/a_fazer.md`, "Ideias para depois"): não aumentar sem pedido do usuário.

**Transferência de estoque entre lojas e movimentações (decidido pelo usuário, 2026-12-18)**
- `POST /stores/:storeId/stock-transfers` (Estoque › "Transferir para outra loja",
  `/loja/[storeId]/estoque/transferir`): vários produtos (unidades e fardos) e cascos vazios de uma
  vez, para outra loja da mesma empresa. **Chega na hora** (sem "em trânsito" nem confirmação);
  chegou diferente, o destino faz um ajuste com motivo. Tudo numa transação: falta estoque de um
  produto ou de casco vazio → 409 e nada muda.
- **Quem transfere:** quem é **gerente ou mais nas duas lojas** (`MembershipStore`): dono e gerente
  geral entre quaisquer lojas, o gerente só entre as lojas em que é gerente (403). Atendente nunca.
  `GET .../stock-transfers/destinations` lista para onde a pessoa pode mandar.
- **Custo e preço no destino:** cada unidade leva o custo da origem e o custo do destino vira a
  **média ponderada** (`weightedCost` em `src/stock/stock-rules.ts`, estoque negativo conta como 0).
  O **preço de venda é o do destino**; produto que o destino não tinha entra com o preço, o preço
  da embalagem e o custo da origem, e produto excluído lá volta à venda com o preço que tinha.
- **Casco vai junto:** produto com vasilhame leva o casco cheio (o estoque de vasilhame conta as
  cheias), sem travar se o tipo ficar negativo, como na venda; os cascos vazios pedidos à parte não
  podem passar do estoque (409). Ficam em `BottleMovement` `TRANSFER_OUT`/`TRANSFER_IN` com
  `transferId`.
- **Movimentações do produto** (`StockMovement`, append-only, autor = `modifierId`): entrada, estoque
  inicial, ajuste **com o motivo** e transferência, cada uma com quantidade com sinal, estoque depois e
  custo. Venda e cancelamento **ainda não** entram (continuam no histórico de vendas). Telas: abas
  "Transferências" e "Movimentações" do Estoque e "Movimentações" no menu de cada produto, só gerente
  ou dono (`@StoreRole(MANAGER)` no `StockController`). Entrada ou ajuste nova de estoque: grave com
  `recordStockMovement` na mesma transação.

**Estoque baixo: mínimo e e-mail (decidido pelo usuário, 2026-12-18)**
- Um produto está **baixo** quando o estoque é **igual ou menor** que o mínimo dele
  (`StoreProduct.minStock`; null = vale o da loja) ou o da loja (`Store.lowStockThreshold`, padrão 20).
  A regra é uma só: `lowStockRows` em `src/stock/low-stock.service.ts` (SQL, porque compara duas
  colunas) e `lib/low-stock.ts` no frontend. Vale na aba Estoque baixo, no Início e no Painel (a
  antiga `LOW_STOCK_THRESHOLD` do `.env` saiu).
- **Quem muda:** o mínimo da loja, **só o dono e o gerente geral** (Configurações › Estoque baixo,
  `PUT /stores/:storeId/low-stock-settings/threshold`, 403 para o gerente); o mínimo do produto,
  gerente ou dono (Estoque › ⋮ › Estoque mínimo, `PATCH .../store-products/:id` com `minStock`).
- **O e-mail** sai **na hora** em que o produto fica baixo: depois (fora da transação) da venda, da
  venda antiga, do item lançado ou aumentado na comanda, do ajuste, da transferência (origem) e da
  mudança de mínimo, por `LowStockService.afterStockDecrease`, que nunca derruba a operação. Operação
  nova que baixa estoque: chame-o também. Os produtos da mesma loja vão **num e-mail só**, com estoque e
  mínimo (nunca custo), e cada produto avisa **uma vez** (`StoreProduct.lowStockNotifiedAt`, marcado com
  `updateMany` condicional para duas vendas juntas não mandarem dois).
- O job `low-stock` (a cada 5 min) limpa a marca dos produtos repostos acima do mínimo e avisa os baixos
  ainda não avisados: na primeira vez, todos os que já estavam baixos (um e-mail por loja).
- **Quem recebe** (`receivesLowStockEmail`): os donos, por padrão; o gerente e o gerente geral, só se
  ligarem; atendente nunca; removido ou conta desativada não. A chave é da pessoa na empresa
  (`Membership.lowStockEmail`, null = o padrão), em Configurações › Estoque baixo (`PUT
  .../low-stock-settings/email`), e vale nas lojas em que ela é dono ou gerente. **WhatsApp depois**,
  pelo n8n do usuário (`docs/a_fazer.md`, "Ideias para depois").

**Origem da venda (decidido pelo usuário, 2026-11-22)**
- Toda venda nova tem uma **origem** (`Sale.channelId` → `SaleChannel`): balcão, WhatsApp, iFood, Zé
  Delivery etc. A lista é **editável por empresa** (criar, renomear, excluir, reativar e escolher a
  padrão; gerente ou dono), como as categorias. Toda empresa nova começa com `DEFAULT_SALE_CHANNELS`
  (`src/sales/sale-channels.ts`), com **Balcão como padrão** (`isDefault`, uma por empresa; a padrão
  não pode ser excluída).
- **Tela Configurações (decidido pelo usuário, 2026-11-24):** item do menu da loja só para gerente e
  dono (`/loja/[storeId]/configuracoes`), com as listas da empresa que o gerente edita: Origens da
  venda, Categorias de produto (que mantêm o atalho em Produtos) e Fornecedores, mais o quadro Estoque baixo da loja. Configuração nova desse tipo
  entra nela, não num botão escondido em outra tela.
- **Obrigatória, com a padrão já marcada:** PDV e Lançar venda antiga escolhem a
  origem; sem `channelId`, o backend usa a padrão. **A comanda não pergunta** (decidido pelo usuário,
  2026-11-24: comanda é consumo no balcão): sem `channelId`, o fechamento usa a origem chamada
  "Balcão" e, se ela foi excluída ou renomeada, a padrão (`resolveCounterChannel`). Vendas de antes da mudança ficam sem origem ("Sem
  origem"). Excluir uma origem só a tira da escolha: as vendas antigas continuam com ela.
- Aparece no histórico de vendas (coluna, detalhe e filtro `channelId`, `none` = sem origem) e nos
  painéis da loja e da empresa (`byChannel`: vendas, faturamento, valor médio por venda e lucro vendido do mês).

**Enquete nas notificações (decidido pelo usuário, 2026-11-18)**
- A plataforma cria uma notificação do tipo **Enquete** (`POLL`) com 2 a 10 opções, **prazo para votar
  obrigatório** (`Notification.pollEndsAt`) e a escolha de aceitar **várias respostas**
  (`pollMultiple`, como no WhatsApp). Tabelas `NotificationPollOption` e `NotificationPollVote`.
- **Qualquer pessoa logada vota**, 1 voto por pessoa, e pode mudar o voto até o prazo
  (`PUT /me/notifications/:id/vote`, a lista enviada substitui o voto). Votar marca como lida.
- Quem votou vê o resultado **na hora**; quem não votou, **só depois do prazo**. A plataforma vê
  sempre, **só os totais** (a tela nunca mostra quem votou em quê). Regra em
  `src/notifications/poll.ts` (`buildPollView`).
- Com voto, as opções e o tipo de resposta não mudam mais (409); o prazo pode mudar. Enquete não vira
  outro tipo nem o contrário. A notificação não pode expirar antes do prazo.

**Outros produtos além de bebidas (decidido pelo usuário, 2026-11-03)**
- **Categorias:** tabela `ProductCategory`, editável por empresa (criar, renomear, excluir vazia,
  reativar: Configurações › Categorias de produto, com atalho em Produtos › Categorias; gerente ou dono). Toda empresa nova começa com a lista de
  `DEFAULT_PRODUCT_CATEGORIES` (`src/catalog/product-categories.ts`). Categoria é opcional no produto
  e filtra PDV, comandas, Estoque e Produtos (`categoryId`; `none` = sem categoria). O painel traz
  `byCategory` do mês, com o desconto da venda repartido entre os itens.
- **Embalagem:** `Product.packName` (null = "fardo") só muda o texto; a conta segue com
  `packQuantity`. Lista com opção livre (`PACK_NAME_SUGGESTIONS`). O item vendido não guarda esse
  nome: venda antiga mostra o nome atual do produto.
- **Preço e custo da embalagem (o cigarro vende picado e no maço):** a embalagem pode ter preço
  próprio por loja (`StoreProduct.packPrice`, copiado no item da venda e da comanda). Na tela, a
  unidade vazia é o preço da embalagem ÷ a quantidade, e o vendedor pode pôr outro preço (o picado
  costuma ser mais caro). O custo é digitado por embalagem e guardado por unidade com até 4 casas
  (`costPrice`, `roundUnitCost`); o total da venda segue em centavos. Regras da tela em
  `src/lib/pack-pricing.ts`, campos em `PriceFields`.
- **Sem venda por peso:** a quantidade é sempre inteira. Saco de gelo ou carvão de outro peso é outro
  produto.

**Endereço do cliente (decidido pelo usuário)**
- `Customer` tem endereço opcional em campos separados (`zipCode`, `street`, `number`,
  `complement`, `neighborhood`, `city`, `state`), como a loja. No create/update, campo ausente não
  mexe e texto vazio apaga. Na tela, o CEP completo busca rua, bairro, cidade e UF na **ViaCEP**
  pelo navegador (`src/lib/cep-lookup.ts`, hook `useCepAutofill`), só como sugestão; nunca troca o que
  foi digitado. Na edição, trocar o CEP substitui o endereço salvo (opção `initial`). Vale também no
  formulário de Lojas.

**Nome de pessoa (decidido pelo usuário)**
- O nome de **pessoa** (cadastro da conta, "Minha conta" e convite de equipe) só aceita letras
  (com acento), espaço, apóstrofo, hífen e ponto: **sem números**. Regra única em
  `backend/src/common/utils/person-name.ts` (DTOs `SignupDto`, `UpdateProfileDto`,
  `InviteMemberDto`) e `frontend/src/lib/format.ts` (`PersonNameInput` descarta o que não vale ao
  digitar ou colar). Nome de loja, empresa, produto e cliente **pode** ter número.

**Senha forte (decidido pelo usuário, 2026-12-14)**
- Toda senha **nova** precisa de no mínimo 8 caracteres (máximo 72, limite do bcrypt), **uma letra
  maiúscula, um número e um caractere especial** (qualquer coisa que não seja letra, número ou espaço).
  Vale no cadastro, no link do e-mail (criar a senha do convite ou do portal e redefinir), em Minha conta
  e na `PLATFORM_ADMIN_PASSWORD` do primeiro administrador.
- **Não** vale no login nem onde se confirma a senha atual (troca de senha, autorização do gerente,
  chave Pix do representante): as contas de antes da regra continuam entrando, e as do `db:seed:demo`
  seguem com a senha de demonstração.
- Regra única em `backend/src/common/utils/password.ts` (`@IsNewPassword()` nos DTOs, mensagem dizendo o
  que falta) e `frontend/src/lib/password.ts` (`newPasswordField` no Zod e a lista `PasswordRules` embaixo
  do campo, que marca cada item enquanto a pessoa digita). Mudou um, mude o outro.

**Senha redefinida pela plataforma (decidido pelo usuário, 2026-12-14)**
- Para quem esqueceu a senha **e** perdeu o acesso ao e-mail (o "Esqueci a senha" não serve). Plataforma ›
  Usuários › Redefinir senha, **administrador e suporte** (`/platform/password-resets`). Confirma com
  um **código por e-mail** para quem pede (10 minutos, uma vez, só para aquele usuário; **sem PIN**), na
  mesma `AdminConfirmations`, em instância própria (`PASSWORD_RESET_CONFIRMATIONS`).
- A senha vira a provisória **`SenhaDistribuidora123!`** (`PLATFORM_RESET_PASSWORD` no backend e no
  `frontend/src/lib/password.ts`), as sessões são encerradas e a pessoa recebe um aviso por e-mail **sem**
  a senha. Conta da plataforma, a própria conta e conta desativada são recusadas (409).
- **Troca obrigatória no 1º acesso:** `User.mustChangePassword`. Até criar uma nova, o `AuthGuard` responde
  403 `PASSWORD_CHANGE_REQUIRED` fora das rotas `@AllowPendingPasswordChange()` (`GET /me`, troca de senha
  e sair de todos os lugares); o frontend leva a `/trocar-senha`. A troca recusa a senha igual à atual.

**Caixa que abre e fecha sozinho (decidido pelo usuário)**
- Nenhuma operação exige abrir o caixa à mão: venda (inclusive antiga), fechamento de comanda,
  recebimento de fiado, cancelamento e entrada/sangria chamam `ensureOpenCash`
  (`src/cash-register/cash-auto.ts`), que abre o caixa com o saldo do último fechamento. Operação
  nova com dinheiro: chame-o também, ANTES da transação (ele usa a trava exclusiva).
- O job `cash-auto-close` (a cada 5 min) fecha o caixa esquecido aberto no horário da loja
  (`Store.cashAutoCloseTime`, padrão `00:00`, o dono muda em Lojas), marcando `autoClosed`.
  Abrir e fechar à mão continuam funcionando.

**Página de apresentação e contato (decidido pelo usuário, 2026-11-02)**
- `/` é a página pública de apresentação (`src/app/landing-page.tsx`); quem tem sessão vai para
  `/selecionar` (proxy). Os preços vêm de `GET /plans`, sem o plano gratuito, refeitos a cada 5 min; com o
  backend fora do ar, a página abre sem a tabela. Mudou uma regra que ela cita (teste, nota fiscal,
  indicação, recursos): atualize o texto dela.
- WhatsApp e Instagram do suporte ficam só em `src/content/contact.ts` e aparecem na página e na
  Central de Dúvidas (topo e fim de cada artigo, `ContactChannels`).
- **SEO (pedido do usuário, 2026-11-18):** só as páginas públicas vão para o Google: apresentação,
  cadastro, login, Central de Dúvidas (menos os artigos da Plataforma, com `noindex`), termos e
  privacidade. `app/robots.ts` bloqueia a área logada, `app/sitemap.ts` lista as públicas (regras em
  `src/lib/seo.ts`), cada página pública tem `description` e `alternates.canonical`, e a apresentação
  tem JSON-LD (`landingStructuredData`). O domínio vem de `SITE_URL` no ambiente do frontend (também
  no build). Página pública nova: entre em `sitemapPaths` e dê descrição e canônico; rota nova da área
  logada: entre em `PRIVATE_PATHS`. A imagem de compartilhamento (`app/opengraph-image.tsx`) fica em
  `PUBLIC_PATHS` do proxy.

**Cadastro e primeiros passos (decidido pelo usuário)**
- O cadastro pede o **celular (WhatsApp)** do dono, obrigatório (`User.phone`, só dígitos,
  `src/common/utils/phone.ts`); editável em Minha conta. O endereço da primeira loja **não** é
  perguntado: vai em `storeAddress` com o que a consulta do CNPJ trouxe. No Início, o dono vê
  "Primeiros passos" (`GET /stores/:storeId/onboarding`: endereço, produtos, caixa, equipe).
- **Como conheceu o sistema (decidido pelo usuário, 2026-12-02):** pergunta **obrigatória** do cadastro
  (`Organization.discoverySource`; em Outro, o texto em `discoveryDetail`). As opções são fixas e ficam nos
  dois lados: `backend/src/auth/discovery.ts` e `frontend/src/lib/discovery.ts`. O link do representante
  (`&via=representante`) já vem com Representante marcado, e dá para trocar. Contas de antes: "Não
  informado". É a **resposta** da pessoa; a origem (`bySource`) continua sendo o código usado.
- **Endereço da loja é obrigatório** ao criar e editar (CEP, rua, número, bairro, cidade e UF;
  complemento, telefone e CNPJ opcionais), no `CreateStoreDto` e na tela. A primeira loja do
  cadastro é a exceção: pode ficar sem endereço se a consulta do CNPJ falhar.

**LGPD (decidido pelo usuário)**
- O cadastro público exige `acceptTerms: true` e grava `User.termsAcceptedAt` e `termsVersion`.
  Os textos ficam em `frontend/src/content/legal.ts` (páginas `/termos` e `/privacidade`, são um
  **modelo**: falta revisão jurídica). Os dados de quem opera o sistema vêm das variáveis
  `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_CNPJ`, `LEGAL_CONTACT_EMAIL` e `LEGAL_FORUM` do
  ambiente do frontend (decidido pelo usuário; ver `frontend/.env.example`). Mudou o texto: troque
  `TERMS_VERSION` nos dois lugares (`backend/src/auth/terms.ts` e o `legal.ts`).
- **Prazos prometidos nos termos (decididos pelo usuário, 2026-12-16; `LEGAL_DEADLINES` no `legal.ts`):**
  desistência da compra do sistema em **7 dias** da confirmação, com o valor inteiro de volta (mensalidade
  paga não é devolvida); reajuste da mensalidade com **30 dias** de aviso, e quem comprou não paga mais;
  se o serviço acabar, **90 dias** de aviso e cópia dos dados, sem reembolso ("para sempre" = enquanto o
  serviço existir). Termos novos **não** pedem novo aceite: a plataforma avisa por notificação e continuar
  usando é aceitar. Regra nova que os termos citam: atualize o texto deles.

**Frontend (decidido pelo usuário)**
- O sistema tem uma **Central de Dúvidas** que ensina donos, gerentes e atendentes a usar
  cada funcionalidade e **onde encontrá-la no menu**. Toda tela criada ou alterada só está
  pronta quando o artigo dela foi criado ou atualizado (`frontend/src/content/duvidas/`; o
  botão "?" de cada tela aponta para o artigo). Detalhes na seção "Central de Dúvidas" do
  `plano_implementacao_frontend.md`.
- **Sessão no navegador (decidido pelo usuário, F1):** o navegador só fala com o próprio Next
  (`/api/*`), que repassa ao backend (BFF). Os tokens ficam em **cookies httpOnly**; o
  JavaScript da página nunca os vê. O BFF renova a sessão sozinho, em fila (refresh token é de
  uso único). Env do servidor: `API_URL` (não é `NEXT_PUBLIC_`).
- Os tipos da API ficam só em `frontend/src/lib/api/types.ts`, escritos à mão (o Swagger do
  backend não descreve corpos nem respostas). **Mudou um DTO ou uma resposta no backend: atualize
  esse arquivo.** Nunca enviar preço/custo em venda ou comanda; ids de empresa/loja só na URL.
- Bibliotecas além da stack (aprovadas em F2): TanStack Query, React Hook Form + Zod, Recharts,
  Vitest e Playwright. Outras só com aprovação. Componentes do shadcn são **Base UI** (`render=`, não `asChild`).
- **CNPJ é alfanumérico** (12 primeiros caracteres letras ou dígitos, 2 verificadores numéricos):
  nunca tratar com `onlyDigits`; usar `normalizeCnpj`/`isValidCnpj` (backend em
  `src/common/utils/document.ts`, frontend em `src/lib/format.ts`). Grava sem máscara e em
  maiúsculas. No cadastro e em Lojas (CNPJ opcional da loja), o **navegador**
  consulta `publica.cnpj.ws` (3 consultas/min por IP, por isso não passa pelo BFF) e preenche
  razão social e nome fantasia, ou o endereço e telefone da loja (`useCnpjAutofill`); a consulta é
  só sugestão (decidido pelo usuário).

## Ambiente local

- Postgres em Docker: container `banco_saas_distribuidora`, porta **5437**,
  `DATABASE_URL` em `backend/.env`. **Não existe docker-compose.** O container não tem
  restart automático: se o banco não responder, rode `docker start banco_saas_distribuidora`.
- Container novo (Redis, Mailpit etc.) só com aprovação do usuário.
- Portas em desenvolvimento: API na **3001** e frontend Next na **3000**. O padrão de
  `CORS_ORIGINS` e `APP_URL` no backend é `http://localhost:3000` (decidido pelo usuário).

## Comandos do frontend (em `frontend/`)

```bash
npm run dev          # http://localhost:3000 (precisa do backend na 3001)
npm run build        # build de produção
npm run lint         # ESLint; deve terminar sem erros nem avisos
npx tsc --noEmit     # tipos
npm test             # unitários (Vitest)
npm run test:e2e     # ponta a ponta (Playwright; precisa de banco, backend e seed; grava dados)
```

Tela ou regra nova no frontend precisa de teste: lógica pura em `*.test.ts` (Vitest) e fluxo
com banco em `e2e/` (Playwright). O login do backend tem limite (5/min, 20/h por e-mail), por
isso os testes de ponta a ponta reaproveitam sessões salvas (`e2e/global-setup.ts`).

Antes de mexer em API de rota, layout ou arquivo especial do Next, leia o guia em
`frontend/node_modules/next/dist/docs/` (versão nova, com mudanças; ver `frontend/AGENTS.md`).
Não monte código com `node -e`/heredoc no shell (os escapes quebram): use Write/Edit.

## Comandos (em `backend/`)

```bash
npx prisma validate
npx prisma migrate deploy          # aplica migrations pendentes
npx prisma migrate status
npx prisma generate
npm run build
npm run lint                       # formata (Prettier) e confere; deve terminar sem erros
npm test                           # todos os testes (unitários, de service e e2e)
npm run db:seed                    # cria o 1º administrador (PLATFORM_ADMIN_NAME/EMAIL); serve para produção
npm run db:seed:demo               # dados de demonstração (dev; não duplica; nunca em produção)
npm run docs:api                   # regenera docs/API.md
npm run mail:test -- dest@x.com    # envia de verdade os 20 e-mails de exemplo (confere o SMTP)
```

- **E-mail (configurado pelo usuário em 2026-10-30, Gmail com senha de app):** textos em
  `src/mail/templates.ts` (HTML de e-mail em tabelas com estilos inline + texto puro). E-mail novo:
  crie a função lá e use-a no `MailService`, no `FakeMailService` dos testes e no
  `scripts/send-test-emails.ts`. Hoje são 18: redefinir senha, convite (duas versões: quem nunca entrou recebe o link para criar a
  senha, mesmo convidado de novo; quem já usa o sistema recebe o login), lembretes da assinatura (3 e
  1 dia antes do fim do teste, carência acabando, e teste/carência terminou), boas-vindas, senha
  alterada, indicação confirmada, acesso ao portal do representante (as mesmas duas versões do
  convite), chave Pix do representante alterada, código para mexer nos administradores, acesso à
  plataforma, mudança nos administradores, PIN errado muitas vezes, código para redefinir a senha de um
  usuário, senha redefinida pelo suporte e os três da assinatura (pedido do usuário, 2026-12-18):
  **pagamento confirmado** (mensalidade, compra do sistema com os 7 dias para desistir, ou subida do
  plano comprado), **plano alterado** (pelo dono ou pela plataforma) e **assinatura cancelada** (o que
  continua liberado e como voltar). Vão para o responsável pela assinatura, depois da transação, por
  `src/account/billing-notices.ts`; enquanto o Asaas não existe, quem dispara é a troca de plano pelo
  dono, a confirmação da compra e o ajuste da plataforma (entrar em Ativa = pagou; um e-mail só por
  ajuste: cancelada > paga > plano trocado; salvar a mesma situação não avisa). O "pagamento falhou"
  fica para o Asaas (`docs/a_fazer.md`, item 21). E o de **estoque baixo** (ver "Estoque baixo" acima).

- `prisma migrate dev` **não funciona em sessão não interativa**. Para criar uma
  migration: alterar o schema, gerar o SQL com
  `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script > prisma/migrations/<timestamp>_<nome>/migration.sql`,
  acrescentar triggers se houver tabela nova, aplicar com `migrate deploy` e conferir
  com `migrate diff ... --exit-code` (0 = sem diferença).
- `prisma migrate reset` apaga o banco: só com confirmação explícita do usuário.
- Para limpar dados em testes use `TRUNCATE`, nunca `deleteMany`.
- **Testes** (`npm test`, `npm run test:e2e`) rodam no banco `distribuidora_test`, criado e
  migrado sozinho; recusam rodar em outro banco. Os testes de service usam o Prisma
  **real** (extensão de auditoria e triggers incluídos), não mocks; só o e-mail é falso.
  Todo service novo precisa de testes. Em testes de service, o `await` do Prisma tem de
  acontecer dentro de `ctx.asRequest(...)`/`AuditContext` (sem contexto a escrita falha).
- Versões: `@nestjs/config` ^4, `@nestjs/schedule` ^6 e `@nestjs/swagger` ^11. As linhas
  12 desses pacotes são ESM-only/para Nest 12 e quebram o Jest: não atualize.
- **Produção:** a imagem Docker não roda migrations. Elas são aplicadas com
  `prisma migrate deploy` na pipeline de deploy (que ainda não existe e não deve ser
  implementada sem pedido do usuário).
- **`.env` é do usuário:** não edite. Se faltar variável, diga qual e peça para ele
  preencher (inclusive `JWT_SECRET`, que ele define).

**Gravações sem usuário logado** usam `AuditContext.runAsSystem(origem, fn)`, e a `origem`
vai exatamente assim para `modifiedEndpoint`: `'seed'`, `'webhook:asaas'` ou
`'job:<nome-do-job>'`. Quando o autor é alguém ainda não autenticado (cadastro, login,
esqueci a senha), use `AuditContext.actAs(idDoUsuario, fn)`.
