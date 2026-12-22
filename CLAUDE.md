# Sala de Aplicação Direta — o que o Claude precisa saber antes de mexer

Controle de entrada e saída de material da sala de aplicação direta da
manutenção. Site estático (GitHub Pages, a partir da `main`) em cima do
Supabase (projeto "Sala de Aplicação Direta", `ogaaapaondalugvezdtd`). O
`README.md` explica as telas, as regras e a configuração.

## Regras que valem sempre

- **Não inventar dado.** Material, quantidade, quem retirou, quem recebeu: o
  que a pessoa não disse fica vazio. Na dúvida, perguntar. Assinatura nunca se
  fabrica: ela só nasce do quadro de assinar, na tela.
- **Movimentação não se edita.** Engano do dia a dia: cancelar
  (`cancelar_movimentacao`, com motivo) e registrar de novo. Registro de teste:
  o administrador apaga pelo site (`apagar_movimentacao`, com motivo; a cópia
  fica em `apagados`). O Claude não apaga pelo SQL sem a pessoa pedir, e
  confere antes o que vai sair. A única mudança numa movimentação é a do
  cadastro repetido juntado no certo (`juntar_materiais`, abaixo): ela muda de
  material e nada mais.
- **Gravar no banco pede confirmação.** Mudança de esquema vai para
  `sql/01_esquema.sql` (que tem de poder rodar de novo) e é seguida do
  `sql/90_testar_regras.sql` no projeto.
- Nunca pedir token, chave ou senha no chat. E-mail de verdade e dado da equipe
  não entram no repositório (é público): teste usa dado inventado.
- Foto de verdade da sala não vai para o repositório nem para o chat.

## Frotas e material

- A lista de frotas é cadastro do administrador (menu → Frotas, uma a uma ou
  colando do Excel). Número de frota não entra no repositório: teste usa
  número inventado. A lista oficial é a "Frotas do PCM" do painel de
  programação; a fita de eventos de lá tem os números escritos de vários jeitos
  e não serve de fonte sem a pessoa conferir.
- Toda saída diz onde vai ser aplicada: `frota_id` ou `destino` (a tela exige um
  dos dois). Entrada não tem frota (`entrada_sem_frota`).
- O material tem `referencia` (do fabricante) e `codigo` (Protheus).
- **Cadastro repetido** (10/12/2026, pedido do PCM: a saída foi lançada num
  cadastro novo, e o material já existia). Para não repetir: a busca pula as
  palavras pequenas (`VAZIAS` em `js/texto.js`), o seletor mostra os parecidos
  quando não acha nada, e o cadastro novo mostra os parecidos
  (`materiaisParecidos`: referência e código; pelo nome, o mesmo tipo de peça
  — a primeira palavra — ou boa parte das palavras em comum, sem contar marca,
  modelo, lado, material e cor: `NAO_CONTAM`, 22/12/2026, porque no estoque de
  verdade quase toda peça Volvo saía parecida com as outras) e pede um segundo
  toque para cadastrar assim mesmo. Para corrigir: o administrador
  junta (página do material → Editar → Juntar com outro cadastro,
  `js/telas/juntar.js`) — `juntar_materiais(repetido, certo, motivo)` passa as
  movimentações para o certo como estão (só o `material_id` muda: foto,
  assinatura, data e quem registrou ficam), grava a junção em `juncoes` (com os
  ids das movimentações), tira o repetido (cópia em `apagados`) e devolve
  quantas passaram. Recusa unidade diferente, repetido com vistoria e vistoria
  do certo depois da primeira movimentação válida do repetido. A ficha da
  movimentação diz de onde veio (`textoDaJuncao`) e `#/material/<repetido>` (a
  etiqueta QR) abre o certo. Juntar pelo SQL, só com a pessoa pedindo — e de
  preferência ela mesma, pelo site, que registra quem fez.

## Saída assinada, relatório

- **Saída contra fraude** (07/12/2026, pedido do PCM): quem acompanha é a conta
  que registra (`registrado_por`) — o gatilho `antes_de_registrar` zera
  `responsavel_id` na saída e recusa saída sem `assinatura`. As saídas de antes
  têm o acompanhante escolhido em `responsavel_id`; a vista `historico` junta os
  dois em `acompanhou` e diz se foi `assinada`. Entrada continua com quem
  recebeu (`responsavel_id`, obrigatório: `mov_responsavel_obrigatorio`).
- A **assinatura** é um caminho SVG: "M x y" e "l dx dy …", inteiros, num quadro
  de 600 × 300, de 12 a 40 mil caracteres (`assinatura_formato`; o mesmo padrão
  em `js/assinatura.js`, e o teste de unidade confere que é igual). Não tem
  update: não se troca. Desenhar de volta é `svgDaAssinatura` (createElementNS,
  nunca HTML). Na tela de registrar, mudar o que foi assinado (material,
  quantidade, quem retira, destino) apaga a assinatura (`mudouOQueSeAssina`).
- **Relatório** (`js/telas/relatorio.js`, menu → Relatório, para quem vê):
  período e tipo no endereço (`#/relatorio?de=…&ate=…&tipo=…`), até 2000
  movimentações na tela (`MAXIMO_DO_RELATORIO`), resumo por material sem as
  canceladas (`resumoDoRelatorio`), folha A4 (`@page relatorio`) com a
  assinatura de cada saída. O CSV (`csvDoHistorico`) é o mesmo do Histórico,
  com a coluna "Assinatura de quem retirou" ("Assinada" ou "Sem assinatura"),
  nunca o traço.

## Vistoria, acessos e etiquetas

- **Vistoria** é o tipo `ajuste` em `movimentacoes`, só do administrador: o site
  manda o `contado`; o gatilho lê o saldo (com trava por material), grava
  `saldo_antes` e a diferença em `quantidade` (pode ser negativa ou zero). Sem
  foto, pessoa nem frota. O saldo soma entrada e ajuste e tira saída.
- **Contas** se criam pelo site (Acessos), pela função `acessos` do Supabase
  (`supabase/functions/acessos`): `index.ts` confere a sessão e o papel admin e
  usa a chave de administrador que só existe lá; `logica.js` é testada no
  `testes/unidade.mjs` e roda no Supabase de mentira. Mudou a função? Publicar
  de novo (deploy) com *verify_jwt* desligado. Senha: 8+, letras e números.
  E-mail: `emailValido` (`js/texto.js`, a mesma regra na função), o que o
  navegador e o Supabase aceitam — inclusive domínio sem ponto (`nome@empresa`,
  pedido do PCM, 27/11/2026): é só o nome de entrar, o site não manda e-mail.
  **Trocar o e-mail** (07/12/2026) é a ação `email` da mesma função (já
  confirmado, sem mandar e-mail); o gatilho `ao_mudar_email` (auth.users →
  `perfis.email`) mantém a lista de contas em dia, também quando se troca pelo
  painel do Supabase.
- **QR Code** é do próprio site (`js/qr.js`, sem biblioteca de fora), testado
  com os exemplos da norma e lido de volta por `testes/ler_qr.mjs`.

## Visual

Padrão Makro, o mesmo do painel de programação (`gestaomkt`): azul-marinho
#13164E na estrutura, vermelho só para alerta — com uma exceção pedida pelo
PCM (26/11/2026): **entrada é verde e saída é vermelha** nos cards da lista,
nos botões grandes e na tela de registrar (`--entrada` e `--saida` no CSS); Metropolis nos títulos e
Nunito no texto, cinza como base e a situação num ponto colorido. Claro por
padrão, escuro no ◐ — só na tela (`@media screen`): o que se imprime sai em
papel claro, e o que é folha (relatório, quadro de assinar) usa as variáveis de
papel (`--papel`, `--tinta`, `--papel-suave`, `--papel-linha`). Cor nova vai
como variável no `:root` do `css/app.css`.

## Segurança

- Texto de gente entra na tela por `el()` (nós de texto), nunca como HTML.
  O site roda com **Trusted Types** (CSP `require-trusted-types-for 'script'`):
  nada de innerHTML, DOMParser nem script por texto; endereço de script novo
  (como o `sw.js`) passa pela política `sad` do `js/app.js`.
- O site não abre em moldura (iframe) e não manda *referrer*. Ao sair, o
  aparelho esquece tudo de quem usou (fica só a escolha de claro/escuro).
- Só o administrador vê a lista de contas e e-mails (`listar_acessos`); o nome
  de quem registrou chega ao histórico por `privado.nome_do_perfil`.
- Nada de script dentro do HTML, nem biblioteca ou servidor fora da CSP do
  `index.html`. A única chave no código é a publicável (`sb_publishable_…`).
- Quem decide o que cada um pode é o banco (RLS, privilégio por coluna, gatilho
  `antes_de_registrar`, bucket privado sem update/delete), não a tela.
  `sql/90_testar_regras.sql` termina com "TUDO CERTO: 95 verificações" (ou o
  que falhou) e desfaz tudo.

## Testes

```bash
node testes/unidade.mjs
node testes/navegador.mjs [pasta-para-fotos-das-telas]
```

Mudou arquivo em `js/`, `css/` ou `img/`? Acrescentar em `sw.js` (lista e
`VERSAO`) — o `testes/unidade.mjs` acusa o que faltar. Tela nova passa pelo
`semRolagemLateral` do teste do navegador (largura do celular e "null" vazando).
