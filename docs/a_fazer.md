# A fazer

Lista de pendências do sistema. O código do gateway de pagamento (Asaas) tem plano próprio (Fase 10
do `plano_implementacao_backend.md`); o que falta **de você** para cobrar de verdade fica na seção
logo abaixo. Criada em 2026-10-21. O roteiro de testes manuais fica em [testes.md](testes.md).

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
  `LEGAL_OPERATOR_CNPJ`, `LEGAL_CONTACT_EMAIL` e `LEGAL_FORUM` no ambiente do frontend (item 5).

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
- [ ] Para pagar a comissão do representante pelo Asaas (item 33, depois): saldo na conta e
  transferência por Pix liberada.

**Decisões que faltam**
- [ ] **Aceite dos termos da compra** (proposto em 2026-11-30): seção "Compra do sistema" nos
  Termos de Uso e "Li e aceito" obrigatório antes de pagar, com a versão gravada no pedido
  (`PlanPurchase`). Muda o schema: precisa de aprovação.
- [x] **Reembolso da compra única:** decidido em 2026-12-16: desistência em **7 dias** da
  confirmação, com o valor inteiro de volta (item 41). Falta o botão para desfazer a compra.
- [x] **O que "para sempre" quer dizer:** decidido em 2026-12-16: enquanto o serviço existir; se
  acabar, 90 dias de aviso e cópia dos dados, sem reembolso (item 41).
- [ ] **Parcelar o preço único no cartão?** Em quantas vezes, e quem paga os juros.
- [ ] **Revisão dos Termos e da Privacidade por um advogado** (item 21, "revisar termos"), já com a
  parte da compra.
- [ ] **Cobrança recorrente desligada ao comprar o sistema** (item 34).

**Depende de outras pendências**
- Domínio próprio e `SITE_URL` (item 24): o link de volta depois de pagar e o webhook precisam do
  endereço definitivo.
- Deploy com HTTPS (item 2): o Asaas só consegue avisar o pagamento a um sistema no ar.
- E-mails de pagamento: recibo, falha, plano alterado, cancelamento (item 21, "adicionar mais
  e-mails").

## O que falta no sistema

### Antes de ter clientes de verdade

1. [x] **Esconder o custo do atendente na API.** `GET /stores/:storeId/sales` devolve custo e
   lucro para qualquer papel. A tela esconde, mas quem abrir o navegador vê. Correção pequena,
   só no backend. **Feito (2026-10-21):** o vazamento era maior (produtos, estoque, comandas e o
   retorno da venda também). Um interceptor global (`HideCostInterceptor`) tira custo e lucro de
   toda resposta para o atendente.
2. [ ] **Deploy:** imagem Docker do frontend, pipeline com `prisma migrate deploy` e HTTPS.
3. [x] **E-mail de verdade.** **Feito (2026-10-30):** conta Gmail do sistema com senha de app no
   `backend/.env`; templates novos com a cara do sistema (`src/mail/templates.ts`) e o script
   `npm run mail:test` (os três e-mails chegaram). Para produção, trocar por domínio próprio com
   serviço transacional (o Gmail gratuito limita ~500 envios por dia e cai mais no spam).
4. [ ] **Registro de erros em produção** (ex.: Sentry), para saber quando algo quebra na loja do
   cliente.
5. [x] **LGPD:** termos de uso e política de privacidade no cadastro, porque o sistema guarda
   nome e telefone de clientes. **Decidido pelo usuário (2026-10-21):** caixa obrigatória no
   cadastro, e o backend grava data e versão do aceite em `tb_users` (`termsAcceptedAt`,
   `termsVersion`). **Feito (2026-10-21):** páginas públicas `/termos` e `/privacidade`.
   - [ ] **Falta você:** preencher os dados do operador no `frontend/.env.local` (e no ambiente de
     produção): `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_CNPJ`, `LEGAL_CONTACT_EMAIL` e
     `LEGAL_FORUM` (modelo em `frontend/.env.example`), e pedir a revisão de um advogado. Os
     textos (`frontend/src/content/legal.ts`) são um modelo.
26. [x] **Tela inicial de apresentação do sistema (landing page)** (pedido do usuário, 2026-10-30).
    **Feito (2026-11-02):** página pública em `/` (`src/app/landing-page.tsx`), com preços lidos de
    `GET /plans`, WhatsApp (31) 97562-3307 e Instagram (também na Central de Dúvidas, contatos em
    `src/content/contact.ts`). **Nome do produto (decidido pelo usuário, 2026-11-02):** Minha
    Distribuidora Online. **Falta, quando existir:** capturas reais ou vídeo do PDV e depoimentos de
    clientes (o usuário ainda não tem; a página não inventa nenhum), logo e favicon próprios, domínio
    próprio e, no deploy, `robots`/`sitemap` com o endereço definitivo. Plano original:
    Hoje `/` só redireciona (sem sessão vai para o login), então quem chega pelo anúncio, pela
    indicação ou pelo Google não vê o que o sistema faz. A ideia é uma página pública em `/`, com
    "Entrar" e "Teste grátis" no topo (quem já está logado continua indo direto para a loja):
    - **Para quem é e o que resolve** em uma frase (distribuidoras e depósitos de bebidas).
    - **Diferenciais** contra os PDVs baratos (ver a pesquisa de concorrentes de 2026-10-30):
      vasilhame por cliente, fiado por loja com limite de crédito, várias lojas e empresas com
      gerente geral e painel único, histórico de quem mudou o quê (contra desvio), caixa que abre
      e fecha sozinho, venda em fardo.
    - **Planos e preços** (lidos de `GET /plans`, sem o Trial) e "14 dias grátis, sem cartão".
    - **Como funciona** em 3 passos, imagens ou um vídeo curto do PDV, e perguntas frequentes.
    - **Indicação:** o link `/cadastro?ref=` continua indo direto para o cadastro; a página pode
      citar o "Indique e ganhe".
    - Botão do **WhatsApp do suporte** e os links de Termos e Privacidade no rodapé.
    - Boa no celular, rápida e pensada para o Google (título, descrição, "sistema para
      distribuidora de bebidas", "controle de vasilhame"). Decidir antes com o usuário: nome e
      marca do produto, textos, imagens e se usa domínio próprio separado do sistema.
27. [ ] **Assinatura mensal, semestral ou anual** (pedido do usuário, 2026-10-30). O dono escolhe o
    ciclo de pagamento, e quanto mais longo, **maior o desconto em relação à mensal**; a tela mostra
    a economia (ex.: "Anual: R$ 990, economize R$ 198, equivale a 2 meses grátis"). Bom para o
    caixa do negócio e reduz cancelamento. Depende do **Asaas (Fase 10)**, que cobra cada ciclo. A
    decidir com o usuário:
    - **Descontos** de cada ciclo (sugestão: semestral 10%, anual ~17%, equivalente a 2 meses
      grátis) e se valem para todos os planos.
    - **Forma de pagamento** do semestral e do anual: à vista (Pix ou cartão) ou parcelado no
      cartão.
    - **Trocar de plano no meio do ciclo:** upgrade cobra a diferença proporcional na hora?
      Downgrade vale só na renovação? E **cancelar** no meio: devolve a parte não usada ou só não
      renova (o mais comum)?
    - **Como somar com o desconto de indicação** (item 23): os meses de desconto viram desconto
      no valor do ciclo ou só valem para quem paga mensal?
    - **Banco:** o ciclo escolhido e a data da próxima renovação na organização (e talvez o preço
      de cada ciclo no plano): mudança de schema, exige aprovação.
    - **Telas:** Assinatura › Planos com a escolha do ciclo, a vitrine do cadastro, a página de
      apresentação (item 26) e a plataforma (Plataforma › Planos com o desconto de cada ciclo).

### Para o dia a dia das distribuidoras

7. [x] **Limite de crédito por cliente no fiado:** aviso ou bloqueio acima de um valor. É o
   próximo passo do aviso de fiado em aberto. Precisa de coluna nova no banco (exige aprovação).
   **Decidido pelo usuário (2026-10-21):** só gerente e dono definem o limite; é um limite por
   cliente (`tb_customers.creditLimit`, vazio = sem limite), comparado com a **dívida total na
   empresa** (soma de todas as lojas); acima dele, o **atendente é bloqueado** e gerente/dono
   veem o aviso e podem confirmar a venda. O backend confere. **Feito (2026-10-21):** campo no
   cadastro do cliente, cartão "Limite de crédito" no detalhe e aviso no PDV e na comanda.
8. [x] **Comprovante imprimível ou por WhatsApp** da venda, do pagamento de fiado e do fechamento
   de caixa (não fiscal). **Feito (2026-12-02):** botões Imprimir e WhatsApp ao concluir a venda, ao
   receber fiado e ao fechar o caixa, e Comprovante (segunda via) na venda, nos pagamentos do cliente e
   em Caixas anteriores. Bobina de 80 ou 58 mm e impressão sozinha por computador (engrenagem). Só
   frontend, sem mudança no banco. **Falta:** testar numa impressora de cupom de verdade (o usuário vai
   comprar; sugestão: Elgin i9).
9. [ ] **Relatórios com exportação e area do contador** (CSV/Excel): vendas por período e por produto, produtos mais
   vendidos e lista de devedores.
10. [ ] **Transferência de estoque entre lojas.** Hoje só dá para fazer como saída numa loja e
    entrada na outra.

12. [ ] **Nota fiscal (NFC-e/NF-e).** Decisão de produto grande: muitas distribuidoras são
    obrigadas a emitir, e isso exige integrar com um emissor.
13. [x] **vendas antigas** tela para lancar vendar antigas, caso a conexao da internet da loja tenha caido anteriormente ou algo do tipo.
    **Decidido pelo usuário (2026-10-23):** só **gerente e dono** lançam; a venda à vista entra
    no **caixa aberto agora** (fiado só mexe na dívida); coluna nova `tb_sales.registeredAt`
    (quando foi lançada; a data da venda continua em `createdAt`); **sem limite** de dias para
    trás (só não pode data futura). **Feito (2026-10-23):** item "Lançar venda antiga" do menu, abaixo de Histórico de vendas (o PDV com
    o campo de data e hora); a venda fica marcada "lançada depois" na lista e no detalhe.
14. [x] **Vender em lote (fardo, caixa, engradado)** (pedido do usuário, 2026-10-23). Hoje o PDV
    (e a comanda e a venda antiga) só vende por **unidade**: para vender dois fardos de cerveja,
    o operador precisa fazer a conta e digitar 24 unidades. Ponto de partida: o produto já tem
    `packQuantity` (unidades por fardo, ex.: 12), mas ele não é usado na venda. A pensar:
    - Na tela: botão ou seletor "unidade / fardo" no item do carrinho, convertendo para unidades
      (2 fardos × 12 = 24), mostrando "2 fardos (24 un.)".
    - Preço do fardo: o mesmo da unidade × quantidade ou um **preço próprio do fardo** (desconto
      no atacado)? Preço próprio exige coluna nova por loja (aprovação de schema).
    - Vasilhame: hoje sai 1 vasilhame por unidade vendida com vasilhame; conferir se no fardo a
      regra continua (ex.: fardo de long neck não tem vasilhame, engradado de litrão tem 12).
    - Estoque continua em unidades; o comprovante e o histórico mostram fardos e unidades.
    **Decidido pelo usuário (2026-10-23):** preço do fardo = **preço da unidade × unidades do
    fardo** (sem preço próprio; desconto de atacado pelo campo Desconto); a venda **guarda os
    fardos** no item (colunas novas em `tb_sale_items` e `tb_command_items`), para o detalhe e
    o histórico mostrarem "2 fardos (24 un.)". Estoque continua em unidades. **Feito (2026-10-23):**
    botão "+ fardo" na busca de produtos (PDV, comanda e venda antiga), contadores Fardos e
    Unidades no carrinho, e o detalhe da venda e a comanda mostram "1 fardo de 12 + 3 un.". O
    botão só aparece em produto com "Unidades por fardo" maior que 1.


15. [x] **Cadastro mais completo sem formulário maior** (pedido do usuário, 2026-10-26).
    **Decidido pelo usuário:** (1) pedir o **celular (WhatsApp) do dono** no cadastro,
    obrigatório, com coluna nova `tb_users.phone` (aprovada); (2) **não** perguntar endereço da
    loja: preencher a primeira loja com o endereço e o telefone que a consulta pública do CNPJ já
    devolve; (3) **sem** caixa "usar o mesmo CNPJ" (loja sem CNPJ já usa o da empresa); (4)
    "Primeiros passos" no Início para o dono: confirmar o endereço da loja, cadastrar produtos,
    abrir o caixa e convidar a equipe. **Feito (2026-10-26):** celular no cadastro e em Minha
    conta; primeira loja com o endereço da consulta do CNPJ (mostrado no cadastro); quadro
    "Primeiros passos" no Início do dono (rota `GET /stores/:storeId/onboarding`), com Esconder.

16. [x] **Caixa sem depender de abrir e fechar à mão** (pedido do usuário, 2026-10-26: ele abriu
    um caixa em 16/10 e só fechou em 26/10, por esquecimento). **Decidido pelo usuário:**
    1. **Abertura automática:** a primeira operação com dinheiro (venda, fechamento de comanda,
       recebimento de fiado, entrada/sangria, cancelamento) abre o caixa sozinha, com o troco
       inicial igual ao saldo do último fechamento. O PDV não bloqueia mais por "caixa fechado".
    2. **Fechamento automático diário:** o caixa esquecido aberto fecha sozinho no horário da
       loja, **padrão meia-noite**, que o **dono pode mudar** (coluna nova
       `tb_stores.cashAutoCloseTime`). O caixa fica marcado "fechado automaticamente" (coluna nova
       `tb_cash_registers.autoClosed`).
    3. Conferência depois (valor contado e diferença): **fica para depois**.
    4. Opção de loja sem controle de caixa: o usuário acha que **não será necessária** com 1 e 2.
    **Feito (2026-10-26): 1 e 2.** `ensureOpenCash` antes de cada operação com dinheiro, job
    `cash-auto-close` a cada 5 minutos, horário em Lojas › Editar e marca "automático" em Caixas
    anteriores. O item 3 (conferência) continua pendente.

17. [x] **Ajustes pedidos em 2026-10-26.** **Feito:**
    - **Preço de venda padrão** no Novo produto (como o custo padrão): vale para as lojas marcadas
      que ficarem sem preço próprio.
    - **Reativar produto** pela tela: Produtos › "Mostrar só os excluídos" › Reativar. Volta com as
      ofertas das lojas (preço e estoque de antes).
    - **Fiado no painel.** **Decidido pelo usuário:** separar sem esconder. O faturamento conta o
      vendido no fiado (o cartão mostra quanto foi no fiado), e há o cartão "Fiado recebido"
      (pagamentos do período). Cancelar a venda já a tira das contas. **Revisto em 2026-11-13:** o
      lucro ("Lucro recebido") conta o fiado só quando o cliente paga, proporcional ao pagamento.
    - **Campos de dinheiro com formatação automática** (todos, inclusive receber fiado): o ponto de
      milhar aparece sozinho, "." do teclado numérico vira vírgula, no máximo 2 casas.
    - **Autorização do gerente no balcão.** **Decidido pelo usuário:** venda fiada acima do limite
      feita pelo atendente passa com o e-mail e a senha de um gerente ou dono da loja digitados na
      própria tela, sem salvar as credenciais. **Aprovado pelo usuário:** coluna nova
      `tb_sales.creditApprovedById` registra quem autorizou; o detalhe da venda mostra "Acima do
      limite, autorizado por ...".

25. [x] **Vender além de bebidas** (pedido do usuário, 2026-10-30: distribuidoras também vendem
    cigarro, salgadinho, gelo, carvão, descartáveis etc.). **Feito (marcado pelo usuário em
    2026-11-03):** o sistema já registra esses produtos, com vasilhame opcional e em quantidades
    inteiras. Situação de cada ideia (as sem "feito" continuam **em aberto**, a decidir com o usuário
    antes de implementar):
    - **Categorias de produto: feito (2026-11-03).** **Decidido pelo usuário:** editáveis por empresa,
      começando com Bebidas, Cigarros, Salgadinhos, Mercearia e Gelo e carvão. Tela em Produtos ›
      Categorias, filtro no PDV, nas comandas, no Estoque e em Produtos, e faturamento e lucro do mês
      por categoria no painel.
    - **Nome da embalagem por produto: feito (2026-11-03).** **Decidido pelo usuário:** lista com
      opção livre (fardo, caixa, pacote, display, engradado ou outro). Muda só o texto, sem mexer na
      conta.
    - **Preço e custo da embalagem (decidido pelo usuário, 2026-11-03):** o cigarro vende picado e no
      maço. A embalagem pode ter preço próprio; por padrão, a unidade é o preço da embalagem ÷ a
      quantidade, e o vendedor pode pôr outro preço na unidade (o picado costuma ser mais caro). O
      custo é digitado por embalagem, e o sistema guarda o da unidade com até 4 casas. Sem preço da
      embalagem, continua unidade × quantidade.
    - **Venda por peso ou fração: não será feita (decidido pelo usuário, 2026-11-03).** Quem vende
      saco de gelo ou carvão de pesos diferentes cadastra cada peso como um produto. A quantidade
      continua inteira.
    - **Validade e lote** (salgadinho e alimentos vencem): alerta de produtos perto do vencimento.
      Mudança média; avaliar com os primeiros clientes.
    - **Venda proibida para menores** (bebida alcoólica e cigarro): um aviso opcional no PDV
      ("confirme a idade do cliente") nos produtos marcados como restritos. Simples.
    - **Nota fiscal** (item 12) fica mais importante: cigarro e alimentos têm tributação própria
      (NCM, substituição tributária), então o cadastro fiscal do produto entra junto com a NFC-e.
    - Revisar os textos que dizem "bebidas" (cadastro, Termos, Central de Dúvidas, e-mails) para
      falar em "distribuidora" de forma geral.

### Operação da plataforma

22. [x] **Mais planos e troca de plano pelo dono** (pedido do usuário, 2026-10-30: "não faria
    sentido só o superadmin poder mudar o plano"). **Decidido pelo usuário:**
    - Planos: **Trial** R$ 0 (só para o período de teste: não dá para voltar a ele), **Essencial**
      R$ 99 (1 loja), **Básico** R$ 179 (até 3 lojas), **Profissional** R$ 349 (até 10 lojas por
      empresa, até 3 empresas) e **Rede** R$ 599 (até 50 lojas por empresa, até 5 empresas).
      **Nenhum plano ilimitado** (decidido pelo usuário: arriscado demais); acima disso, ajuste
      manual na plataforma.
    - **Contra dividir a conta entre comerciantes** (decidido pelo usuário): o Rede caiu de 10 para
      5 empresas (preço ÷ empresas ≥ R$ 99, o preço do Essencial) e os Termos de Uso (versão
      2026-10-30) proíbem dividir a assinatura entre titulares sem relação societária.
    - O dono (responsável pela assinatura) faz upgrade e downgrade sozinho e a mudança **vale na
      hora**; o valor novo vale na próxima cobrança (quando o Asaas existir). Downgrade que não cabe
      é recusado.
    **Feito (2026-10-30):** Assinatura › Planos (cartões com preço e limites; o que não cabe fica
    apagado com o motivo), rota `PATCH /organizations/:id/plan` (liberada em somente leitura) e o
    seed com os cinco planos (hoje `npm run db:seed:demo` atualiza um banco que já tem o seed; o antigo "Pro"
    virou "Rede"). Sem mudança no banco. **Revisto em 2026-11-27** (item 32): os limites passaram a
    ser lojas e funcionários, com uma só empresa por assinatura, e os preços mudaram.

18. [ ] **Pensar como seria a role de suporte**, para as pessoas que trabalham no suporte da
    empresa (pedido do usuário, 2026-10-21). Ponto de partida: já existe `platformRole =
    SUPPORT`, mas hoje ele só **consulta** a área `/plataforma` (organizações, planos, usuários e
    notificações); quem altera é o `SUPERADMIN`. Perguntas a responder:
    - O suporte precisa ver os dados de dentro de uma distribuidora (vendas, caixa, clientes)
      para ajudar? Hoje não vê: o acesso a lojas é só por vínculo de dono/gerente/atendente.
    - Se vir, é somente leitura? Precisa de autorização do dono antes (LGPD: os clientes da
      distribuidora são dados dela)? Fica registrado quem do suporte acessou o quê e quando?
    - O suporte pode fazer ações pelo cliente (reenviar convite, destravar conta, ajustar a
      assinatura) ou isso continua só com o `SUPERADMIN`?
    - Mudar isso mexe em permissões (`TenantGuard`) e talvez no banco: exige aprovação.

23. [x] **Descontos e indicação (marketing)** (pedido do usuário, 2026-10-30). **Decidido pelo
    usuário:**
    - Dois jeitos de indicar: **dono de distribuidora** indica outro (os dois ganham desconto) e
      **representante** (não usa o sistema) indica um potencial cliente e recebe dinheiro por Pix,
      pago à mão pela plataforma.
    - Desconto **percentual** (20% por 2 meses depois do trial), **acumula** (até 12 meses); quem
      é indicado por representante também ganha. **Mudou em 2026-12-14** (decidido pelo usuário,
      item 40): quem se cadastra com código ganha 30% só na 1ª mensalidade; quem indica também
      ganha 30% em 1 mensalidade por indicação paga. A comissão do representante é **proporcional ao
      plano** que o indicado assinar (para incentivar planos maiores). **Mudou em 2026-11-27**
      (decidido pelo usuário): virou valor fixo por plano, um de assinatura e outro de compra, em
      Plataforma › Comissões (ver item 31).
    - **Desconto de quem indicou e comissão só valem quando o indicado paga a 1ª mensalidade.**
    - Código único por pessoa, informado só no cadastro (o link `/cadastro?ref=` já preenche).
    **Feito (2026-10-30):** tela "Indique e ganhe" (menu do usuário), selo de desconto ao lado do
    sino, Plataforma › Indicações (painel e lista) e › Representantes, tabelas novas (migration
    `20261030000000_referrals`). Enquanto o Asaas não existe, "pagou" = a plataforma pôr a
    assinatura em Ativa. **Falta (com a Fase 10, Asaas):** o webhook do pagamento confirmar a
    indicação e a cobrança aplicar o desconto no valor (avançando os meses usados). Cupons avulsos
    de campanha não foram pedidos.

24. [x] **Gerente geral** (pedido do usuário, 2026-10-30: dar gerente loja por loja não mostra o
    painel da empresa). **Decidido pelo usuário:** papel da empresa, só o dono nomeia; gerente em
    todas as lojas (também as novas), com painel da empresa, equipe (convida, muda papéis e remove
    atendentes e gerentes, sem mexer em donos nem dar o papel de dono) e edição de lojas; sem dados
    da empresa, assinatura, criar/excluir loja nem removidos. **Feito (2026-10-30):** migration
    `20261030010000_general_manager` (`Membership.isGeneralManager`), botão "Tornar gerente geral"
    na Equipe e as telas da empresa liberadas para ele.

### Lacunas menores já conhecidas

19. [x] **Ver e reativar excluídos pela tela.** "Cliente" aqui era o **cliente da distribuidora**
    (`tb_customers`, quem compra no fiado): excluído sumia da lista e só voltava pela API. Os dados
    nunca se perdem (soft delete). **Pedido do usuário (2026-10-30):** tela para ver os dados
    excluídos **nos dois casos**: o cliente da distribuidora e o cliente do SaaS (o dono, na área
    `/plataforma`). **Feito (2026-10-30), sem mudar o banco:**
    1. **Clientes** (gerente e dono): "Mostrar só os excluídos" em Clientes e fiado, com telefone,
       endereço, data da exclusão, histórico e Reativar (`GET /customers?deleted=true`).
    2. **Lojas** (dono): "Mostrar as lojas excluídas" em Lojas, com Reativar
       (`GET /stores/deleted`, `POST /stores/:id/restore`); vale o limite de lojas do plano, e os
       donos atuais ganham acesso à loja reativada. **Equipe** (dono): "Mostrar quem foi removido"
       em Equipe, com as lojas e papéis que a pessoa tinha ao sair; Reativar devolve exatamente
       esses acessos (`GET /members/removed`, `POST /members/:membershipId/restore`).
    3. **Plataforma:** o detalhe da organização mostra as lojas excluídas (com a data) e a lista
       Pessoas (quem tem acesso, quem foi removido e contas desativadas); em Planos, "Mostrar os
       planos excluídos" com Reativar (`GET /platform/plans/deleted`,
       `POST /platform/plans/:id/restore`). Organização, empresa e usuário continuam **sem
       exclusão** (não há o que reativar); o usuário só é desativado/ativado em Usuários.
    Tipo de vasilhame continua voltando só pelo aviso ao recriar com o mesmo nome.
20. [ ] O motivo do ajuste de inventário vai só para o log do servidor; não fica gravado.

28. [ ] **O proxy do frontend só roda em `/`** (encontrado em 2026-11-02). Em `src/proxy.ts`, o `\.`
    do `matcher` está numa string comum e vira "qualquer caractere", então as outras páginas não
    passam pelo proxy: sem sessão, `/selecionar` só vai para o login depois que a chamada à API
    falha, e logado, `/login` e `/cadastro` abrem em vez de ir para o sistema. Não é falha de
    segurança, porque o backend valida cada chamada. A correção é trocar por `\\.` e testar os
    fluxos de entrada.

21. [x] adicionar mais emails. **Feito (2026-10-30):** além de redefinir senha, convite e lembrete
    do teste/carência, o sistema manda **boas-vindas** no cadastro (fim do teste e primeiros
    passos), **senha alterada** (troca, redefinição e primeira senha do convite: aviso de
    segurança), **teste terminou** e **carência terminou** (no dia seguinte, avisando o modo
    somente leitura) e **indicação confirmada** (para quem indicou, com os meses de desconto).
    `npm run mail:test -- seu@email.com` envia todos de exemplo.
    **Falta, com o Asaas (Fase 10):**
    - **Pagamento confirmado / recibo** (valor, plano, período, link da fatura).
    - **Pagamento falhou ou venceu** (cartão recusado, Pix não pago), com o link para pagar.
    - **Plano alterado** (plano novo, valor e a partir de quando vale).
    - **Assinatura cancelada** (o que continua liberado e como voltar).
    - O "teste terminou" e o "carência terminou" passam a levar o botão direto para pagar.
    **Talvez depois:** resumo semanal para o dono (faturamento, fiado em aberto, estoque baixo),
    só se os primeiros clientes quiserem.
21. [x] revisar termos de uso e privacidade
22. [x] adicionar whatsapp e instagram
23. [x] ao convidar uma pessoa, ter a opcao de dar acesso a todas as lojas de uma vez. **Feito
    (2026-11-06):** em Equipe › Convidar pessoa, com 2 lojas ou mais, aparece "Todas as lojas (N)",
    que marca todas (as já marcadas mantêm o papel), e um seletor que põe o mesmo papel em todas.
    Só na tela: o backend já recebia a lista de lojas. Vale para as lojas ativas no momento do
    convite; as criadas depois só entram sozinhas para o gerente geral.

24. [ ] SEO. **Feito (2026-11-18):** `robots.txt` (bloqueia a área logada, `/api/` e as telas de
    senha), `sitemap.xml` (apresentação, cadastro, Central de Dúvidas com cada artigo, termos e
    privacidade; os artigos da Plataforma ficam fora e com `noindex`), endereço canônico em cada
    página pública (`/login?next=` e `/cadastro?ref=` apontam para a página sem o parâmetro),
    descrição em cada uma, imagem de compartilhamento gerada (`app/opengraph-image.tsx`, usada pelo
    WhatsApp e redes sociais) e dados estruturados na apresentação (empresa, sistema com o preço de
    cada plano e perguntas frequentes). Regras em `src/lib/seo.ts`. **Falta (com o usuário):**
    - Comprar o domínio e preencher `SITE_URL` no ambiente do frontend (também no build).
    - Com o site no ar, cadastrar o domínio no **Google Search Console**, confirmar a posse e
      enviar `https://<domínio>/sitemap.xml`. Conferir a apresentação no Teste de pesquisa
      aprimorada (https://search.google.com/test/rich-results).
    - Opcional: um ícone próprio (`app/icon.svg`) para aparecer ao lado do site no Google, e o
      título principal da apresentação citar "sistema para distribuidora de bebidas" (hoje só o
      título da aba e a imagem citam).
25. [x] CACHE
26. [x] votacao nas notificacoes e marcar todas como lidas. **Feito (2026-11-18):**
    - **Marcar todas:** `POST /me/notifications/read-all` (só as publicadas e não expiradas; as já
      lidas mantêm a data) e o botão "Marcar todas como lidas" na tela Notificações e no sino.
    - **Enquete:** tipo Enquete em Plataforma › Notificações, com 2 a 10 opções, prazo para votar
      obrigatório e "Permitir mais de uma resposta" (como no WhatsApp). Qualquer pessoa vota e muda o
      voto até o prazo (`PUT /me/notifications/:id/vote`); quem votou vê o resultado na hora, quem
      não votou só depois do prazo; a plataforma vê os totais na lista, sem saber quem votou em quê.
      Tabelas novas `tb_notification_poll_options` e `tb_notification_poll_votes` (migration
      `20261118000000_notification_polls`, aprovada pelo usuário).
27. [x] loja 100% gratis. **Feito (2026-11-22):** situação **Isenta** da assinatura, posta pela
    plataforma em Organizações › Ajustar a assinatura: plano escolhido (ex.: Básico, os limites
    valem), data limite ou "Acesso vitalício", e motivo (só a plataforma vê). Acesso completo sem
    cobrança; passou da data, somente leitura. A isenta não troca de plano sozinha e não confirma
    indicação. A tela Assinatura mostra "Isenta até ..." ou "acesso vitalício" e avisa 15 dias antes
    do fim. A página de apresentação oferece o **pagamento único sem mensalidade** pelo WhatsApp.
    Migration `20261122010000_subscription_exempt` (aprovada pelo usuário). **Ideias para depois:**
    e-mail avisando o fim da isenção (como o do fim do teste); na Fase 10 (Asaas), nunca criar
    cobrança para a isenta.
28. [x] de onde veio o pedido (balcao, ifood, ze delivery, anotai, whatsapp). **Feito (2026-11-22):**
    toda venda tem uma origem (PDV, Lançar venda antiga e Fechar comanda), com a padrão (Balcão) já
    marcada. A lista é editável por empresa em Configurações › Origens da venda (gerente ou
    dono: criar, renomear, escolher a padrão, excluir e reativar). O histórico de vendas tem a
    coluna e o filtro por origem, o detalhe da venda mostra a origem, e o painel da loja e da
    empresa tem a tabela "Por origem (este mês)" (vendas, faturamento, parte de cada uma, ticket
    médio e lucro vendido). Vendas antigas ficam "Sem origem". Migration
    `20261122000000_sale_channels` (aprovada pelo usuário). **Ideia para depois:** taxa de cada
    aplicativo (o iFood cobra comissão) para mostrar o lucro líquido por origem.

29. [ ] ter a certeza de que o desconto apenas sera aplicado quando o outro cliente pagar a primeira mensalidade
30. [ ] melhor gerenciamento dos fornecedores (pedido do usuário, 2026-11-24). **Feito o mínimo**
    (decidido pelo usuário, 2026-11-24, para não fugir da ideia do sistema): cadastro de fornecedores
    **só com o nome** (Configurações › Fornecedores; criar, renomear, excluir, reativar), escolha
    **opcional** do fornecedor em "Enviar ao fornecedor"/"Receber do fornecedor", filtro e coluna em
    Movimentações e a aba Vasilhames › Fornecedores com o **saldo de cascos** por fornecedor e tipo
    (recebidos − enviados, por loja). Migration `20261124100000_suppliers` (aprovada pelo usuário).
    O fornecedor **não tem login nem papel**: é só um nome na lista. O resto fica **adiado**: retomar
    só se clientes reais pedirem. Ideias que ficaram de fora:
    - Mais dados no cadastro (CNPJ, telefone/WhatsApp, contato, observação).
    - Fornecedor na **entrada de mercadoria** (Estoque › Entrada).
    - **Preço do casco por fornecedor** (quanto o fornecedor cobra pelo casco não devolvido) e
      **custo da mercadoria** por fornecedor (último preço pago, para comparar).
    - Saldo somado da empresa (hoje é por loja) e um resumo por fornecedor (compras do mês).
    Qualquer um desses muda o schema: **pedir aprovação**.

    31. [x] "comprar"o sistema ao inves de assinatura mensal, e caso a pessoa ja tenha comprado o sistema ate um nivel especifico, cobrar somente a diferenca entre o proximo nivel que a pessoa quer
        **Feito (2026-11-27), decidido pelo usuário:** preço único = **36 mensalidades**
        (`Plan.purchasePriceInCents`, editável em Plataforma › Planos), compra **para sempre**. Enquanto
        o Asaas não existe: pedido em Assinatura › Comprar o sistema (`PlanPurchase`, `PENDING`),
        pagamento combinado pelo WhatsApp e confirmação em Plataforma › Compras (`PAID` → conta Isenta
        vitalícia com o plano). Subir de plano paga a **diferença pelos preços de hoje**; não existe
        descer nem reembolso. A página de apresentação mostra os preços únicos. Migration
        `20261127100000_plan_purchases` (aprovada pelo usuário). **Na Fase 10 (Asaas):** cobrar o
        pedido pelo gateway e confirmar pelo webhook, no lugar da confirmação manual. **Mensalidades já
        pagas não abatem do preço único** (decidido pelo usuário, 2026-11-27: quem assinava e compra paga
        o preço cheio). **A compra confirma a indicação** (decidido pelo usuário, 2026-11-27): o cliente
        que indicou ganha o desconto de sempre e o representante, a comissão de compra do plano. A
        comissão do representante virou **valor fixo por plano**, um para assinatura e outro para
        compra (Plataforma › Comissões; o percentual por representante saiu), e é uma só por
        indicação.

    32. [x] modificar para ser apenas uma empresa/franquia (mantendo os cnpj diferentes entre as lojas fisicas), os planos agora serao divididos por numero de lojas fisicas e numero de funcionarios.
        **Feito (2026-11-27), decidido pelo usuário:** uma só empresa por assinatura ("Nova empresa"
        saiu; cada loja continua podendo ter CNPJ próprio) e planos por lojas e funcionários
        (`maxStores`, `maxEmployees`): Trial 3 lojas/30, Essencial R$ 99 1/7, Básico R$ 179 2/15,
        **Avançado** R$ 249 3/25 (plano novo), Profissional R$ 499 10/60 e Rede R$ 999 30/200.
        Funcionário = quem tem acesso a alguma loja, inclusive convidado que não entrou; o
        responsável pela assinatura não conta. Convidar, reativar pessoa, criar e reativar loja além
        do limite → 409; a troca de plano confere os dois. Assinatura mostra o uso ("2 de 3 lojas · 5
        de 25 funcionários"). Migration `20261127000000_plan_store_employee_limits` (aprovada pelo
        usuário) e Termos de Uso na versão 2026-11-27.

    33. [ ] Login para o representante (pedido do usuário, 2026-11-27): ver as lojas que usaram o
        código dele, cadastrar a chave Pix para receber, e a plataforma paga.
        **Feito (2026-11-27):** portal do representante em `/representante`, liberado pela plataforma
        em Representantes › coluna Portal (convite por e-mail; "Tirar acesso"). Mostra o código e o
        link para divulgar, os totais, e das distribuidoras indicadas só o nome, a data e a situação,
        com a comissão a receber ou paga. A chave Pix se troca com a senha, com e-mail de aviso e a
        marca "Trocada pelo representante" para a plataforma conferir antes do Pix. O pagamento
        continua manual ("Pix enviado" em Indicações). Migration `20261127210000_representative_portal`
        (aprovada pelo usuário). **Fica para depois:** pagar a comissão pelo próprio sistema (Pix
        pelo Asaas, com a Fase 10) e um e-mail avisando o representante quando o Pix sai.

      34. [ ] ter a certeza de que a cobranca recorrente sera desativada ao "comprar" o sistema
      35. [x] salario de funcionarios e despesas extras do mes para calcular o lucro de verdade da loja
          **Feito (2026-12-02).** O dono anota em Equipe o salário e os encargos de cada pessoa, e cada
          loja tem Menu › Despesas com aluguel, água, luz, internet etc. por mês; o sistema mostra o
          lucro das vendas e o lucro depois das despesas (na loja, no Início e no Painel da empresa).
          Migration `20261202000000_employees_expenses` (aprovada pelo usuário).
          **Decidido pelo usuário (2026-12-02):**
          - Salários, contas da loja e o lucro depois das despesas: **só o dono** vê e lança. Gerente
            e gerente geral continuam vendo só o lucro das vendas.
          - O valor **repete até mudar**: vale do mês informado em diante, e a tela diz de que mês ele
            vem ("repetido de novembro").
          - O mês em andamento **desconta o mês inteiro** ("faltam R$ X para cobrir as despesas").
          - Funcionário de **uma loja só** pesa nela; de **mais de uma loja**, vira **custo da
            empresa** (não entra em nenhuma loja, só no painel da empresa).
          - Encargos (FGTS, 13º, férias, vale-transporte) em **R$ ou % do salário**; o de % se
            recalcula quando o salário muda. Não é folha de pagamento.
          - **Todo mundo que trabalha fica em Equipe**, mesmo sem acesso ao sistema (faxineira,
            entregador), com a função da pessoa.
          - Nem todos são CLT: quem recebe **por diária** tem o valor pago lançado no dia, pelo
            **dono ou pelo gerente**. A diária pesa **na loja em que a pessoa trabalhou**.
          - Diária paga com dinheiro da gaveta **lança a sangria** junto ("Paguei com dinheiro do
            caixa"); cancelar devolve.
          - O gerente vê e lança só as diárias da loja dele e cadastra só diaristas dela; quem não tem
            acesso é cadastrado pelo dono e pelo gerente geral.
          - Quem não tem acesso ao sistema **conta no limite de funcionários do plano** (para manter a
            integridade dos dados; o usuário ajusta os limites dos planos se precisar).
          **Ideias para depois (só com pedido):** taxa da maquininha calculada sozinha por forma de
          pagamento, despesa da empresa que não é de nenhuma loja (contador) e gráfico do lucro final
          mês a mês.

          36. [x] melhorar a minha area de admin (e poder criar outros admins)
              **Feito (2026-12-02).** Plataforma › Administradores (PIN + código por e-mail) e Plataforma ›
              Painel, com gráficos. Sem mudança no banco.
              **Decidido pelo usuário (2026-12-02):**
              - O sócio é administrador **igual** ao usuário; a conta do administrador **mais antigo fica
                protegida** (ninguém a desativa nem tira o papel dela).
              - Criar administrador, trocar o papel ou tirar o acesso de um exige **PIN** (um só, no `.env`,
                que só o usuário sabe) **e código por e-mail** (6 dígitos, 10 minutos), com throttler.
              - Dashboard: distribuidoras por situação, estado e cidade, receita, conversão, representantes
                e origem. De cada distribuidora, só a **última venda e quantas vendas em 30 dias** (nunca
                faturamento, lucro nem clientes; entra na Política de Privacidade). O **Suporte** vê, menos
                dinheiro e comissões. Estados em **barras com %** (mapa do Brasil depois).
              **Falta você:** preencher `PLATFORM_ADMIN_PIN` no `backend/.env` e reiniciar o backend.
              **Primeiro administrador (decidido pelo usuário, 2026-12-02):** `npm run db:seed` agora cria **só**
              ele, com `PLATFORM_ADMIN_NAME`, `PLATFORM_ADMIN_EMAIL` e `PLATFORM_ADMIN_PASSWORD` (senha
              temporária, trocada depois em Minha conta) do `.env`. Sem a senha, mostra o
              link para criar a senha), e serve para produção. Os dados de demonstração foram para
              `npm run db:seed:demo`, que nunca roda em produção. Os **planos** o administrador cria em
              Plataforma › Planos (inclusive o de teste, R$ 0); até existir um, o cadastro responde "Nenhum
              plano disponível para o cadastro".
              **Filtro e pergunta do cadastro (pedido do usuário, 2026-12-02). Feito.** O Painel filtra por um
              mês, por intervalo de datas, pelos últimos 3, 6 ou 12 meses e por este ano. O cadastro pergunta
              como a pessoa conheceu o sistema (**obrigatória**, decidido pelo usuário), e o Painel mostra as
              respostas com a conversão de cada uma. Migration `20261202100000_organization_discovery`
              (aprovada pelo usuário). Os links de representante copiados antes disso continuam valendo, mas
              não marcam a resposta sozinhos.

37- nota fiscal do dono da distribuidora por email
38 - resetar senha caso pessoa tenha esquecido, e tambem tenha perdido acesso ao email (com email de confirmacao no admin)
    - **Feito em 2026-12-14.** Plataforma › Usuários › Redefinir senha (administrador e suporte, decidido
      pelo usuário). Confirma só com o código mandado ao e-mail de quem pede (sem PIN). A senha vira
      `SenhaDistribuidora123!` e a pessoa é obrigada a criar uma nova no primeiro acesso (coluna
      `User.mustChangePassword`, migration `20261214100000_user_must_change_password`, aprovada pelo
      usuário; tela `/trocar-senha`). Regras no `CLAUDE.md` ("Senha redefinida pela plataforma").
39 - pensar em comissao melhores, sem cair em golpes
    - **Decidido em 2026-12-16 (falta implementar; fazer junto com o Asaas, Fase 10).** O representante
      ganha o valor das **3 primeiras mensalidades** do cliente indicado, pago em parcelas conforme o
      cliente paga. Isso dá 25% do primeiro ano, perto da mediana do mercado (20% a 30% por uns 12 meses).
      Por plano: Essencial R$ 297, Básico R$ 537, Avançado R$ 747, Profissional R$ 1.497, Rede R$ 2.997.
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
    - **Precisa mudar o banco (pedir aprovação antes):** guardar cada parcela da comissão, com valor, mês do
      pagamento que a gerou, quando foi liberada e quando o Pix foi enviado. Hoje a comissão é uma só,
      liberada no 1º pagamento (`confirmReferral` em `referral-rewards.ts`).
    - Telas a mudar: Plataforma › Indicações ("Pix enviado" por parcela), o portal do representante (a
      receber, liberado e pago) e os artigos da Central de Dúvidas.
    - **Antes de pagar:** confirmar com o contador o imposto da comissão para pessoa física (INSS e IR por
      recibo, ou nota se o representante for MEI) e a taxa do Asaas. Entra na lista "Antes de cobrar de
      verdade".
40-  remover os dois meses de 20% de desconto, e colocar 30% no primeiro mes
    - **Feito em 2026-12-14.** Quem se cadastra com código ganha **30% na 1ª mensalidade** depois do
      teste (`REFERRED_DISCOUNT_*` em `backend/src/referrals/referral-rules.ts`). Quem indica também
      ganha 30% em 1 mensalidade (`REFERRER_DISCOUNT_*`). Quem já tinha ganhado desconto fica com os 2
      meses de 20% que ganhou. As regras da API passaram a trazer os dois descontos (`referredPercent`,
      `referredMonths`, `referrerPercent`, `referrerMonths`), e as telas, a página de apresentação e a
      Central de Dúvidas foram atualizadas.41 - termos de uso e politica de privacidade atualizados (2026-12-16)
    - **Feito:** os textos (`frontend/src/content/legal.ts`, versão `2026-12-16`) passaram a contar o que o
      sistema já faz: compra do sistema, troca de plano, senha provisória do suporte, enquetes, vales,
      celular, WhatsApp, quem da equipe da plataforma vê o quê, registros de acesso (Marco Civil) e
      fornecedores fora do Brasil. Decisões do usuário: desistência da compra em **7 dias** com o valor
      inteiro de volta; reajuste da mensalidade com **30 dias** de aviso (quem comprou não paga mais);
      se o serviço acabar, **90 dias** de aviso e cópia dos dados, sem reembolso; contas antigas **não**
      aceitam de novo (aviso no sistema). Os dados da empresa vêm das variáveis `LEGAL_*` do `.env` do
      frontend.
    - **Falta:**
      - **Revisão de um advogado** antes de cobrar de verdade (os textos são um modelo).
      - **Desfazer uma compra paga** (desistência em 7 dias): hoje não tem botão; a plataforma devolve
        o Pix e ajusta a organização à mão. Um botão de verdade precisa de uma situação nova no pedido
        (`PlanPurchaseStatus`), ou seja, mudança no banco (pedir aprovação), e deve cancelar a comissão
        do representante ainda não paga.
      - **Cópia dos dados da distribuidora** (portabilidade e encerramento do serviço): não existe
        exportação; hoje seria feita à mão a pedido.
      - Ao publicar esta versão para contas que já existem: criar em Plataforma › Notificações um aviso
        de que os termos mudaram, com a data.
