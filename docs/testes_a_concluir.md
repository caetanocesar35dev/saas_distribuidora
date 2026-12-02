# Testes a concluir

Só o que ainda **não foi marcado** em [testes.md](testes.md), copiado em 2026-12-02 (50 itens). As
seções têm o mesmo nome e número de lá. Marque aqui o que for testando.

Logins do seed, todos com a senha `123456`: `dono@exemplo.com`, `gerente@exemplo.com`,
`funcionario@exemplo.com`, `admin@plataforma.com` e `representante@exemplo.com`.

| Seção | Faltam |
|---|---|
| 2. Dono | 4 |
| 5. Comandas | 1 |
| 7. Clientes e fiado | 1 |
| 8. Estoque, produtos e vasilhames | 1 |
| 9. Permissões | 1 |
| 10. Assinatura e plataforma | 5 |
| 10a. Indicação e descontos | 15 |
| 10b. Página de apresentação e contato | 4 (2 só com o site no ar) |
| 10c. Funcionários, despesas e diárias | 13 |
| 11. Geral | 5 |

## 2. Dono (`dono@exemplo.com`)

- [ ] Convidar um funcionário (o link aparece no log do backend), mudar o papel dele por loja e
  revogar o acesso.
- [ ] Planos por lojas e funcionários (2026-11-27): em Assinatura aparecem Essencial (1 loja · até 7
  funcionários), Básico (até 2 lojas · 15), Avançado (até 3 lojas · 25), Profissional (até 10 · 60)
  e Rede (até 30 · 200), e a linha "Em uso" mostra, por exemplo, "2 de 3 lojas · 3 de 30
  funcionários" (o dono não conta). Com 2 lojas, o Essencial fica apagado com "Permite 1 loja(s) e
  você tem 2.". O menu do Painel da empresa não tem mais "Nova empresa".
- [ ] Limite de funcionários: pela plataforma, pôr a organização de teste num plano com poucos
  funcionários (ou editar o plano para 3). Em Equipe, convidar até encher; o próximo convite mostra
  "a equipe já está completa". Dar outra loja a quem já está na equipe continua funcionando.
  Remover alguém, convidar outra pessoa e tentar reativar o removido: mostra o mesmo aviso.
- [ ] Limite de lojas: com o plano no limite, "Nova loja" e reativar uma loja excluída mostram "O
  plano ... permite ... loja(s)".

## 5. Comandas

- [ ] Lançar o mesmo produto duas vezes (ex.: Brahma latão): soma na mesma linha, com contador − / +.
  Mudar o contador muda o total e o estoque; passar do estoque avisa "Estoque insuficiente". Com
  fardo ("+ fardo"), aparecem um contador para o fardo e outro para as unidades.

## 7. Clientes e fiado

- [ ] Emprestar vasilhame; devolver na mesma loja (funciona) e em outra loja (recusado).

## 8. Estoque, produtos e vasilhames (gerente ou dono)

- [ ] Fornecedores: em Menu › Configurações › Fornecedores, cadastrar "Ambev", renomear, excluir e
  reativar em "Mostrar só os excluídos". Em Vasilhames, "Receber do fornecedor" 10 Litrão escolhendo
  Ambev e "Enviar ao fornecedor" 4. A aba Fornecedores mostra Recebidos 10, Enviados 4 e "A loja deve
  6 cascos"; enviando mais 8, vira "O fornecedor deve 2 cascos". Envio sem fornecedor ("Não
  informar") continua funcionando e fica fora do saldo. Em Movimentações, a coluna "Cliente ou
  fornecedor" mostra Ambev e o filtro de fornecedor mostra só as trocas com ele. Como atendente:
  escolhe o fornecedor e vê a aba, mas não vê Configurações.

## 9. Permissões (entrar com cada papel) 

- [ ] Como gerente geral, em Equipe: convidar um atendente e mudar o papel dele funcionam; a opção
  "Dono" não aparece; no cartão do dono não há botões.

## 10. Assinatura e plataforma (`admin@plataforma.com`)

- [ ] Voltar a organização para "ativa": o acesso completo volta sozinho, sem recarregar a página.
- [ ] Como dono (responsável), em Assinatura › Comprar o sistema: o Essencial fica apagado com 2
  lojas; "Quero comprar" no Básico e "Fazer o pedido": aparece "Pedido esperando pagamento" com o
  valor e o WhatsApp (mensagem com o plano, o valor e a empresa). Pedir o Avançado cancela o do
  Básico. "Cancelar pedido" tira o aviso. Como outro dono ou gerente, a parte de compra não aparece.
- [ ] Como `admin@plataforma.com`, em Plataforma › Compras: o pedido aparece em "Esperando
  pagamento"; "Pagamento recebido" deixa a organização Isenta (vitalícia) com o plano e o motivo
  "Comprou o plano Básico (R$ 6.444,00 em ...)". Voltando como dono: Assinatura mostra "Sem
  mensalidade: você comprou o plano Básico", sem os planos mensais, e a parte vira "Subir de plano
  pagando a diferença": o Avançado mostra R$ 2.520,00 (8.964 − 6.444) e o Essencial fica apagado.
  Confirmar o pedido do Avançado muda o plano. Em Plataforma › Planos, a coluna "Para comprar" e o
  campo "Preço para comprar" no Editar.
- [ ] Comissões (Plataforma › Comissões, como `admin@plataforma.com`): os planos pagos aparecem com
  a mensalidade, o preço para comprar e os dois valores (começam em meia mensalidade: Básico R$ 89,50
  nos dois), com "50% da mensalidade" e "1,4% da compra" embaixo; o Trial não aparece. Mudar um valor
  acende o "Salvar"; salvar mostra "Comissões do Básico salvas.". Como suporte, os campos e o botão
  ficam apagados. Em Representantes, o cadastro não pede mais a comissão (%).
- [ ] Compra confirma a indicação: cadastrar uma conta com o código de um representante, pedir a
  compra do Básico e confirmar em Compras. Em Indicações, a linha fica Confirmada com a comissão de
  compra do Básico e "A pagar · compra do Básico"; pedir e confirmar a diferença para o Avançado não
  muda a comissão. Pondo um plano com comissão R$ 0, a indicação confirma com "Sem comissão" e sem o
  botão "Pix enviado".

## 10a. Indicação e descontos

- [ ] Como dono (`dono@exemplo.com`), abrir Menu do usuário › Indique e ganhe: aparecem o código, o
  link e os botões Compartilhar no WhatsApp (abre o WhatsApp com a mensagem pronta), Copiar link e
  Copiar código. Como gerente, o item não aparece no menu.
- [ ] Abrir o link copiado numa janela anônima: o cadastro abre com o código já preenchido. Criar a
  conta (nova) com ele.
- [ ] Digitar um código que não existe no cadastro: aparece "Código de indicação não encontrado." e
  a conta não é criada.
- [ ] Na conta nova (a indicada), aparece o selo verde "-20%" ao lado do sino; clicando, mostra 2
  meses com 20% de desconto.
- [ ] De volta ao dono, em Indique e ganhe › Quem você indicou: a conta nova aparece como "Aguardando
  o 1º pagamento", e o dono ainda não ganhou desconto.
- [ ] Como `admin@plataforma.com`, em Organizações, abrir a conta nova (a seção Indicação mostra
  quem indicou) e pôr a Situação em Ativa. A indicação vira "Confirmada" e o dono ganha 2 meses
  (o selo aparece para ele).
- [ ] Em Plataforma › Representantes, cadastrar um representante (telefone, chave Pix, código
  próprio). Tentar repetir o código de um cliente ou de outro representante: é recusado.
- [ ] Criar uma conta com o código do representante, escolher (ou pôr pela plataforma) o plano
  Profissional e pôr em Ativa: em Plataforma › Indicações, a comissão aparece com o valor de
  "Comissão quando assina" do Profissional (em Plataforma › Comissões; começa em R$ 249,50), "A
  pagar · assinatura do Profissional". Clicar em Pix enviado: passa para "Pago em ..." e para Já pago
  no painel.
- [ ] **Portal do representante:** em Representantes, coluna Portal, clicar em Convidar, informar
  um e-mail seu e enviar. A coluna mostra "Convite enviado". Chega o e-mail "Seu acesso ao portal do
  representante" com o botão para criar a senha; criar a senha e entrar: cai direto em
  `/representante`, com o código, o link, os totais e as distribuidoras que usaram o código (só nome,
  data e situação, sem CNPJ nem contato). Em Representantes, a coluna passa para "Ativo".
- [ ] No portal, Trocar chave Pix com a senha errada: aparece "Senha incorreta." e nada muda. Com a
  senha certa: a chave muda, chega o e-mail "Sua chave Pix foi alterada" (só com o fim da chave) e,
  como `admin@plataforma.com`, a chave aparece com "Trocada pelo representante em ..." em
  Representantes e no "Pix enviado" de Indicações. Editar a chave pela plataforma apaga o aviso.
- [ ] Tirar acesso (coluna Portal) com o portal aberto em outra janela: ao recarregar, ele mostra
  "Área restrita". Convidar de novo devolve o acesso. Excluir o representante também fecha o portal;
  reativar devolve. Pelo seed, dá para entrar direto com `representante@exemplo.com` (senha do
  seed).
- [ ] Com o portal liberado, abrir Editar no representante: o e-mail fica travado (é o login).
  Convidar para o mesmo e-mail de outro representante: é recusado.
- [ ] Cancelar uma indicação (ícone de proibido, com motivo): os meses de desconto dela somem. Uma
  comissão já paga não pode ser cancelada.
- [ ] Conferir o painel de Indicações: totais, representantes, clientes que mais indicam e
  organizações com desconto a usar; filtros da lista (situação, origem, representante, comissão).
- [ ] Excluir o representante e tentar criar uma conta com o código dele: aparece "Código de
  indicação não encontrado." Depois, marcar "Mostrar os representantes excluídos", Reativar e criar
  a conta de novo com o mesmo código: agora é aceito.

## 10b. Página de apresentação e contato

- [ ] Em Dúvidas: os dois canais aparecem no topo e no fim de cada artigo. Buscar "suporte" acha o
  artigo "Como falar com o suporte".
- [ ] Sem login, abrir `/robots.txt` (bloqueia `/loja/`, `/empresa/` etc. e aponta o sitemap) e
  `/sitemap.xml` (apresentação, cadastro, Dúvidas e cada artigo, termos, privacidade; nada da área
  logada nem os artigos da Plataforma).
- [ ] Mandar o link do site no WhatsApp: aparece a imagem com o nome e "Sistema para distribuidora
  de bebidas" (só funciona com o site no ar, num domínio público).
- [ ] Com o site no ar: colar o endereço no Teste de pesquisa aprimorada do Google
  (search.google.com/test/rich-results) e ver a organização, o sistema e as perguntas frequentes
  reconhecidos, sem erro.

## 10c. Funcionários, despesas e diárias

Como dono (`dono@exemplo.com`), salvo onde diz outro papel.

- [ ] Menu › Despesas: lançar Aluguel e Luz com "De ... em diante". Ir para o mês seguinte com a seta:
  os dois repetem ("repetido de ..."). Mudar a Luz no mês seguinte: o mês atual não muda.
- [ ] Lançar "Conserto" com "Só em ...": aparece no mês e não no seguinte.
- [ ] Encerrar uma conta: some do mês seguinte em diante e continua nos anteriores. Excluir: some de
  todos os meses; reativar em Mostrar as excluídas devolve.
- [ ] O cartão Lucro depois das despesas = Lucro das vendas − Despesas do mês; negativo, a faixa diz
  quanto falta e a barra mostra quanto já foi coberto. O mesmo resumo aparece no Início.
- [ ] Equipe › Cadastrar funcionário sem acesso (faxineira, uma loja): aparece em Sem acesso ao sistema
  e o uso em Assinatura sobe 1. No limite do plano, cadastrar é recusado.
- [ ] Equipe › Salário e custos: lançar salário e FGTS (já sugere 8%). Mudar o salário: o FGTS muda
  junto. O custo aparece em Despesas da loja, na parte Funcionários.
- [ ] Dar à pessoa acesso a uma segunda loja: o custo sai da loja e vai para Custos da empresa no Painel
  da empresa, só do mês atual em diante (voltar um mês e conferir). Tirar a segunda loja: volta.
- [ ] Remover a pessoa: conta neste mês e não no seguinte. Reativar: volta a contar.
- [ ] Equipe › Dar acesso em quem não tinha: depois do convite, a pessoa sai de Sem acesso e o salário
  continua em Salário e custos.
- [ ] Como `gerente@exemplo.com`: o menu tem Diárias (não Despesas) e não aparecem contas, salários nem
  lucro depois das despesas. Cadastrar um diarista, lançar uma diária marcando "Paguei com dinheiro do
  caixa": o Caixa mostra a saída "Pagamento de diária", sem o nome. Cancelar: o valor volta ao caixa.
- [ ] Lançar duas diárias da mesma pessoa no mesmo dia: aparece o aviso antes de salvar.
- [ ] Como gerente geral: em Equipe, cadastra e edita quem não tem acesso, mas não vê o botão Salário e
  custos; o Painel da empresa não mostra o Lucro depois das despesas.
- [ ] Como `funcionario@exemplo.com`: não há Despesas nem Diárias no menu, e abrir o endereço
  `/loja/.../despesas` mostra que não tem permissão.

## 11. Geral

- [ ] Rodar `npm run mail:test -- seu@email.com` em `backend/` e conferir os 10 e-mails no Gmail e no
  celular (boas-vindas, senha alterada, indicação confirmada, portal do representante e chave Pix são novos;
  o convite e o acesso ao portal vêm nas duas versões).
- [ ] Convidar de novo a mesma pessoa antes de ela criar a senha (por exemplo, para outra loja): o
  segundo e-mail também traz "Criar minha senha e acessar", e o link funciona.
- [ ] Lembretes da assinatura (a rotina roda todo dia às 9h, horário de Brasília): como
  `admin@plataforma.com`, numa organização em teste com e-mail real, pôr o fim do teste para daqui a
  3 dias e esperar as 9h do dia seguinte, ou conferir o texto pelo `mail:test`. Chega "Seu período
  de teste termina em 3 dias" (e, com 1 dia, o de amanhã).
- [ ] Indicação: com um e-mail real no dono que indicou, pôr o indicado em Ativa na plataforma: chega
  "Você ganhou 2 meses com 20% de desconto".
- [ ] notificacoes estao sendo recebidas por pooling ou socket?
