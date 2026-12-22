# A fazer

Lista do que **ainda falta** no sistema. O que já foi concluído sai daqui (limpeza pedida pelo
usuário em 2026-12-18; a versão completa, com o histórico de cada item feito, fica no git). As regras
decididas estão no `CLAUDE.md`. Os números dos itens são os de sempre, porque outros documentos os
citam. O código do gateway de pagamento (Asaas) tem plano próprio (Fase 10 do
`plano_implementacao_backend.md`). O roteiro de testes manuais fica em [testes.md](testes.md), e os
que ainda não foram feitos, em [testes_a_concluir.md](testes_a_concluir.md).

## Antes de cobrar de verdade: configurações financeiras (falta você)

Anotado a pedido do usuário (2026-11-30). Não é código: são contas, documentos e decisões de que o
sistema precisa para receber a mensalidade e a compra do sistema pelo Asaas. Enquanto faltar, a
cobrança continua manual (a plataforma ajusta a assinatura e confirma as compras em Plataforma ›
Compras).

**Empresa que vende o sistema**
- [ ] **CNPJ** de quem opera o sistema. Conferir com um contador o tipo de empresa, a atividade
  (CNAE de software ou de serviço pela internet, por exemplo 6203-1/00 ou 6311-9/00) e o regime de
  impostos (o MEI tem limite de faturamento por ano e nem toda atividade de software é permitida).
  **Decidido pelo usuário (2026-12-14):** começar com **MEI** nos primeiros clientes, ciente do risco
  (venda de software não está na lista do MEI; desenquadramento pode ser retroativo), e **passar para
  ME** quando a receita pagar o contador. Enquanto for MEI: acompanhar o faturamento do ano contra o
  limite (a compra do sistema, de até ~R$ 36 mil, estoura rápido) e guardar os comprovantes de tudo.
  **Ao passar para ME:** perguntar ao contador sobre regularizar o período do MEI por denúncia
  espontânea (pagar a diferença antes de qualquer fiscalização, sem a multa de ofício de 75%).
- [ ] **Conta bancária no nome do CNPJ**, para sacar o que o Asaas receber.
- [ ] **Nota fiscal de serviço** a cada pagamento: decidir com o contador se o Asaas emite sozinho
  (ele emite ligado à prefeitura) ou se o contador emite.
- [ ] **Dados do operador** nos Termos e na Privacidade: `LEGAL_OPERATOR_NAME`,
  `LEGAL_OPERATOR_CNPJ`, `LEGAL_CONTACT_EMAIL` e `LEGAL_FORUM` no `frontend/.env.local` e no ambiente
  de produção (modelo em `frontend/.env.example`).
- [ ] **Imposto da comissão do representante** (item 39): INSS e IR por recibo de pessoa física, ou
  nota se o representante for MEI.

**Asaas**
- [ ] **Conta de teste** (sandbox.asaas.com, grátis) e a chave de API dela, para desenvolver.
- [ ] **Conta de produção** no nome do CNPJ, com os documentos aprovados pelo Asaas e a conta
  bancária cadastrada para saque.
- [ ] **Variáveis no `backend/.env`** (e no ambiente de produção; modelo em `backend/.env.example`):
  - `ASAAS_API_URL`: `https://api-sandbox.asaas.com/v3` nos testes e `https://api.asaas.com/v3` em
    produção;
  - `ASAAS_API_KEY`: a chave de API (secreta: nunca no git, em print ou em mensagem);
  - `ASAAS_WEBHOOK_TOKEN`: uma senha que você inventa e cadastra também no webhook do painel do
    Asaas.
- [ ] **Webhook** no painel do Asaas apontando para o endereço público do backend +
  `/api/webhooks/asaas` (depende do deploy, item 2). Para testar no computador, um túnel
  (`cloudflared` ou `ngrok`) para `http://localhost:3001/api/webhooks/asaas`.
- [ ] **Taxas do Asaas** (Pix, boleto, cartão à vista e parcelado) e o prazo para o dinheiro do
  cartão cair: saem do valor recebido e mudam a conta da compra única e da comissão do
  representante.
- [ ] Conferir se a conta libera o **Pix Automático** (a mensalidade por Pix usa).
- [ ] Para pagar a comissão do representante pelo Asaas (item 33): saldo na conta e transferência
  por Pix liberada.

**Decisões que faltam**
- [x] **"Li e aceito" antes de pagar a compra** (aprovado pelo usuário, 2026-12-18): o pedido de
  compra (e o de subir de plano) exige marcar "Li e aceito os Termos de uso" (link para
  `/termos#compra`); a API recusa sem `acceptTerms: true` (400) e grava `termsAcceptedAt` e
  `termsVersion` no `PlanPurchase`. Plataforma › Compras mostra o aceite de cada pedido. Migration
  `20261218100000_plan_purchase_terms`.
- [ ] **Parcelar o preço único no cartão?** Em quantas vezes, e quem paga os juros.
- [ ] **Revisão dos Termos e da Privacidade por um advogado** (os textos de
  `frontend/src/content/legal.ts` são um modelo).

**Depende de outras pendências**
- Domínio próprio e `SITE_URL` (item 24): o link de volta depois de pagar e o webhook precisam do
  endereço definitivo.
- Deploy com HTTPS (item 2): o Asaas só consegue avisar o pagamento a um sistema no ar.

## Junto com o Asaas (Fase 10)

- **Cobrança:** a tela de pagamento da assinatura; cobrar o pedido de compra do sistema pelo gateway
  e confirmar pelo webhook, no lugar da confirmação manual em Plataforma › Compras.
- **Indicação:** o webhook do 1º pagamento chama `confirmReferral`, e a cobrança aplica o desconto
  no valor (avançando `SubscriptionDiscount.monthsUsed`).
29. [ ] **Ter certeza de que o desconto só vale quando o indicado pagar a 1ª mensalidade.** Hoje
    "pagou" é a plataforma pôr a assinatura em Ativa ou confirmar a compra; conferir de novo quando
    o webhook existir.
34. [ ] **Ter certeza de que a cobrança recorrente é desligada ao comprar o sistema.** E nunca criar
    cobrança para conta Isenta.
21. [ ] **E-mails de pagamento: o que falta com o Asaas.** Os de pagamento confirmado, plano alterado
    e assinatura cancelada já existem (`src/account/billing-notices.ts`, regras no `CLAUDE.md`).
    - O webhook do pagamento chamar `notifySubscriptionPaid` / `notifyPurchasePaid` (no lugar do
      ajuste manual) e o e-mail ganhar o **período pago, o valor cobrado de verdade (com desconto) e
      o link da fatura**. Mandar para `billingEmail` quando existir.
    - **Pagamento falhou ou venceu** (cartão recusado, Pix não pago), com o link para pagar.
    - O "teste terminou" e o "carência terminou" passam a levar o botão direto para pagar.
33. [ ] **Pagar a comissão do representante pelo sistema** (Pix pelo Asaas) e um e-mail avisando o
    representante quando o Pix sai. Hoje o pagamento é manual ("Pix enviado" em Indicações).
39. [ ] **Comissão do representante em 3 parcelas** (decidido pelo usuário, 2026-12-16).
    - O representante ganha o valor das **3 primeiras mensalidades** do cliente indicado, pago em
      parcelas conforme o cliente paga. Isso dá 25% do primeiro ano, perto da mediana do mercado
      (20% a 30% por uns 12 meses). Por plano: Essencial R$ 297, Básico R$ 537, Avançado R$ 747,
      Profissional R$ 1.497, Rede R$ 2.997.
    - **Regras contra golpe:**
      - cada parcela é o que o cliente **pagou de verdade** naquele mês, nunca o preço da tabela (no
        1º mês, com os 30% de desconto do código, o Essencial paga R$ 69,30; a diferença entra na 4ª
        mensalidade);
      - a parcela só é liberada depois que o **dinheiro caiu** (pagamento confirmado pelo Asaas), nunca
        com o pagamento só agendado;
      - termina quando a soma chega ao total do plano. Se o cliente cancelar antes, o representante
        fica só com o que já foi liberado.
      - Com isso o representante nunca recebe mais do que o cliente pagou, e uma distribuidora falsa não
        dá lucro: ele paga R$ 99 e recebe R$ 99.
    - **Compra do sistema:** continua como hoje, uma comissão só no valor fixo do plano
      (`Plan.purchaseCommissionInCents`), porque o pagamento é à vista e a comissão é menor que ele.
    - **Total por plano:** sai de Plataforma › Comissões (`Plan.subscriptionCommissionInCents`), mudando
      os valores para 3 mensalidades.
    - **Precisa mudar o banco (pedir aprovação antes):** guardar cada parcela da comissão, com valor, mês
      do pagamento que a gerou, quando foi liberada e quando o Pix foi enviado. Hoje a comissão é uma
      só, liberada no 1º pagamento (`confirmReferral` em `referral-rewards.ts`).
    - Telas a mudar: Plataforma › Indicações ("Pix enviado" por parcela), o portal do representante (a
      receber, liberado e pago) e os artigos da Central de Dúvidas.

## O que falta no sistema

### Antes de ter clientes de verdade

2. [ ] **Deploy:** imagem Docker do frontend, pipeline com `prisma migrate deploy` e HTTPS.
3. [ ] **E-mail para produção:** hoje é uma conta Gmail com senha de app. Trocar por domínio próprio
   com serviço transacional (o Gmail gratuito limita ~500 envios por dia e cai mais no spam).
4. [ ] **Registro de erros em produção** (ex.: Sentry), para saber quando algo quebra na loja do
   cliente.
24. [ ] **SEO, com o site no ar** (o resto foi feito em 2026-11-18; regras em `src/lib/seo.ts`):
    - Comprar o domínio e preencher `SITE_URL` no ambiente do frontend (também no build).
    - Cadastrar o domínio no **Google Search Console**, confirmar a posse e enviar
      `https://<domínio>/sitemap.xml`. Conferir a apresentação no Teste de pesquisa aprimorada
      (https://search.google.com/test/rich-results).
    - Opcional: um ícone próprio (`app/icon.svg`) para aparecer ao lado do site no Google, e o
      título principal da apresentação citar "sistema para distribuidora de bebidas" (hoje só o
      título da aba e a imagem citam).
26. [ ] **Página de apresentação, quando existir:** capturas reais ou vídeo do PDV, depoimentos de
    clientes (o usuário ainda não tem; a página não inventa nenhum), logo e favicon próprios.
36. [ ] **Falta você:** preencher `PLATFORM_ADMIN_PIN` no `backend/.env` e reiniciar o backend (sem
    ele, Plataforma › Administradores não deixa mudar nada).
41. [ ] **Termos e privacidade** (textos atualizados em 2026-12-16, versão `2026-12-16`):
    - **Desfazer uma compra paga** (desistência em 7 dias, prometida nos Termos): hoje não tem botão;
      a plataforma devolve o Pix e ajusta a organização à mão. Um botão de verdade precisa de uma
      situação nova no pedido (`PlanPurchaseStatus`), ou seja, mudança no banco (pedir aprovação), e
      deve cancelar a comissão do representante ainda não paga.
    - **Cópia dos dados da distribuidora** (portabilidade e encerramento do serviço): não existe
      exportação; hoje seria feita à mão a pedido. Pode sair junto com o item 9.
    - Ao publicar esta versão para contas que já existem: criar em Plataforma › Notificações um aviso
      de que os termos mudaram, com a data.

### Para o dia a dia das distribuidoras

9. [ ] **Relatórios com exportação e área do contador** (CSV/Excel): vendas por período e por
   produto, produtos mais vendidos e lista de devedores.
12. [ ] **Nota fiscal (NFC-e/NF-e).** Decisão de produto grande: muitas distribuidoras são
    obrigadas a emitir, e isso exige integrar com um emissor. Cigarro e alimentos têm tributação
    própria (NCM, substituição tributária), então o cadastro fiscal do produto entra junto.
16. [ ] **Conferência do caixa:** ao fechar, anotar o valor contado e mostrar a diferença
    (ficou para depois quando o caixa passou a abrir e fechar sozinho, em 2026-10-26).
37. [ ] **Nota fiscal da mensalidade por e-mail** (explicado pelo usuário, 2026-12-18): a cada
    pagamento do sistema (mensalidade ou compra), a nota fiscal de serviço vai por e-mail para o
    responsável pela assinatura, que é quem paga. Depende do Asaas e da decisão com o contador sobre
    quem emite a nota ("Antes de cobrar de verdade"): se o Asaas emitir, ele mesmo pode mandar o
    e-mail, ou o webhook da nota emitida dispara o nosso e-mail com o link do PDF.
42. [ ] **E-mail de estoque baixo** (pedido do usuário, 2026-12-18). Hoje o "estoque baixo" do Início
    e do Estoque usa um número fixo do servidor (`LOW_STOCK_THRESHOLD`, 20) e não avisa ninguém.
    **Decidido pelo usuário:**
    - **Limite por loja + por produto:** cada loja tem um número padrão em Configurações e cada produto
      pode ter o mínimo dele (whisky 3, Skol lata 48); sem mínimo próprio, vale o da loja.
    - **Quem recebe:** os donos (de todas as lojas) e os gerentes que ligarem o aviso (das lojas
      deles); cada um pode desligar. Atendente nunca.
    - **Quando:** na hora em que o produto fica baixo (uma vez só por produto, até repor), não um
      resumo diário.
    - Depois, o usuário vai mandar o mesmo aviso pelo WhatsApp com uma automação no **n8n**. Hoje só o
      responsável pela assinatura tem celular garantido (`User.phone` é obrigatório só no cadastro; o
      convite não pede; quem trabalha sem acesso não tem o campo).
    - Muda o schema: pedir aprovação com o desenho.

### Operação da plataforma

18. [ ] **Pensar como seria a role de suporte**, para as pessoas que trabalham no suporte da
    empresa (pedido do usuário, 2026-10-21). Ponto de partida: já existe `platformRole =
    SUPPORT`, mas hoje ele só **consulta** a área `/plataforma` (e pode redefinir a senha de um
    usuário, item 38 de 2026-12-14); quem altera o resto é o `SUPERADMIN`. Perguntas a responder:
    - O suporte precisa ver os dados de dentro de uma distribuidora (vendas, caixa, clientes)
      para ajudar? Hoje não vê: o acesso a lojas é só por vínculo de dono/gerente/atendente.
    - Se vir, é somente leitura? Precisa de autorização do dono antes (LGPD: os clientes da
      distribuidora são dados dela)? Fica registrado quem do suporte acessou o quê e quando?
    - O suporte pode fazer ações pelo cliente (reenviar convite, destravar conta, ajustar a
      assinatura) ou isso continua só com o `SUPERADMIN`?
    - Mudar isso mexe em permissões (`TenantGuard`) e talvez no banco: exige aprovação.

### Defeitos e lacunas menores

28. [ ] **O proxy do frontend só roda em `/`** (encontrado em 2026-11-02). Em `src/proxy.ts`, o `\.`
    do `matcher` está numa string comum e vira "qualquer caractere", então as outras páginas não
    passam pelo proxy: sem sessão, `/selecionar` só vai para o login depois que a chamada à API
    falha, e logado, `/login` e `/cadastro` abrem em vez de ir para o sistema. Não é falha de
    segurança, porque o backend valida cada chamada. A correção é trocar por `\\.` e testar os
    fluxos de entrada.
19. [ ] **Tipo de vasilhame excluído** não aparece numa lista de excluídos: só volta pelo aviso ao
    recriar com o mesmo nome.

## Ideias para depois (só com pedido do usuário)

- **Fornecedores (item 30):** já existem o cadastro completo (nome, CNPJ, telefone/WhatsApp, contato e
  observação, feito em 2026-12-18) e o saldo de cascos por loja. Continuam para depois: entrada de
  mercadoria por nota (fornecedor, número da nota, vários produtos com custo), preço do casco por
  fornecedor, saldo somado da empresa, resumo por fornecedor e contas a pagar.
- **Movimentações de estoque:** a venda e o cancelamento ainda não entram em `tb_stock_movements`
  (só entrada, ajuste e transferência, feitos em 2026-12-18); entrariam junto com um relatório de
  giro de estoque.
- **Outros produtos (item 25):** validade e lote com alerta de vencimento; aviso opcional "confirme
  a idade do cliente" no PDV para produtos restritos (bebida alcoólica, cigarro); revisar os textos
  que dizem "bebidas" (cadastro, Termos, Central de Dúvidas, e-mails) para falar em "distribuidora".
- **Origem da venda:** taxa de cada aplicativo (o iFood cobra comissão) para mostrar o lucro líquido
  por origem.
- **Despesas:** taxa da maquininha calculada sozinha por forma de pagamento, despesa da empresa que
  não é de nenhuma loja (contador) e gráfico do lucro final mês a mês.
- **Conta isenta:** e-mail avisando o fim da isenção (como o do fim do teste).
- **E-mails:** resumo semanal para o dono (faturamento, fiado em aberto, estoque baixo), só se os
  primeiros clientes quiserem.
- **Painel da plataforma:** mapa do Brasil no lugar das barras por estado.
- **Indicação:** cupons avulsos de campanha (não foram pedidos).

fazer orcamento e poder imprimir e salvar ele, orcamento nao abate no estoque, somente caso o cliente volte e fale que quer os pedidos.