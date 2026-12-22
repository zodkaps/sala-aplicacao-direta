# Sala de Aplicação Direta

Controle de **entrada e saída de material** da sala de aplicação direta da
manutenção. Cada movimentação tem **foto do material** e **quem retirou** (ou
recebeu); na saída, quem retira **assina com o dedo na tela** e quem acompanha
é **a conta que está registrando**. O saldo de cada material sai da conta das
entradas menos as saídas, e o **relatório** junta tudo de um período, com as
assinaturas, para a averiguação.

Feito para o **celular e o tablet**: uma tela por tarefa, botões grandes, foto
direto da câmera, e leve (sem biblioteca). Funciona como aplicativo: no celular,
abra o endereço e use *Adicionar à tela inicial*.

O visual segue o **padrão Makro**, o mesmo do painel de programação do PCM: o
azul-marinho institucional na estrutura (barra lateral, botão principal, o que
está escolhido), as fontes Metropolis e Nunito, o logo e os ícones em linha. Para
bater o olho: **entrada é verde e saída é vermelha** — nos cards da lista, nos
botões grandes do início e na tela de registrar. Claro por padrão; o escuro fica no botão ◐
(só na tela: o que se imprime sai sempre em papel claro).

## O que dá para fazer

| Tela | Para quê |
|---|---|
| **Início** | Os botões grandes de **Saída** e **Entrada**, as saídas e entradas de hoje, os materiais abaixo do mínimo e as últimas movimentações (atualiza sozinha a cada 30 s). |
| **Saída** | Foto → material → quantidade → quem está retirando → **onde vai ser aplicada** (a frota da lista, ou outro local) → **quem retira confere o resumo e assina com o dedo**. Quem acompanhou não se escolhe: é a conta que está registrando. |
| **Entrada** | Foto → material → quantidade → quem recebeu → quem entregou e a nota (opcional). |
| **Estoque** | O saldo de cada material (com a foto de referência), com filtro de *abaixo do mínimo* e *divergência* (saiu mais do que entrou). Cada material tem a sua página com a foto, o histórico, **Conferir** e **Etiqueta QR**. |
| **Vistoria** (administrador) | Conferir na sala o que tem de cada material: **Confere** quando bate; senão, o contado vira o saldo e a diferença fica no histórico como *vistoria* — não é entrada nem saída. Material achado que não está no cadastro se cadastra ali mesmo. |
| **Etiquetas QR** | Escolhe os materiais e imprime em A4 (três por linha, com linha de corte) para colar na prateleira. A câmera do celular abre a página do material. |
| **Histórico** | Tudo o que entrou, saiu e foi conferido, com a foto, filtro por tipo (saídas, entradas, vistorias), período e busca (material, pessoa, frota, nota). A ficha de cada saída mostra quem retirou, quem acompanhou e a assinatura. **Exportar planilha** gera um CSV que o Excel abre. |
| **Relatório** | Para a **averiguação** de um período (hoje, 7 dias, este mês, mês passado ou de/até; só saídas, só entradas, as duas, ou com as vistorias): os números do período, o **resumo por material** (entrou, saiu, acerto da vistoria) e cada movimentação com quem retirou, quem acompanhou e a **assinatura**. **Imprimir / PDF** sai em A4, numerado, com espaço para o visto de quem conferiu; **Planilha** gera o CSV. No celular, cada movimentação vira um cartão. |
| **Frotas** (menu) | A lista que aparece na saída. O administrador cadastra uma a uma ou **cola a lista do Excel** (número, modelo, placa) de uma vez. Cada frota tem a página com as peças aplicadas nela. |
| **Pessoas** (menu) | Quem retira ou recebe material. Não precisa ter conta no site. Cada pessoa tem a página do que retirou e recebeu (e, nas saídas de antes de 07/12/2026, do que acompanhou). |
| **Acessos** (menu, administrador) | **Cria o acesso** de cada pessoa (nome, e-mail, acesso e uma senha provisória), dá **senha nova** a quem esqueceu, **troca o e-mail** de entrar e muda o acesso de cada um. O e-mail é só o nome de entrar (o site não manda e-mail): vale o da empresa, mesmo sem o final (.com.br). |

Cada material tem a **referência do fabricante** (o número da peça no catálogo)
e o **código Protheus**; a busca acha pelos dois, mesmo digitados sem espaço,
ponto ou barra ("0986452041" acha "0 986 452 041"). Cada material pode ter uma
**foto de referência**, que aparece na busca da saída e no material escolhido —
para quem retira conferir que é a peça certa. Material ou pessoa que ainda não
existe se cadastra na hora, sem sair da saída ou da entrada.

A busca pula as palavras pequenas ("tubo do intercooler" acha "Tubo para
intercooler") e, quando não acha nada pelo nome, mostra os **parecidos**. Ao
cadastrar material novo, o site mostra o que já existe parecido (pela
referência, pelo código ou pelo nome: o mesmo tipo de peça ou boa parte das
palavras em comum — a marca do caminhão, o lado, o material e a cor sozinhos
não contam) — **"Já tem material parecido no cadastro. Não é um
destes?"** — com **Usar este**; para cadastrar assim mesmo, é preciso tocar de
novo em cadastrar.

## Regras

- **A foto é obrigatória.** Ela começa a subir assim que é tirada, já reduzida
  (1024 px, uns 100 a 150 KB, mais uma miniatura de 320 px para as listas).
  O banco confere que a foto chegou e que foi enviada por quem está registrando.
- **Ninguém edita uma movimentação.** Para engano do dia a dia, o administrador
  **cancela**, com motivo: o registro fica no histórico, marcado, e sai da conta
  do saldo. Para registro de teste, ele **apaga de vez** (com motivo): o registro
  e a foto saem, e uma cópia fica guardada na tabela `apagados`.
- Cadastro (material, pessoa, frota) que já tem movimentação não se apaga:
  desativa-se. O que nunca foi usado, o administrador apaga.
- **Material cadastrado duas vezes se junta** (desde 10/12/2026): na página do
  cadastro repetido, o administrador toca em **Editar → Juntar com outro
  cadastro**, escolhe o certo, confere o saldo de antes e de depois e escreve o
  motivo. As movimentações passam para o certo **como estão** (foto,
  assinatura, data e quem registrou), o repetido sai do cadastro (fica uma
  cópia em `apagados`) e a junção fica registrada: a ficha de cada movimentação
  diz de que cadastro veio, e a etiqueta QR do repetido abre o certo. O banco
  recusa juntar unidades diferentes, cadastro repetido que já passou por
  vistoria, ou quando o certo teve vistoria depois das movimentações do
  repetido (a contagem já acertou o saldo; aí se cancela a movimentação do
  repetido). A referência e o código do repetido não passam sozinhos: se forem
  os certos, põe-se no cadastro certo (Editar).
- Quem registrou e quando é o banco que grava (a conta logada e a hora do
  servidor) — não dá para assinar como outra pessoa nem mudar a data.
- **Na saída, quem acompanha é a conta que registra, e quem retira assina**
  (desde 07/12/2026, contra fraude). Não se escolhe mais o acompanhante: é
  quem está logado. Quem retira confere o resumo (quem, quanto, o quê, para
  onde) e assina com o dedo; a assinatura fica gravada com a saída e não se
  troca depois. Mudou algo depois de assinar? O site apaga a assinatura e pede
  de novo. O banco recusa saída sem assinatura. As saídas de antes guardam o
  acompanhante que foi escolhido e aparecem *sem assinatura*.
- Na entrada continua valendo **quem recebeu** (escolhido na lista).
- Toda saída diz **onde vai ser aplicada**: a frota da lista ou outro local
  escrito (oficina, compressor…). Frota desativada não aparece nem é aceita.
- Saída maior que o saldo avisa e pede confirmação; se confirmada, o saldo fica
  negativo e aparece como **divergência** no estoque.
- Sem sinal na hora de registrar, nada se perde: o formulário fica preenchido e
  é só tocar em Registrar de novo.

## Quem pode o quê

| Acesso | Pode |
|---|---|
| Aguardando liberação | nada (conta antiga, de antes de o administrador criar os acessos) |
| Só consulta (supervisor) | ver estoque, histórico, fotos e relatório e imprimir etiquetas — não registra nada |
| Registra entradas e saídas | o de cima, e registrar e cadastrar pessoa e material (com foto) |
| Administrador | tudo, e fazer a vistoria, cadastrar frotas, editar, juntar e apagar cadastros, cancelar e apagar registros, criar acessos, dar senha nova e trocar o e-mail de entrar |

Quem decide é o banco (Supabase, com RLS em todas as tabelas e as fotos num
bucket privado), não a tela: a chave que fica no site é pública por desenho.
Veja o [SECURITY.md](SECURITY.md).

## Primeira configuração

1. **Publicar o site** — no GitHub: *Settings → Pages → Build and deployment →
   Deploy from a branch → `main` / `(root)`*. O endereço fica
   `https://<usuário>.github.io/<repositório>/`.
2. **Supabase → Authentication → Sign In / Providers → Email**: deixe o
   provedor Email **ligado** e **desligue "Allow new users to sign up"** — as
   contas são criadas pelo administrador, no site. Suba também o tamanho mínimo
   da senha para 8.
3. **A função `acessos`** (`supabase/functions/acessos`: criar conta, senha nova
   e trocar e-mail) tem de estar publicada no projeto (*Edge Functions*), com
   *Verify JWT* desligado: ela confere sozinha que quem chama é administrador.
4. O primeiro administrador (num projeto novo) se marca no *SQL Editor*, com o
   e-mail dele: `update public.perfis set papel = 'admin' where email = '…';`.
   Os outros acessos ele cria em **Menu → Acessos → Criar acesso**.

## O banco

- `sql/01_esquema.sql` — tabelas, vistas, regras de acesso, funções do
  administrador e o bucket de fotos. Roda inteiro num projeto novo e pode rodar
  de novo.
- `sql/90_testar_regras.sql` — testa as regras fingindo ser cada acesso (95
  verificações) e **desfaz tudo** no fim: termina sempre com um erro de
  propósito, cuja mensagem diz "TUDO CERTO" ou o que falhou.

Tabelas: `perfis` (as contas), `pessoas`, `materiais`, `frotas`, `movimentacoes`
(entrada, saída com a assinatura, e vistoria), `apagados` (a cópia do que o
administrador apagou) e `juncoes` (os cadastros repetidos juntados no certo, e
quais movimentações passaram). Vistas: `estoque` (saldo por material) e `historico`
(movimentação com os nomes, quem acompanhou e se foi assinada).

**Plano gratuito do Supabase**: 1 GB de arquivos dá para uns 7 a 10 mil
movimentações com foto; o projeto **pausa depois de 7 dias sem uso** (volta pelo
painel do Supabase). Com uso diário, não pausa.

## Testes

```bash
node testes/unidade.mjs      # funções, lista do sw.js e regras de segurança do código
node testes/navegador.mjs    # o site de ponta a ponta no Chromium, celular e tablet
```

O teste do navegador usa um Supabase de mentira (`testes/supabase_falso.mjs`),
com dados inventados; precisa do Playwright (`npm i -D playwright`). Ele roda a
mesma lógica da função `acessos` e lê de volta o QR da etiqueta impressa
(`testes/ler_qr.mjs`). As regras do banco de verdade se testam com
`sql/90_testar_regras.sql`.

## Arquivos

```
index.html            a casca (CSP fechada: só scripts daqui e o Supabase)
css/app.css           o visual no padrão Makro (claro; escuro no botão ◐)
fontes/               Metropolis e Nunito (licenças livres, junto)
img/                  o logo da Makro e os ícones do aplicativo
js/config.js          o endereço do Supabase e a chave pública
js/supa.js            Auth, API e Storage por fetch, sem biblioteca
js/dados.js           o que fica em memória (pessoas, materiais com saldo)
js/foto.js            reduz a foto antes de enviar
js/texto.js           funções puras (busca, números, datas, CSV, senha)
js/qr.js              o QR Code das etiquetas (feito aqui, sem biblioteca de fora)
js/assinatura.js      o quadro de assinar com o dedo e a assinatura desenhada de volta
js/ui.js              peças de tela
js/icones.js          os ícones em linha (os mesmos do painel do PCM)
js/telas/*.js         uma por tela
sw.js                 abre rápido e abre sem internet
supabase/functions/acessos/  criar conta, senha nova e trocar e-mail (roda no Supabase)
```

Mudou um arquivo de `js/`, `css/`, `img/` ou `fontes/`? Acrescente no `sw.js` (lista e
`VERSAO`) — o `testes/unidade.mjs` acusa o que faltar.
