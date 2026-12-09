# Testes a concluir

Só o que ainda **não foi marcado** em [testes.md](testes.md), copiado em 2026-12-02 (72 itens). As
seções têm o mesmo nome e número de lá. Marque aqui o que for testando.

Logins do seed, todos com a senha `123456`: `dono@exemplo.com`, `gerente@exemplo.com`,
`funcionario@exemplo.com`, `admin@plataforma.com` e `representante@exemplo.com`.

| Seção | Faltam |
|---|---|
| 1. Cadastro e acesso | 1 |
| 2. Dono | 4 |
| 5. Comandas | 1 |
| 7. Clientes e fiado | 1 |
| 8. Estoque, produtos e vasilhames | 1 |
| 9. Permissões | 1 |
| 10. Assinatura e plataforma | 5 |
| 10a. Indicação e descontos | 15 |
| 10b. Página de apresentação e contato | 4 (2 só com o site no ar) |
| 10c. Funcionários, despesas e diárias | 16 |
| 10d. Painel e administradores da plataforma | 10 |
| 10e. Comprovante e impressora | 9 (2 só com a impressora) |
| 11. Geral | 4 |

## 1. Cadastro e acesso

- [ ] Como conheceu o sistema (2026-12-02): criar conta sem responder mostra "Diga como você conheceu o
  sistema."; escolher Outro pede para escrever. Copiar o link no portal do representante e abrir numa
  janela anônima: Representante já vem marcado e dá para trocar. O link de Indique e ganhe não marca nada.

## 2. Dono (`dono@exemplo.com`)

- [x] Convidar um funcionário (o link aparece no log do backend), mudar o papel dele por loja e
  revogar o acesso.
- [x] Planos por lojas e funcionários (2026-11-27): em Assinatura aparecem Essencial (1 loja · até 7
  funcionários), Básico (até 2 lojas · 15), Avançado (até 3 lojas · 25), Profissional (até 10 · 60)
  e Rede (até 30 · 200), e a linha "Em uso" mostra, por exemplo, "2 de 3 lojas · 3 de 30
  funcionários" (o dono não conta). Com 2 lojas, o Essencial fica apagado com "Permite 1 loja(s) e
  você tem 2.". O menu do Painel da empresa não tem mais "Nova empresa".
- [x] Limite de funcionários: pela plataforma, pôr a organização de teste num plano com poucos
  funcionários (ou editar o plano para 3). Em Equipe, convidar até encher; o próximo convite mostra
  "a equipe já está completa". Dar outra loja a quem já está na equipe continua funcionando.
  Remover alguém, convidar outra pessoa e tentar reativar o removido: mostra o mesmo aviso.
- [x] Limite de lojas: com o plano no limite, "Nova loja" e reativar uma loja excluída mostram "O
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

- [x] Como gerente geral, em Equipe: convidar um atendente e mudar o papel dele funcionam; a opção
  "Dono" não aparece; no cartão do dono não há botões.

## 10. Assinatura e plataforma (`admin@plataforma.com`)

- [x] Voltar a organização para "ativa": o acesso completo volta sozinho, sem recarregar a página, em até 15
  segundos (ou na hora, ao voltar para a aba do dono). Corrigido em 2026-12-07: antes demorava até 5 minutos.
- [x] Como dono (responsável), em Assinatura › Comprar o sistema: o Essencial fica apagado com 2
  lojas; "Quero comprar" no Básico e "Fazer o pedido": aparece "Pedido esperando pagamento" com o
  valor e o WhatsApp (mensagem com o plano, o valor e a empresa). Pedir o Avançado cancela o do
  Básico. "Cancelar pedido" tira o aviso. Como outro dono ou gerente, a parte de compra não aparece.
- [x] Como `admin@plataforma.com`, em Plataforma › Compras: o pedido aparece em "Esperando
  pagamento"; "Pagamento recebido" deixa a organização Isenta (vitalícia) com o plano e o motivo
  "Comprou o plano Básico (R$ 6.444,00 em ...)". Voltando como dono: Assinatura mostra "Sem
  mensalidade: você comprou o plano Básico", sem os planos mensais, e a parte vira "Subir de plano
  pagando a diferença": o Avançado mostra R$ 2.520,00 (8.964 − 6.444) e o Essencial fica apagado.
  Confirmar o pedido do Avançado muda o plano. Em Plataforma › Planos, a coluna "Para comprar" e o
  campo "Preço para comprar" no Editar.
- [x] Comissões (Plataforma › Comissões, como `admin@plataforma.com`): os planos pagos aparecem com
  a mensalidade, o preço para comprar e os dois valores (começam em meia mensalidade: Básico R$ 89,50
  nos dois), com "50% da mensalidade" e "1,4% da compra" embaixo; o Trial não aparece. Mudar um valor
  acende o "Salvar"; salvar mostra "Comissões do Básico salvas.". Como suporte, os campos e o botão
  ficam apagados. Em Representantes, o cadastro não pede mais a comissão (%).
- [x] Compra confirma a indicação: cadastrar uma conta com o código de um representante, pedir a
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

- [x] Em Dúvidas: os dois canais aparecem no topo e no fim de cada artigo. Buscar "suporte" acha o
  artigo "Como falar com o suporte".
- [x] Sem login, abrir `/robots.txt` (bloqueia `/loja/`, `/empresa/` etc. e aponta o sitemap) e
  `/sitemap.xml` (apresentação, cadastro, Dúvidas e cada artigo, termos, privacidade; nada da área
  logada nem os artigos da Plataforma).
- [ ] Mandar o link do site no WhatsApp: aparece a imagem com o nome e "Sistema para distribuidora
  de bebidas" (só funciona com o site no ar, num domínio público).
- [ ] Com o site no ar: colar o endereço no Teste de pesquisa aprimorada do Google
  (search.google.com/test/rich-results) e ver a organização, o sistema e as perguntas frequentes
  reconhecidos, sem erro.

## 10c. Funcionários, despesas e diárias

Como dono (`dono@exemplo.com`), salvo onde diz outro papel.

- [x] Menu › Despesas: lançar Aluguel e Luz com "De ... em diante". Ir para o mês seguinte com a seta:
  os dois repetem ("repetido de ..."). Mudar a Luz no mês seguinte: o mês atual não muda.
- [x] Lançar "Conserto" com "Só em ...": aparece no mês e não no seguinte.
- [x] Encerrar uma conta: some do mês seguinte em diante e continua nos anteriores. Excluir: some de
  todos os meses; reativar em Mostrar as excluídas devolve.
- [x] O cartão Lucro depois das despesas = Lucro das vendas − Despesas do mês; negativo, a faixa diz
  quanto falta e a barra mostra quanto já foi coberto. O mesmo resumo aparece no Início.
- [x] Equipe › Cadastrar funcionário sem acesso (faxineira, uma loja): aparece em Sem acesso ao sistema
  e o uso em Assinatura sobe 1. No limite do plano, cadastrar é recusado.
- [x] Equipe › Salário e custos (tela única, 2026-12-09): preencher o Salário e clicar em + FGTS (já vem
  8%, mostrando quanto dá em reais) e + Vale-transporte (pôr o valor). "Fixo por mês" soma tudo antes de
  salvar; um clique em Salvar custos fixos grava tudo. Mudar o salário e salvar: o FGTS muda junto. Tirar
  um custo no X e salvar: some deste mês em diante e continua nos anteriores. O custo aparece em
  Despesas da loja, na parte Funcionários, e Ver custos abre a mesma tela.
- [x] Na mesma tela, Lançar pagamento deste mês (ex.: Bônus de R$ 100): aparece em Pagamentos só deste
  mês, entra no Total do mês, não entra em "Fixo por mês" e não aparece no mês seguinte.
- [x] Dar à pessoa acesso a uma segunda loja: o custo sai da loja e vai para Custos da empresa no Painel
  da empresa, só do mês atual em diante (voltar um mês e conferir). Tirar a segunda loja: volta.
- [x] Remover a pessoa: conta neste mês e não no seguinte. Reativar: volta a contar.
- [x] Equipe › Dar acesso em quem não tinha: depois do convite, a pessoa sai de Sem acesso e o salário
  continua em Salário e custos.
- [x] Como `gerente@exemplo.com`: o menu tem Diárias (não Despesas) e não aparecem contas, salários nem
  lucro depois das despesas. Cadastrar um diarista, lançar uma diária marcando "Paguei com dinheiro do
  caixa": o Caixa mostra a saída "Pagamento de diária", sem o nome. Cancelar: o valor volta ao caixa.
- [x] Lançar duas diárias da mesma pessoa no mesmo dia: aparece o aviso antes de salvar.
- [x] Vales (2026-12-09), como `gerente@exemplo.com`: o menu diz Diárias e vales. Em Vales e empréstimos,
  Lançar vale ou desconto › Vale de R$ 50 marcando Saiu do dinheiro do caixa: o Caixa mostra "Vale de
  funcionário" (sem o nome) e a pessoa aparece em Quem deve com R$ 50. Descontar ou devolver › Usar tudo
  o que deve: some de Quem deve. Descontar mais do que deve é recusado. O lucro depois das despesas
  (como dono) não muda.
- [x] Vales, como dono: Equipe › Salário e custos da pessoa mostra Vales e empréstimos com "Deve hoje" e os
  lançamentos de todas as lojas; lançar um empréstimo por lá escolhendo a loja. Cancelar o vale antes do
  desconto é recusado ("Cancele antes o desconto"); cancelar o desconto e depois o vale funciona, e o
  dinheiro do caixa volta.
- [x] Como gerente geral: em Equipe, cadastra e edita quem não tem acesso, mas não vê o botão Salário e
  custos; o Painel da empresa não mostra o Lucro depois das despesas.
- [x] Como `funcionario@exemplo.com`: não há Despesas nem Diárias no menu, e abrir o endereço
  `/loja/.../despesas` mostra que não tem permissão.

## 10d. Painel e administradores da plataforma

Como `admin@plataforma.com`, com `PLATFORM_ADMIN_PIN` no `backend/.env` (e o backend reiniciado). Com um
administrador de e-mail inventado, o código aparece no log do backend (só em desenvolvimento).

- [ ] Sem o PIN no `.env`: a tela Administradores mostra o aviso e o botão Adicionar fica apagado.
- [ ] Adicionar o sócio (e-mail real) como Administrador: depois do PIN certo, o código chega no e-mail de
  quem pediu; com o código, ele aparece na lista como "Ainda não entrou" e recebe o link para criar a senha.
  Todos os administradores recebem o aviso.
- [ ] Errar o PIN 5 vezes: trava 15 minutos, mesmo com o PIN certo, e chega o e-mail "PIN errado muitas vezes".
- [ ] Errar o código 5 vezes: ele é cancelado. Pedir um código e esperar mais de 10 minutos: não vale mais.
- [ ] Entrar como o sócio: a Conta principal não tem os botões Trocar o papel e Tirar acesso, e ele não tem
  botões na própria linha.
- [ ] Trocar o sócio para Suporte: ele vê o Painel sem receita, compras e comissões. Tirar o acesso com ele
  logado em outra janela: ao recarregar, ele sai da área da plataforma.
- [ ] Em Usuários, a linha de um administrador mostra "Ver em Administradores" no lugar de Desativar.
- [ ] Painel: conferir os números com Organizações; clicar num estado mostra as cidades dele; trocar o
  período muda gráficos, origem e representantes; "Paradas há mais tempo" abre a organização.
- [ ] Filtro do Painel: Um mês (as setas trocam; o mês que vem fica apagado), Intervalo de datas (só uma das
  datas também vale; invertidas mostra o aviso) e os atalhos. Com filtro curto o gráfico é por dia. Em Todo
  o período, volta tudo.
- [ ] Como conheceram o sistema: depois de criar contas com respostas diferentes, conferir as quantidades, o
  texto de Outro e a resposta no detalhe da organização (seção Indicação). Conta antiga: Não informado.

## 10e. Comprovante e impressora

Sem impressora de cupom, "Imprimir" abre a janela do navegador: dá para conferir em Salvar como PDF. Os
dois últimos só com a impressora.

- [ ] PDV: vender em dinheiro digitando o valor recebido. Na tela de venda concluída aparecem o troco,
  Imprimir e WhatsApp; o papel traz loja, CNPJ, itens, total, troco e "NÃO É DOCUMENTO FISCAL".
- [ ] Vender para um cliente com telefone e clicar em WhatsApp: abre a conversa dele com o texto pronto.
- [ ] Vender no fiado: o papel sai com a linha para assinar.
- [ ] Histórico de vendas › uma venda › Comprovante: mostra o papel (segunda via, sem troco). Cancelar a
  venda e abrir de novo: sai "VENDA CANCELADA".
- [ ] Receber fiado em dinheiro com nota maior: a tela seguinte mostra o troco, quanto ainda deve, Imprimir
  e WhatsApp. Como atendente, "Ainda deve" não aparece. Em Pagamentos recebidos, Comprovante abre a
  segunda via.
- [ ] Fechar o caixa: aparece o resultado (saldo e vendas por forma de pagamento) com Imprimir. Em Caixas
  anteriores, o botão Comprovante.
- [ ] Engrenagem: mudar para 58 mm e conferir a prévia; ligar Imprimir sozinho, vender e fechar uma
  comanda: abre a impressão uma vez em cada.
- [ ] Com a impressora: imprimir nas duas opções de "Página do tamanho do cupom" e ver qual corta certo, sem
  papel sobrando; conferir se as letras pequenas dão para ler.
- [ ] Com a impressora: abrir o Chrome pelo atalho com `--kiosk-printing` e vender: sai direto, sem janela.

## 11. Geral

- [ ] Rodar `npm run mail:test -- seu@email.com` em `backend/` e conferir os 14 e-mails no Gmail e no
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
