# Testes manuais

Roteiro de testes manuais do sistema. Separado do [a_fazer.md](a_fazer.md) em 2026-10-30.
Os que ainda faltam estão em [testes_a_concluir.md](testes_a_concluir.md); teste novo entra nos dois.

Logins do seed (`npm run db:seed:demo` em `backend/`), todos com a senha `Senha123!`:
`dono@exemplo.com`, `gerente@exemplo.com`, `funcionario@exemplo.com` e `admin@plataforma.com`.
Em desenvolvimento, os links de e-mail (redefinir senha, convite) aparecem no log do backend.

## 1. Cadastro e acesso

- [x] Criar conta em `/cadastro` com o CNPJ `05.648.257/0001-78`: razão social e nome fantasia
  devem ser preenchidos sozinhos.
- [x] Digitar um CNPJ com letras (ex.: `12.ABC.345/01DE-35`): é aceito, e aparece o aviso de que
  não foi encontrado.
- [x] Digitar um CNPJ inválido: aparece "CNPJ inválido.".
- [x] O celular é obrigatório no cadastro (com máscara e DDD). Depois de cadastrar com um CNPJ real,
  conferir em Lojas que a primeira loja veio com endereço e telefone, e no Início o quadro
  "Primeiros passos" (cada item marca sozinho; Esconder some com ele).
- [x] Digitar números ou símbolos no campo "Seu nome" (cadastro, Minha conta e convite de equipe):
  eles não entram no campo; colar "Maria 123" deixa só "Maria". Acentos, apóstrofo e hífen
  (ex.: João D'Ávila-Neto) passam.
- [x] Tentar criar a conta sem marcar "Li e aceito": deve ser recusado. Abrir os links dos
  termos e da política (abrem sem login, em `/termos` e `/privacidade`).
- [x] Entrar, sair, e usar "Sair de todos os aparelhos" em Minha conta.
- [x] Nos campos de senha (login, cadastro, redefinição e Minha conta), o olho mostra e esconde o
  que foi digitado.
- [x] Deixar a aba parada por mais de 15 minutos e continuar usando: não pode pedir login de novo.
- [x] "Esqueci a senha" com uma conta de e-mail real: o e-mail chega (confira também o spam),
  o botão abre a tela de nova senha e o link não funciona uma segunda vez.
- [x] Errar a senha 6 vezes seguidas: aparece a mensagem de muitas tentativas.
- [ ] Como conheceu o sistema (2026-12-02): criar conta sem responder mostra "Diga como você conheceu o
  sistema."; escolher Outro pede para escrever. Copiar o link no portal do representante e abrir numa
  janela anônima: Representante já vem marcado e dá para trocar. O link de Indique e ganhe não marca nada.

## 2. Dono (`dono@exemplo.com`)

- [x] Trocar de loja e de empresa pelo topo da tela.
- [x] Criar uma loja informando um CNPJ real: endereço e telefone devem ser preenchidos.
- [x] Em Nova loja, tentar salvar sem endereço: CEP, rua, número, bairro, cidade e UF são
  obrigatórios (complemento, telefone e CNPJ não).
- [x] Em Nova loja, conferir as máscaras (telefone, CEP, UF) e os limites: telefone sem DDD ou CEP
  com menos de 8 números é recusado; números na UF não entram.
- [ ] Convidar um funcionário (o link aparece no log do backend), mudar o papel dele por loja e
  revogar o acesso.
- [x] Com 2 lojas ou mais, em Convidar pessoa: "Todas as lojas" marca todas de uma vez (como
  atendente), o seletor ao lado põe o mesmo papel em todas, e desmarcar limpa a escolha. Um papel
  diferente numa loja faz o seletor mostrar "Papéis diferentes".
- [x] Editar os dados da empresa; o CNPJ deve estar bloqueado.
- [x] Ver o painel da empresa e o gráfico de 7 dias.
- [ ] Painel da empresa por lojas (2026-12-22): em Lojas, no topo, desmarcar uma loja. O topo passa a
  dizer o nome da loja que ficou, a tabela Por loja, o fiado em aberto e o estoque baixo só mostram
  ela, e o quadro Lucro bruto e lucro líquido mostra "Total das lojas escolhidas", sem a linha Custos da
  empresa. "Todas as lojas" volta ao normal. Como gerente geral, o filtro também aparece (sem o quadro
  do lucro).
- [ ] Painel da empresa por período: no quadro de filtros, clicar em Mês passado (o botão fica marcado)
  e depois digitar De e Até à mão (o atalho desmarca). Os cartões ganham o nome do período, o gráfico
  mostra um dia por barra (em Este ano, com mais de 62 dias, um mês por barra), os mais vendidos, as
  categorias e as origens mudam junto, e o cartão Hoje continua sendo hoje. Conferir com o Histórico de
  vendas filtrado pelas mesmas datas e loja: o faturamento bate. Apagar uma data mostra "Escolha as
  duas datas.".
- [ ] Lucro bruto e líquido de vários meses: com De e Até em meses diferentes (ex.: 05/01 a 20/02), o
  quadro avisa que usa os meses inteiros (janeiro e fevereiro), "Despesas do período" soma as despesas
  de cada mês (uma conta de R$ 100 que repete dá R$ 200 em dois meses) e o Lucro líquido é o bruto menos
  as despesas. Mais de 24 meses mostra o aviso. Na loja (Despesas e Início), os cartões agora se chamam
  Lucro bruto e Lucro líquido.
- [ ] Imprimir relatório: com algumas lojas e um período escolhidos, clicar em Imprimir relatório. Sai uma
  página A4 com a empresa, o período (com as datas), as lojas, as vendas, o lucro bruto e o líquido, a
  tabela por loja, as origens, as categorias, os mais vendidos e "NÃO É DOCUMENTO FISCAL". Salvar como
  PDF também funciona. Como gerente geral, o relatório sai sem o lucro bruto e líquido. Desmarcar
  "Imprimir com o lucro bruto e o lucro líquido" e imprimir de novo: sai "Sem os valores de lucro" e
  nenhum lucro (nem o recebido e o vendido das tabelas), com o faturamento e o resto iguais.
- [x] Excluir uma loja e, em Lojas, marcar "Mostrar as lojas excluídas": ela aparece com o endereço
  e a data. Reativar traz a loja de volta com as vendas e o estoque (se o plano estiver no limite
  de lojas, aparece o aviso do plano).
- [x] Em Assinatura › Planos: aparecem Essencial, Básico, Profissional e Rede (o Trial não). Com 2
  lojas, o Essencial fica apagado com o motivo. Fazer upgrade para o Básico: vale na hora e o
  cartão fica marcado "Seu plano". Voltar para um plano menor que caiba também funciona. Como
  gerente, os planos aparecem sem os botões.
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
- [x] Remover alguém da empresa e, em Equipe, marcar "Mostrar quem foi removido": aparecem a data e
  as lojas e papéis que a pessoa tinha. Reativar devolve os mesmos acessos.

## 3. PDV

- [x] Vender buscando o produto pelo nome e pelo leitor de código de barras, se houver um.
- [x] Usar os atalhos F2 (buscar) e F9 (finalizar).
- [x] Vender em lote: tocar em "+ fardo" no rodapé do cartão de um produto com fardo cadastrado, juntar
  unidades avulsas no carrinho (ex.: 2 fardos + 3 un.) e conferir o subtotal e, no detalhe da
  venda, "2 fardos de 12 + 3 un.". O estoque baixa em unidades. Na comanda, "+ fardo" lança o
  fardo inteiro.
- [x] Pagar em dinheiro e conferir o troco; dar desconto e tentar um desconto maior que o total.
- [x] Vender produto com vasilhame: na troca 1 por 1 não pede cliente; se o cliente sai devendo,
  exige cliente.
- [x] Compra do casco (com o preço do casco definido em Vasilhames › Tipos, ex.: Litrão R$ 8,00):
  vender 3 litrões, digitar 2 em "Compra o casco" e 1 em "Devolve": o total soma R$ 16,00 de cascos
  (o desconto não vale sobre eles) e nada fica devendo; com "todos" comprados, a venda sai sem
  cliente. No detalhe da venda aparecem "Cascos de vasilhame comprados" e o preço de cada um; o
  estoque de vasilhame da loja baixa 2. Cancelar a venda devolve os cascos ao estoque e o dinheiro.
- [x] Tipo de vasilhame sem preço do casco: o PDV mostra "Casco sem preço: só troca ou empréstimo".
- [x] Painel e Histórico de vendas: o faturamento e o lucro não contam os cascos; o cartão de
  Faturamento mostra "fora R$ ... em cascos de vasilhame vendidos". O caixa conta o dinheiro todo.
- [x] Fechar uma comanda com produto de vasilhame comprando o casco: funciona igual ao PDV.
- [x] Fiado para um cliente sem dívida: vende direto, sem aviso.
- [x] Fiado para um cliente que já deve: aparece o aviso com valor, número de vendas e data da
  mais antiga. "Não, voltar" não vende; "Sim, vender no fiado" vende.
- [x] Tentar vender com estoque insuficiente ("Estoque insuficiente").
- [x] Com o caixa fechado, vender: a venda sai e o caixa abre sozinho, com o saldo do último
  fechamento (o PDV só avisa, não bloqueia).

## 4. Caixa

- [x] Abrir o caixa à mão com outro saldo inicial, lançar entrada e sangria, e fechar conferindo
  o resumo por forma de pagamento.
- [x] Ver o histórico de caixas.
- [x] Como dono, em Lojas › Editar, mudar o "Fechamento automático do caixa" para daqui a poucos
  minutos e deixar o caixa aberto: até 5 minutos depois do horário ele fecha sozinho e aparece
  com a marca "automático" em Caixas anteriores.

## 5. Comandas

- [x] Abrir, lançar itens (o estoque baixa na hora), remover item e fechar no fiado (o aviso deve
  aparecer).
- [x] Cancelar uma comanda: o estoque volta.
- [ ] Lançar o mesmo produto duas vezes (ex.: Brahma latão): soma na mesma linha, com contador − / +.
  Mudar o contador muda o total e o estoque; passar do estoque avisa "Estoque insuficiente". Com
  fardo ("+ fardo"), aparecem um contador para o fardo e outro para as unidades.

## 6. Vendas

- [x] No PDV (e na comanda), sem pesquisar: aparecem os produtos da loja em ordem de nome, 24 por
  página, com Próxima e Anterior embaixo; um produto novo (ex.: "teste fardo") aparece na página
  dele. Pesquisar ou trocar a categoria volta para a página 1. Em "Mostrar ... por página", trocar
  para 12, 48 ou 96 (o padrão é 24) muda quantos aparecem; ao recarregar a página, a escolha continua.

- [x] Filtrar por período e forma de pagamento e abrir o detalhe.

- [x] No Início, vender no fiado: o cartão Faturamento mostra "R$ ... disso foi vendido no
  fiado"; receber um pagamento de fiado e ver o cartão "Fiado recebido".

- [x] Cancelar uma venda em dinheiro (sai do caixa) e uma fiada (sai da dívida).
- [x] Ver o histórico de alterações da venda.
- [x] Como gerente ou dono, no menu "Lançar venda antiga" (abaixo de Histórico de vendas), lançar uma venda de ontem: ela
  aparece no filtro de ontem com a marca "lançada depois", o estoque baixa e o dinheiro entra no
  caixa aberto agora (veja o resumo do caixa). Uma data no futuro é recusada.
- [x] Como atendente: o botão "Lançar venda antiga" não aparece e a URL mostra "sem permissão".
- [ ] Orçamentos (2026-12-22), como atendente: Menu › Orçamentos › Novo orçamento. Pôr 2 produtos (um
  em fardo), o nome e o telefone de quem pediu (sem cliente cadastrado), 7 dias de validade (já vem
  marcado), R$ 2 de desconto e uma observação, e salvar. Ele ganha o próximo número, aparece como
  "Aberto" e o estoque não muda. Em "Imprimir ou enviar": o papel tem o número, "Válido até", o total
  e "NÃO É DOCUMENTO FISCAL", sem custo; o WhatsApp abre na conversa do telefone digitado.
- [ ] Orçamento virando venda: no orçamento, "Transformar em venda" abre o PDV com os produtos, o
  cliente e o desconto. Antes, como gerente, suba o preço de um dos produtos: a venda sai com o preço
  do orçamento. Depois de concluir, o detalhe da venda mostra "Veio do orçamento nº ..." e o orçamento
  fica como "Virou venda", sem o botão de vender de novo. Cancelar a venda (gerente) devolve o
  orçamento a "Aberto".
- [ ] Orçamento recusado e vencido: marcar como "Recusado" com um motivo; o botão de vender some e
  "Reabrir" (com nova data) volta a "Aberto". Num orçamento vencido (validade de hoje, conferido no dia
  seguinte), a situação é "Vencido", a tela avisa os preços que mudaram e a venda sai com os de hoje.
  Filtrar a lista por cada situação e pelo número.

## 7. Clientes e fiado

- [x] Ver a lista com as colunas "Dívida nesta loja", "Outras lojas" e "Dívida total".
- [x] Marcar o filtro "Só quem deve no fiado".
- [x] Cadastrar um cliente com endereço: digitar um CEP real (ex.: 50030-230) e ver rua, bairro,
  cidade e UF preencherem sozinhos; completar número e complemento; conferir o endereço no
  detalhe do cliente. Cadastrar outro sem endereço (é opcional) e testar um CEP inexistente.

- [x] Receber um pagamento automático e um manual (escolhendo por loja).
- [x] Nos campos de dinheiro (receber fiado, PDV, produto): digitar "1234" mostra "1.234"; o "."
  do teclado numérico vira vírgula; ao sair do campo fica "1.234,00".


- [x] Pagar na Loja B a dívida da Loja A.


- [x] Tentar receber mais do que o cliente deve.


- [ ] Emprestar vasilhame; devolver na mesma loja (funciona) e em outra loja (recusado).
- [x] Tentar excluir um cliente que deve: deve ser recusado.
- [x] Como gerente ou dono, excluir um cliente sem dívida e marcar "Mostrar só os excluídos": ele
  aparece com telefone, endereço e data da exclusão; Reativar o traz de volta. Como atendente, a
  caixa "Mostrar só os excluídos" não aparece.
- [x] Como gerente ou dono, definir um limite de crédito no cliente (Editar) e ver o cartão
  "Limite de crédito" com o valor disponível.


- [x] Vender no fiado passando do limite: como atendente, aparece o pedido de autorização; o
  gerente digita o e-mail e a senha dele e a venda sai (senha errada é recusada, e o navegador não
  oferece salvar a senha). Gerente e dono veem o aviso e vendem em "Sim, vender acima do limite".
  No detalhe da venda aparece "Acima do limite, autorizado por" com o nome de quem autorizou.


- [x] Como atendente, abrir Editar do cliente: o campo de limite não aparece.

## 8. Estoque, produtos e vasilhames (gerente ou dono)

- [x] Dar entrada e ajuste de estoque e alterar preço.
- [x] Criar produto em várias lojas e tentar criar com um código repetido.
- [x] Excluir um produto e reativar em Produtos › "Mostrar só os excluídos" (volta com preço e
  estoque nas lojas).
- [x] Novo produto com "Preço de venda padrão": as lojas marcadas sem preço próprio usam ele.
- [x] Criar tipos de vasilhame e lançar movimentações com o fornecedor.
- [x] Vasilhames › Tipos › Editar: pôr, mudar e apagar o "Preço do casco" (vale para todas as lojas;
  a lista mostra "Casco: R$ ..." ou "Casco não é vendido"). Preço zero é recusado.
- [x] Preço do casco só de uma loja: em Vasilhames › aba Estoque › "Preço nesta loja", pôr R$ 9,50 no
  Litrão (empresa com R$ 8,00). A linha mostra "R$ 9,50 preço desta loja"; noutra loja continua
  "R$ 8,00 preço da empresa". No PDV desta loja, comprar o casco cobra R$ 9,50; na outra, R$ 8,00.
  Mudar o preço da empresa muda só as lojas sem preço próprio. "Usar o preço da empresa" volta ao
  da empresa. Atendente não vê o botão.
- [ ] Fornecedores: em Menu › Configurações › Fornecedores, cadastrar "Ambev", renomear, excluir e
  reativar em "Mostrar só os excluídos". Em Vasilhames, "Receber do fornecedor" 10 Litrão escolhendo
  Ambev e "Enviar ao fornecedor" 4. A aba Fornecedores mostra Recebidos 10, Enviados 4 e "A loja deve
  6 cascos"; enviando mais 8, vira "O fornecedor deve 2 cascos". Envio sem fornecedor ("Não
  informar") continua funcionando e fica fora do saldo. Em Movimentações, a coluna "Cliente ou
  fornecedor" mostra Ambev e o filtro de fornecedor mostra só as trocas com ele. Como atendente:
  escolhe o fornecedor e vê a aba, mas não vê Configurações.
- [ ] Transferência entre lojas (2026-12-18), como dono: em Estoque › "Transferir para outra loja",
  escolher a outra loja, pôr 10 unidades de um produto e 1 fardo de outro, 2 cascos vazios de Litrão e
  uma observação, e confirmar. As duas lojas mostram a transferência na aba Transferências ("Enviada
  para ..." / "Recebida de ...") e o estoque muda nas duas na hora. Custo: se o destino tinha 10 a
  R$ 5,00 e a origem manda 10 a R$ 4,00, o custo lá vira R$ 4,50, e o preço de venda do destino não
  muda. Produto que o destino não vendia aparece lá com o preço da origem. Em Vasilhames › Movimentações
  das duas lojas aparecem "Enviado para outra loja" e "Recebido de outra loja" (o casco das garrafas
  cheias e os vazios). Pedir mais do que tem no estoque é recusado e nada muda.
- [ ] Quem pode transferir: o gerente geral transfere entre quaisquer lojas; o gerente que é gerente
  numa loja só não vê o botão (ou só vê as lojas em que também é gerente); o atendente não vê o botão
  nem as abas Transferências e Movimentações.
- [ ] Movimentações do produto: dar entrada de 12, ajustar o estoque com o motivo "quebra" e cadastrar
  um produto numa loja com estoque. No menu do produto, "Movimentações" mostra cada uma com a
  quantidade, o estoque depois, o motivo e quem fez; a aba Movimentações do Estoque mostra as de todos
  os produtos, inclusive as transferências ("Para ..." / "De ...").
- [ ] Fornecedor completo: em Configurações › Fornecedores › "Novo fornecedor", digitar um CNPJ válido
  (a consulta preenche o nome e o telefone, se vazios), o contato e uma observação, e salvar; a lista
  mostra CNPJ, telefone e contato. CNPJ inválido é recusado ("CNPJ inválido."). Editar, apagar o
  contato e salvar: some da lista. Excluir e reativar continuam funcionando.
- [ ] Estoque baixo, mínimos (2026-12-22): como dono, em Configurações › Estoque baixo, mudar o
  "Estoque mínimo da loja" de 20 para 30 e salvar: a aba Estoque baixo do Estoque passa a mostrar
  os produtos com 30 ou menos, com a coluna Mínimo ("da loja"), e o Início mostra "mín. 30". Em
  Estoque › ⋮ de um produto › Estoque mínimo, pôr 5: a linha mostra "mín. 5" e a coluna Mínimo diz
  "do produto"; "Usar o mínimo da loja" volta ao da loja. Como gerente: o quadro mostra o mínimo da
  loja só para ler ("Só o dono e o gerente geral mudam"), mas o mínimo do produto ele muda. O gerente
  geral muda os dois. O atendente não vê Configurações nem a aba Estoque baixo.
- [ ] E-mail de estoque baixo, com o SMTP configurado e a conta de teste com um e-mail seu: vender um
  produto até ficar no mínimo chega "Estoque baixo: produto - loja" com o estoque e o mínimo (sem
  custo) e o botão "Ver o estoque". Vender mais dele não manda outro; dar entrada acima do mínimo e,
  depois de até 5 minutos, vender de novo até o mínimo manda outro. Uma venda que deixa dois produtos
  baixos manda um e-mail só, com os dois. Também avisa na comanda, no ajuste e na transferência (loja
  de origem). Como gerente, a chave "Receber e-mail de estoque baixo" começa desligada; ligada, o
  e-mail chega também para ele. O dono desliga a dele e deixa de receber. Na primeira vez que o
  backend sobe com a mudança, os produtos que já estavam baixos chegam num e-mail por loja.
- [x] Produtos › Categorias: criar, renomear, tentar excluir uma com produto (recusa), excluir uma
  vazia e reativar em "Mostrar só as excluídas".
- [x] Filtrar por categoria e por "Sem categoria" em Produtos, Estoque, PDV e comanda.
- [x] Cigarro com embalagem "maço" de 20, maço a R$ 12,00 e custo do maço a R$ 9,50: com a unidade
  vazia, ela sai a R$ 0,60; com R$ 1,00, 1 maço + 3 cigarros dão R$ 15,00. O PDV mostra "+ maço (20)"
  com o preço e "Maços de 20" no carrinho, e a venda e a comanda mostram "1 maço de 20 + 3 un." e o
  mesmo total. O lucro confere nas duas formas. Sem nome, continua "fardo".
- [x] Produto com fardo e sem preço próprio (ex.: cerveja): continua unidade × quantidade.
- [x] Vender em duas categorias, com desconto: o painel mostra "Por categoria (este mês)".
- [x] Origem da venda: no PDV, ao finalizar, "Balcão" já vem marcado; vender uma pelo iFood e uma
  pelo WhatsApp. No Histórico de vendas aparecem na coluna Origem, e o filtro "Origem da venda" mostra
  só as de cada uma. O detalhe da venda mostra "Origem: iFood". Vendas de antes aparecem como "Sem
  origem".
- [x] Lançar venda antiga também pede a origem. Fechar comanda **não** pede: a venda vai como Balcão
  (mesmo que a padrão seja outra).
- [x] No Início (gerente ou dono) e no Painel da empresa: a tabela "Por origem (este mês)" mostra
  vendas, faturamento, a barra com a parte de cada origem, o valor médio por venda e o lucro vendido.
- [x] Como gerente ou dono, em Menu › Configurações › Origens da venda: adicionar "Aiqfome", renomear,
  tornar padrão (estrela; passa a vir marcada no PDV), tentar excluir a padrão (não tem lixeira),
  excluir outra e reativar em "Mostrar só as excluídas". Como atendente, o item Configurações não
  aparece no menu (e `/configuracoes` diz que não tem permissão).
- [x] Em Configurações, o quadro Categorias de produto faz o mesmo que Produtos › Categorias (é a
  mesma lista).
- [x] Entrar como atendente: o filtro aparece, mas sem custo nem lucro.

## 9. Permissões (entrar com cada papel) 

- [x] Atendente (`funcionario@exemplo.com`): não vê Produtos, custo, lucro, sangria, painel da
  empresa nem "Dívida total".
- [x] Logado como atendente, abrir no navegador `/api/stores/<id da loja>/sales`: a resposta
  não pode ter `costPrice`, `totalCost` nem `totalProfit`.
  
  
- [x] Gerente (`gerente@exemplo.com`): vê produtos e sangria, mas não a empresa.
- [x] Gerente geral: como dono, em Equipe, clicar em "Tornar gerente geral" no cartão do gerente. Ele
  ganha o selo "Gerente geral" e fica gerente em todas as lojas (o papel dele nas lojas fica travado).
- [x] Entrar como esse gerente: aparece "Painel da empresa" no menu; vê o painel, Lojas (Editar sim;
  Nova loja e Excluir não) e Equipe; não vê "Dados da empresa" nem "Mostrar quem foi removido".
- [ ] Como gerente geral, em Equipe: convidar um atendente e mudar o papel dele funcionam; a opção
  "Dono" não aparece; no cartão do dono não há botões.
- [x] Como dono, em Equipe, tentar mudar o papel ou tirar o acesso do gerente geral numa loja: não dá
  (o papel fica travado enquanto ele for gerente geral; é preciso "Tirar de gerente geral" antes).
- [x] Como gerente geral, abrir o histórico de alterações de um produto (Produtos › ícone de
  histórico) e o painel da empresa: os dois abrem. Um gerente comum não vê o painel da empresa.
- [x] Como dono, criar uma loja nova: o gerente geral já aparece nela como gerente. Depois, "Tirar de
  gerente geral": ele continua gerente nas lojas, mas perde o painel da empresa.


- [x] Digitar na URL uma página proibida para o papel: deve aparecer "sem permissão".

## 10. Assinatura e plataforma (`admin@plataforma.com`)

- [x] Em `/plataforma`, deixar a organização como "vencida" e entrar como dono: aparece a faixa de
  somente leitura, os botões ficam apagados e fechar o caixa continua liberado.

  --TODO TIVE QUE RECARREGAR A PAGINA
- [ ] Voltar a organização para "ativa": o acesso completo volta sozinho, sem recarregar a página, em até 15
  segundos (ou na hora, ao voltar para a aba do dono). Corrigido em 2026-12-07: antes demorava até 5 minutos.


- [x] Criar uma notificação e ver se ela aparece no sino.
- [x] Com duas ou mais não lidas, clicar em "Marcar todas como lidas" no sino e, em outra vez, na
  tela Notificações: o contador do sino some, os avisos perdem a marca de não lido e o botão some.
  Sem nada não lido, o botão não aparece.
- [x] Como `admin@plataforma.com`, criar uma notificação do tipo Enquete: sem 2 opções ou sem prazo o
  Salvar fica apagado; "Adicionar opção" vai até 10. Criar uma de escolha única e outra com "Permitir
  mais de uma resposta".
- [x] Como atendente: no sino aparece "Votar até ..."; o link abre a enquete em Notificações. Antes de
  votar, nenhum número aparece; depois de votar, aparecem os votos e a porcentagem de cada opção e
  "Mudar voto". Na de várias respostas, marcar duas opções. Votar tira a notificação do contador.
- [x] Como gerente (que não votou), abrir a mesma enquete: não vê os números até votar.
- [x] Na plataforma, a lista mostra o resultado parcial sem quem votou; Editar mostra as opções
  travadas depois do primeiro voto, mas deixa mudar o prazo. Pôr o prazo no passado: a enquete fica
  "Votação encerrada" e todos veem o resultado, sem poder votar.
- [x] Abrir uma organização: as lojas excluídas aparecem com a data, e a seção Pessoas mostra quem
  tem acesso, quem foi removido e as contas desativadas.
- [x] Em Planos, excluir um plano sem uso, marcar "Mostrar os planos excluídos" e Reativar.
- [x] Conta isenta: numa organização de teste, Ajustar a assinatura › Situação "Isenta", Plano
  "Básico". Sem data e sem "Acesso vitalício" o Salvar fica apagado. Marcar vitalício, escrever o
  motivo e salvar: o resumo mostra "Isenta (vitalícia) · motivo". Entrar como o dono dela: em
  Assinatura aparece "Isenta (acesso vitalício)", o plano Básico e nenhum botão de troca de plano;
  vender funciona normalmente.
- [x] Isenta com data limite daqui a 10 dias: o dono vê o aviso "Sua isenção termina em 10 dias".
  Pôr a data para amanhã e, no dia seguinte, o sistema fica somente para consulta com "A isenção de
  mensalidade terminou".
- [x] Na página de apresentação (`/`), abaixo dos planos: "Prefere não pagar mensalidade?" com o
  botão do WhatsApp (mensagem sobre o pagamento único); e a pergunta "Dá para não pagar
  mensalidade?" no fim.
- [x] Comprar o sistema (2026-11-27): na página de apresentação, cada plano mostra "ou R$ ... uma vez,
  para sempre" (36 mensalidades: Essencial R$ 3.564, Básico R$ 6.444, Avançado R$ 8.964, Profissional
  R$ 17.964, Rede R$ 35.964), e o quadro "Prefere não pagar mensalidade?" fala da compra e da
  diferença para subir.
- [ ] Como dono (responsável), em Assinatura › Comprar o sistema: o Essencial fica apagado com 2
  lojas; "Quero comprar" no Básico e "Fazer o pedido": aparece "Pedido esperando pagamento" com o
  valor e o WhatsApp (mensagem com o plano, o valor e a empresa). Pedir o Avançado cancela o do
  Básico. "Cancelar pedido" tira o aviso. Como outro dono ou gerente, a parte de compra não aparece.
- [ ] "Li e aceito" no pedido de compra (2026-12-18): no diálogo do "Quero comprar", o "Fazer o
  pedido" fica apagado até marcar "Li e aceito os Termos de uso"; o link abre os Termos direto no
  item 4 (Compra do sistema). Fechar e abrir de novo desmarca a caixa. Em Plataforma › Compras, o
  pedido mostra "Aceitou os termos (versão de 16/12/2026) em ...".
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
- [ ] E-mails da assinatura (2026-12-18), com o SMTP configurado e a conta de teste com um e-mail
  seu: como dono, trocar de plano em Assinatura › Planos: chega "Plano alterado para ..." com os
  limites, a mensalidade e "Se não foi você". Como `admin@plataforma.com`, pôr a organização em Ativa
  (vinda de Teste ou Vencida): chega "Pagamento confirmado" com o plano e o valor por mês; salvar Ativa
  de novo não manda outro. Pôr em Cancelada: chega "Assinatura cancelada" (somente leitura, o que
  continua liberado e como voltar). Trocar só o plano pela plataforma: chega "A nossa equipe alterou o
  plano". Confirmar uma compra em Compras: chega "Compra confirmada" com o valor e os 7 dias para
  desistir. O botão "Ver minha assinatura" abre a tela Assinatura da empresa.

## 10a. Indicação e descontos

- [ ] Como dono (`dono@exemplo.com`), abrir Menu do usuário › Indique e ganhe: aparecem o código, o
  link e os botões Compartilhar no WhatsApp (abre o WhatsApp com a mensagem pronta), Copiar link e
  Copiar código. Como gerente, o item não aparece no menu.
- [ ] Abrir o link copiado numa janela anônima: o cadastro abre com o código já preenchido. Criar a
  conta (nova) com ele.
- [ ] Digitar um código que não existe no cadastro: aparece "Código de indicação não encontrado." e
  a conta não é criada.
- [ ] Na conta nova (a indicada), aparece o selo verde "-30%" ao lado do sino; clicando, mostra 1
  mês com 30% de desconto.
- [ ] De volta ao dono, em Indique e ganhe › Quem você indicou: a conta nova aparece como "Aguardando
  o 1º pagamento", e o dono ainda não ganhou desconto.
- [ ] Como `admin@plataforma.com`, em Organizações, abrir a conta nova (a seção Indicação mostra
  quem indicou) e pôr a Situação em Ativa. A indicação vira "Confirmada" e o dono ganha 1 mês com 30%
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
- [ ] Desconto novo (2026-12-14): cadastrar uma conta com o código do dono. Na conta nova, o selo ao
  lado do sino mostra "-30%" e "1 mês com 30% de desconto". Pôr a conta nova em Ativa na plataforma:
  o dono ganha 1 mês com 30% (selo "-30%"). A mensagem do WhatsApp em Indique e ganhe e no portal do
  representante diz "30% de desconto na primeira mensalidade".

- [ ] Senha redefinida pela plataforma (2026-12-14): como `admin@plataforma.com` (ou um suporte), em
  Plataforma › Usuários, buscar uma conta de teste e clicar em Redefinir senha › Enviar o código para o meu
  e-mail. Digitar o código (em desenvolvimento ele aparece no log do backend): a tela mostra o e-mail e a
  senha `SenhaDistribuidora123!`, e a linha ganha o selo "Senha provisória". A conta recebe o e-mail "Sua
  senha foi redefinida pelo suporte", sem a senha.
- [ ] Entrar com a senha provisória: abre direto "Crie uma senha nova" e nenhuma outra tela abre (digitar
  `/selecionar` no endereço volta para ela). Tentar salvar `SenhaDistribuidora123!`: é recusada. Salvar uma
  senha forte: entra no sistema, e a senha provisória não entra mais.
- [ ] Na linha de `admin@plataforma.com` não aparece Redefinir senha; numa conta desativada também não.

## 10b. Página de apresentação e contato

- [x] Sem estar logado, abrir `/`: aparece a página de apresentação (não o login), com os planos do
  Essencial ao Rede, sem o Trial. "Testar grátis" abre o cadastro e "Entrar" abre o login.
- [x] Logado, abrir `/`: vai direto para o sistema.
- [x] Botões do WhatsApp: abrem a conversa com (31) 97562-3307 e a mensagem já escrita. Link do
  Instagram: abre @minhadistribuidoraonline_.
- [ ] Em Dúvidas: os dois canais aparecem no topo e no fim de cada artigo. Buscar "suporte" acha o
  artigo "Como falar com o suporte".
- [x] Abrir a página no celular: nada corta nem cria rolagem para o lado.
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
- [ ] Equipe › Salário e custos (tela única, 2026-12-09): preencher o Salário e clicar em + FGTS (já vem
  8%, mostrando quanto dá em reais) e + Vale-transporte (pôr o valor). "Fixo por mês" soma tudo antes de
  salvar; um clique em Salvar custos fixos grava tudo. Mudar o salário e salvar: o FGTS muda junto. Tirar
  um custo no X e salvar: some deste mês em diante e continua nos anteriores. O custo aparece em
  Despesas da loja, na parte Funcionários, e Ver custos abre a mesma tela.
- [ ] Na mesma tela, Lançar pagamento deste mês (ex.: Bônus de R$ 100): aparece em Pagamentos só deste
  mês, entra no Total do mês, não entra em "Fixo por mês" e não aparece no mês seguinte.
- [ ] Dar à pessoa acesso a uma segunda loja: o custo sai da loja e vai para Custos da empresa no Painel
  da empresa, só do mês atual em diante (voltar um mês e conferir). Tirar a segunda loja: volta.
- [ ] Remover a pessoa: conta neste mês e não no seguinte. Reativar: volta a contar.
- [ ] Equipe › Dar acesso em quem não tinha: depois do convite, a pessoa sai de Sem acesso e o salário
  continua em Salário e custos.
- [ ] Como `gerente@exemplo.com`: o menu tem Diárias (não Despesas) e não aparecem contas, salários nem
  lucro depois das despesas. Cadastrar um diarista, lançar uma diária marcando "Paguei com dinheiro do
  caixa": o Caixa mostra a saída "Pagamento de diária", sem o nome. Cancelar: o valor volta ao caixa.
- [ ] Lançar duas diárias da mesma pessoa no mesmo dia: aparece o aviso antes de salvar.
- [ ] Vales (2026-12-09), como `gerente@exemplo.com`: o menu diz Diárias e vales. Em Vales e empréstimos,
  Lançar vale ou desconto › Vale de R$ 50 marcando Saiu do dinheiro do caixa: o Caixa mostra "Vale de
  funcionário" (sem o nome) e a pessoa aparece em Quem deve com R$ 50. Descontar ou devolver › Usar tudo
  o que deve: some de Quem deve. Descontar mais do que deve é recusado. O lucro depois das despesas
  (como dono) não muda.
- [ ] Vales, como dono: Equipe › Salário e custos da pessoa mostra Vales e empréstimos com "Deve hoje" e os
  lançamentos de todas as lojas; lançar um empréstimo por lá escolhendo a loja. Cancelar o vale antes do
  desconto é recusado ("Cancele antes o desconto"); cancelar o desconto e depois o vale funciona, e o
  dinheiro do caixa volta.
- [ ] Como gerente geral: em Equipe, cadastra e edita quem não tem acesso, mas não vê o botão Salário e
  custos; o Painel da empresa não mostra o Lucro depois das despesas.
- [ ] Como `funcionario@exemplo.com`: não há Despesas nem Diárias no menu, e abrir o endereço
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
- [ ] Imprimir o relatório do Painel da plataforma (2026-12-22): com Todo o período, clicar em Imprimir
  relatório. A página A4 traz "Relatório da plataforma", o período, os números, a tabela por dia ou mês
  com o total, situação, planos, estados e cidades, como conheceram, origem, representantes e quem está
  usando, sem nenhum valor de venda das distribuidoras. Escolher um intervalo e imprimir de novo: sai o
  período escolhido e "Cadastradas no período". Como Suporte, o papel sai com "Sem valores em dinheiro" e
  sem nenhum R$.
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

- [x] Usar no celular e no tablet, principalmente o PDV.
- [x] Botão "?" de várias telas: cada um abre o artigo certo da Central de Dúvidas.
- [x] testar emails, especialmente de redefinir senha
- [ ] Rodar `npm run mail:test -- seu@email.com` em `backend/` e conferir os 19 e-mails no Gmail e no
  celular (pagamento confirmado, compra confirmada, plano alterado e assinatura cancelada são novos;
  o convite e o acesso ao portal vêm nas duas versões).
- [x] Criar uma conta com um e-mail real: chega o de boas-vindas com a data do fim do teste.
- [x] Trocar a senha em Minha conta: chega "Sua senha foi alterada".
- [x] Convidar uma pessoa com e-mail real em Equipe: chega o convite com o nome da empresa e de quem
  convidou, e o botão "Criar minha senha e acessar" abre a tela de criar senha.
- [ ] Convidar de novo a mesma pessoa antes de ela criar a senha (por exemplo, para outra loja): o
  segundo e-mail também traz "Criar minha senha e acessar", e o link funciona.
- [x] Convidar o e-mail de quem já usa o sistema (por exemplo, o dono de outra distribuidora): o
  e-mail diz que a pessoa já tem conta e o botão é "Entrar no sistema"; depois de entrar, a empresa
  nova aparece na lista de empresas.
- [ ] Lembretes da assinatura (a rotina roda todo dia às 9h, horário de Brasília): como
  `admin@plataforma.com`, numa organização em teste com e-mail real, pôr o fim do teste para daqui a
  3 dias e esperar as 9h do dia seguinte, ou conferir o texto pelo `mail:test`. Chega "Seu período
  de teste termina em 3 dias" (e, com 1 dia, o de amanhã).
- [ ] Indicação: com um e-mail real no dono que indicou, pôr o indicado em Ativa na plataforma: chega
  "Você ganhou 1 mês com 30% de desconto".