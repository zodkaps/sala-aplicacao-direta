// Funções puras: texto, números, datas, CSV e nomes de arquivo.
// Não tocam na tela nem na rede — o testes/unidade.mjs roda todas no Node.

/** Minúsculas, sem acento e com um espaço só: "  Graxa  AZUL " → "graxa azul". */
export function normalizar(s) {
  return String(s ?? "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

/** Só letras e números: "0 986-452.041" → "0986452041". Referência de peça
 *  aparece escrita de mil jeitos; assim todos se acham. */
export function compacto(s) {
  return normalizar(s).replace(/[^a-z0-9]/g, "");
}

// As palavras que não dizem o que a peça é: "Tubo DO intercooler" e "Tubo PARA
// intercooler" são o mesmo tubo. Na busca e na comparação de cadastros, não contam.
const VAZIAS = new Set(["a", "o", "as", "os", "e", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
  "p", "pra", "pro", "para", "por", "com", "c", "sem", "s", "um", "uma"]);

/** Filtra e ordena uma lista pelo que foi digitado. Cada palavra digitada tem
 *  de aparecer em algum dos campos (ou o termo inteiro, sem espaço nem
 *  pontuação, numa referência); vem primeiro o que COMEÇA com o termo.
 *  "de", "do", "para"… não precisam aparecer: "tubo do intercooler" acha
 *  "Tubo para intercooler". */
export function filtrar(lista, termo, campos, limite = 30) {
  const todas = normalizar(termo).split(" ").filter(Boolean);
  if (!todas.length) return lista.slice(0, limite);
  const cheias = todas.filter((p) => !VAZIAS.has(p.replace(/[^a-z0-9]/g, "")));
  const palavras = cheias.length ? cheias : todas;
  const t = todas.join(" ");
  const tc = compacto(termo);
  const achados = [];
  for (const item of lista) {
    const textos = campos(item).filter(Boolean).map(normalizar);
    const tudo = textos.join(" ");
    const porPalavra = palavras.every((p) => tudo.includes(p));
    if (!porPalavra && !(tc.length >= 3 && textos.some((x) => compacto(x).includes(tc)))) continue;
    let nota = 3;
    if (textos.some((x) => x === t)) nota = 0;
    else if (textos.some((x) => x.startsWith(t))) nota = 1;
    else if (textos.some((x) => x.split(" ").some((w) => w.startsWith(palavras[0])))) nota = 2;
    achados.push([nota, item]);
  }
  achados.sort((a, b) => a[0] - b[0]);
  return achados.slice(0, limite).map((a) => a[1]);
}

/** As palavras que dizem o que a peça é, para comparar cadastros: sem acento,
 *  sem pontuação, sem "de", "para", "com"… e sem as de uma ou duas letras.
 *  "Tubo do Intercooler" → ["tubo", "intercooler"]. */
export function palavrasChave(s) {
  return [...new Set(normalizar(s).split(/[^a-z0-9]+/).filter((p) => p.length >= 3 && !VAZIAS.has(p)))];
}

function distancia(a, b) {
  let antes = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const agora = [i];
    for (let j = 1; j <= b.length; j++) {
      agora[j] = Math.min(antes[j] + 1, agora[j - 1] + 1, antes[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    antes = agora;
  }
  return antes[b.length];
}

/** A mesma palavra escrita de outro jeito: no plural ("mangueira" ×
 *  "mangueiras"), no feminino ou com uma letra errada ("intercoler"; nas
 *  compridas, duas). Número de peça, só igual: 40981123 não é 40981124. */
export function mesmaPalavra(a, b) {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b)) return false;
  const curta = a.length <= b.length ? a : b, longa = curta === a ? b : a;
  if (longa.length - curta.length > 2) return false;
  if (curta.length >= 4 && longa.startsWith(curta)) return true;
  if (curta.length < 6) return false;  // "porca" não é "porta"
  return distancia(a, b) <= (curta.length >= 8 ? 2 : 1);
}

/** Palavras que sozinhas não fazem duas peças parecidas: a marca e o modelo do
 *  caminhão ou da peça, o lado, o material, a cor e o que serve para qualquer
 *  peça. No estoque de verdade (22/12/2026), só por terem "Volvo" no nome, quase
 *  toda peça saía parecida com as outras ("Catalisador Volvo" × "Amortecedor
 *  dianteiro Volvo"). Número curto (o 540 do FH 540) também não conta. */
const NAO_CONTAM = new Set([
  "volvo", "scania", "man", "mercedes", "benz", "renault", "iveco", "daf", "ford", "volkswagen", "xcmg",
  "randon", "librelato", "facchini", "tgx", "tgs", "tga", "actros", "axor", "atego", "accelo", "constellation",
  "fmx", "d11", "d13", "d16",
  "bosch", "skf", "mann", "tecfil", "wega", "fleetguard", "donaldson", "monroe", "cofap", "nakata", "dayco",
  "gates", "sabo", "elring", "mahle", "sachs", "valeo", "luk", "eaton", "wabco", "knorr", "haldex", "frasle",
  "lng", "contitech", "hella", "arteb", "osram", "philips",
  "dianteiro", "dianteira", "traseiro", "traseira", "direito", "direita", "esquerdo", "esquerda",
  "superior", "inferior", "interno", "interna", "externo", "externa", "lateral", "central",
  "borracha", "silicone", "aluminio", "aco", "inox", "plastico", "metal", "metalico", "metalica", "cromado", "cromada",
  "preto", "preta", "branco", "branca", "azul", "vermelho", "vermelha", "amarelo", "amarela", "verde", "cinza",
  "universal", "simples", "duplo", "dupla", "original", "kit", "jogo", "conjunto", "peca", "completo", "completa",
  "grande", "pequeno", "pequena", "curto", "curta", "longo", "longa", "curvo", "curva", "reto", "reta", "flexivel",
]);
const contaParaParecido = (p) => !NAO_CONTAM.has(p) && !NAO_CONTAM.has(p.replace(/s$/, "")) && !/^\d{1,3}$/.test(p);

/** Os cadastros parecidos com um material (o que está sendo cadastrado, ou o
 *  repetido que vai ser juntado), do mais parecido para o menos. A mesma
 *  referência ou o mesmo código, escritos de qualquer jeito (ou o número da
 *  peça na descrição), pesam mais. Pelo nome, sem contar a marca, o lado nem o
 *  material: é parecido o mesmo tipo de peça (a primeira palavra: "Tubo…" ×
 *  "Tubo…") ou quando boa parte das palavras bate ("Tubo do intercooler" ×
 *  "Mangueira de silicone para intercooler"). */
export function materiaisParecidos(m, lista, limite = 5) {
  const numeros = (x) => [compacto(x.referencia), compacto(x.codigo),
    ...palavrasChave(x.descricao).filter((p) => /\d/.test(p) && p.length >= 4)].filter((p) => p.length >= 3);
  const fortes = (x) => palavrasChave(x.descricao).filter(contaParaParecido);
  const nossos = numeros(m);
  const nossas = fortes(m);
  const achados = [];
  for (const outro of lista) {
    if (m.id != null && outro.id === m.id) continue;
    let nota = 0;
    const deles = numeros(outro);
    if (nossos.some((x) => deles.includes(x))) nota += 2;
    const delas = fortes(outro);
    if (nossas.length && delas.length) {
      const comuns = nossas.filter((p) => delas.some((q) => mesmaPalavra(p, q))).length;
      const dice = (2 * comuns) / (nossas.length + delas.length);
      if (mesmaPalavra(nossas[0], delas[0]) || dice >= 0.4) nota += dice;
    }
    if (nota > 0) achados.push([nota, outro]);
  }
  achados.sort((x, y) => y[0] - x[0] || String(x[1].descricao).localeCompare(String(y[1].descricao), "pt-BR"));
  return achados.slice(0, limite).map((x) => x[1]);
}

/** "2,5" → 2.5 · "1.250,75" → 1250.75 · "3" → 3. Inválido → NaN.
 *  Aceita até 3 casas decimais, que é o que o banco guarda. */
export function lerQuantidade(texto) {
  let s = String(texto ?? "").trim().replace(/\s/g, "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return NaN;
  return Number(s);
}

const NUM = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
export function formatarQtd(n) {
  const v = Number(n);
  return Number.isFinite(v) ? NUM.format(v) : "—";
}

function doisDigitos(n) { return String(n).padStart(2, "0"); }

/** "26/11 14:32" (com o ano quando não é o ano corrente). */
export function quando(iso, agora = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dia = `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}`;
  const ano = d.getFullYear() === agora.getFullYear() ? "" : `/${d.getFullYear()}`;
  return `${dia}${ano} ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/** "26/11/2026 14:32". */
export function dataHora(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()} ` +
    `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/** O valor de um campo de data ("2026-12-07") do dia de `d`, na hora local. */
export function diaDoCampo(d = new Date()) {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

function lerDiaDoCampo(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t ?? ""));
  if (!m) return null;
  const [a, me, di] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(a, me - 1, di);
  return d.getFullYear() === a && d.getMonth() === me - 1 && d.getDate() === di ? d : null;
}

/** "07/12/2026" a partir do valor do campo de data ("" se não for data). */
export function dataDoCampo(t) {
  const d = lerDiaDoCampo(t);
  return d ? `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}` : "";
}

/** O período de dois campos de data, com o último dia inteiro: o começo do
 *  primeiro dia e o começo do dia seguinte ao último (hora local, em ISO).
 *  null se faltar data ou se o começo vier depois do fim. */
export function periodoDosCampos(de, ate) {
  const a = lerDiaDoCampo(de), b = lerDiaDoCampo(ate);
  if (!a || !b || a > b) return null;
  const fim = new Date(b);
  fim.setDate(fim.getDate() + 1);
  return { desde: a.toISOString(), ate: fim.toISOString() };
}

/** Meia-noite (hora local) de `dias` dias atrás, em ISO. 0 = hoje. */
export function inicioDoDia(dias = 0, agora = new Date()) {
  const d = new Date(agora);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - dias);
  return d.toISOString();
}

/** Célula de CSV que não vira fórmula no Excel (=, +, -, @ no começo). */
export function celulaCSV(v) {
  if (v == null) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** CSV com ";" e BOM, que é como o Excel em português abre sem estragar acento. */
export function paraCSV(cabecalho, linhas) {
  const l = [cabecalho, ...linhas].map((r) => r.map(celulaCSV).join(";"));
  return "﻿" + l.join("\r\n") + "\r\n";
}

/** O termo de busca vai dentro de um filtro `or=(...)` do PostgREST: vírgula,
 *  parêntese, aspas, asterisco e barra invertida quebrariam o filtro. */
export function termoSeguro(s) {
  return String(s ?? "").replace(/[,()"*\\%]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** "2026/11/<uuid>.jpg" — o mesmo padrão que o banco confere. */
export function caminhoFoto(uuid, data = new Date()) {
  const id = String(uuid).toLowerCase();
  if (!UUID.test(id)) throw new Error("Identificador de foto inválido.");
  return `${data.getFullYear()}/${doisDigitos(data.getMonth() + 1)}/${id}.jpg`;
}

/** A miniatura mora ao lado da foto: "<uuid>-p.jpg". */
export function miniaturaDe(caminho) {
  return String(caminho).replace(/\.jpg$/, "-p.jpg");
}

/** Cabe em `max` × `max` sem distorcer e sem aumentar. */
export function dimensoes(largura, altura, max) {
  const w = Math.max(1, Math.round(largura)), h = Math.max(1, Math.round(altura));
  const f = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
}

/** Situação do saldo de um material: "negativo" (saiu mais do que entrou —
 *  divergência), "baixo" (no mínimo ou abaixo) ou "ok". */
export function situacaoSaldo(saldo, minimo) {
  const s = Number(saldo) || 0, m = Number(minimo) || 0;
  if (s < 0) return "negativo";
  if (m > 0 && s <= m) return "baixo";
  if (s === 0) return "zerado";
  return "ok";
}

/** A lista de frotas colada do Excel (ou digitada), uma por linha:
 *    C-433                          só o número
 *    C-433 <tab> Scania R450 <tab> ABC1D23   colunas do Excel
 *    C-433; Scania R450; ABC-1D23   ou com ponto e vírgula
 *    C-433 - Scania R450            ou com " - "
 *  A placa é reconhecida pelo formato (antigo ou Mercosul). Linha de
 *  cabeçalho ("Frota", "Número") e repetida ficam de fora. */
export function lerListaDeFrotas(texto) {
  const PLACA = /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/;
  const vistos = new Set();
  const frotas = [];
  for (const bruta of String(texto ?? "").split(/\r?\n/)) {
    const linha = bruta.trim();
    if (!linha) continue;
    let partes = linha.includes("\t") ? linha.split("\t")
      : linha.includes(";") ? linha.split(";")
        : linha.split(/\s+[-–—]\s+/);
    partes = partes.map((x) => x.trim()).filter(Boolean);
    if (!partes.length) continue;
    const numero = partes[0].toUpperCase().replace(/\s+/g, " ");
    if (/^(FROTA|FROTAS|N[ÚU]MERO|NUMERO|N[ºO°]?)$/.test(numero) || numero.length > 20) continue;
    if (vistos.has(numero)) continue;
    vistos.add(numero);
    let placa = null;
    const resto = [];
    for (const x of partes.slice(1)) {
      const p = x.toUpperCase().replace(/\s/g, "");
      if (!placa && PLACA.test(p)) placa = p.replace("-", "");
      else resto.push(x);
    }
    frotas.push({ numero, descricao: resto.join(" · ").slice(0, 80) || null, placa });
  }
  return frotas;
}

/** "" se a senha serve; senão, o porquê. A mesma regra da função `acessos`
 *  do Supabase (supabase/functions/acessos/logica.js). */
export function senhaFraca(s) {
  const t = String(s ?? "");
  if (t.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (t.length > 72) return "A senha pode ter no máximo 72 caracteres.";
  if (!/[A-Za-z]/.test(t) || !/[0-9]/.test(t)) return "Use letras e números na senha.";
  return "";
}

/** O e-mail aqui é só o nome de entrar (o site não manda e-mail), então vale o
 *  que o navegador aceita num campo de e-mail e o Supabase aceita ao criar a
 *  conta — inclusive o domínio sem ponto ("nome.sobrenome@empresa"), como o
 *  e-mail da empresa (pedido do PCM, 27/11/2026). A mesma regra da função
 *  `acessos` (supabase/functions/acessos/logica.js). */
const EMAIL = /^[a-zA-Z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+\/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export function emailValido(e) {
  const t = String(e ?? "");
  return t.length <= 254 && EMAIL.test(t);
}

/** E-mail que vale mas não tem o final do domínio (.com.br, .com…). */
export function emailSemFinal(e) {
  return emailValido(e) && !String(e).split("@")[1].includes(".");
}

/** Senha provisória fácil de ditar: uma maiúscula, quatro minúsculas e cinco
 *  números, sem as letras que se confundem (i, l, o). Ex.: "Kpwzr48273". */
export function gerarSenha() {
  const mai = "ABCDEFGHJKMNPQRSTUVWXYZ", min = "abcdefghjkmnpqrstuvwxyz", num = "23456789";
  const sorte = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  let s = mai[sorte(mai.length)];
  for (let i = 0; i < 4; i++) s += min[sorte(min.length)];
  for (let i = 0; i < 5; i++) s += num[sorte(num.length)];
  return s;
}

export const PAPEIS = {
  pendente: "Aguardando liberação",
  consulta: "Só consulta (supervisor)",
  operador: "Registra entradas e saídas",
  admin: "Administrador",
};

export const UNIDADES = ["UN", "PC", "KG", "L", "M", "M²", "CX", "PAR", "JG", "RL", "GL", "LT", "KIT"];
