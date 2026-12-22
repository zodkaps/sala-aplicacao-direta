// Testes que rodam no Node, sem navegador: as funções puras, a lista do
// service worker e as regras de segurança do código.
//   node testes/unidade.mjs

import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "../js/texto.js";
import { filtroHistorico, quemAcompanhou } from "../js/telas/comum.js";
import * as A from "../js/assinatura.js";
import { resumoDoRelatorio, periodoDoAtalho, MAXIMO_DO_RELATORIO } from "../js/telas/relatorio.js";
import * as J from "../js/telas/juntar.js";
import * as QR from "../js/qr.js";
import { lerQR } from "./ler_qr.mjs";
import * as FN from "../supabase/functions/acessos/logica.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
let n = 0;
const pendentes = [];
function teste(nome, fn) {
  const falhou = (e) => { console.error(`✗ ${nome}\n  ${e.message}`); process.exitCode = 1; };
  try {
    const r = fn();
    if (r && typeof r.then === "function") pendentes.push(r.then(() => { n += 1; }, falhou));
    else n += 1;
  } catch (e) { falhou(e); }
}

teste("normalizar tira acento, caixa e espaço", () => {
  assert.equal(T.normalizar("  Graxa  AZUL Lítio "), "graxa azul litio");
  assert.equal(T.normalizar(null), "");
});

teste("filtrar acha por pedaço de palavra, sem acento, e põe o começo primeiro", () => {
  const l = [
    { id: 1, d: "Óleo hidráulico 68", c: "100" },
    { id: 2, d: "Filtro de óleo", c: "200" },
    { id: 3, d: "Graxa", c: "OLEO-X" },
  ];
  const r = T.filtrar(l, "oleo", (x) => [x.d, x.c]);
  assert.deepEqual(r.map((x) => x.id), [1, 3, 2]);
  assert.deepEqual(T.filtrar(l, "oleo filtro", (x) => [x.d]).map((x) => x.id), [2]);
  assert.deepEqual(T.filtrar(l, "200", (x) => [x.d, x.c]).map((x) => x.id), [2]);
  assert.equal(T.filtrar(l, "", (x) => [x.d], 2).length, 2);
});

teste("lerQuantidade entende vírgula e recusa lixo", () => {
  assert.equal(T.lerQuantidade("2,5"), 2.5);
  assert.equal(T.lerQuantidade("1.250,75"), 1250.75);
  assert.equal(T.lerQuantidade(" 3 "), 3);
  assert.equal(T.lerQuantidade("0,125"), 0.125);
  assert.ok(Number.isNaN(T.lerQuantidade("")));
  assert.ok(Number.isNaN(T.lerQuantidade("dois")));
  assert.ok(Number.isNaN(T.lerQuantidade("1,2345")));
  assert.ok(Number.isNaN(T.lerQuantidade("-1")));
});

teste("formatarQtd no jeito brasileiro", () => {
  assert.equal(T.formatarQtd(2.5), "2,5");
  assert.equal(T.formatarQtd(1000), "1.000");
  assert.equal(T.formatarQtd(-3), "-3");
  assert.equal(T.formatarQtd("x"), "—");
});

teste("quando e dataHora", () => {
  const agora = new Date(2026, 10, 26, 15, 0);
  assert.equal(T.quando(new Date(2026, 10, 26, 9, 5).toISOString(), agora), "26/11 09:05");
  assert.equal(T.quando(new Date(2025, 0, 2, 7, 0).toISOString(), agora), "02/01/2025 07:00");
  assert.equal(T.dataHora(new Date(2026, 10, 26, 9, 5).toISOString()), "26/11/2026 09:05");
  assert.equal(T.quando(null), "");
});

teste("inicioDoDia é meia-noite local", () => {
  const agora = new Date(2026, 10, 26, 15, 0);
  const d = new Date(T.inicioDoDia(0, agora));
  assert.equal(d.getHours(), 0);
  assert.equal(d.getDate(), 26);
  assert.equal(new Date(T.inicioDoDia(6, agora)).getDate(), 20);
});

teste("CSV não vira fórmula e abre no Excel", () => {
  assert.equal(T.celulaCSV("=CMD()"), "'=CMD()");
  assert.equal(T.celulaCSV("+55"), "'+55");
  assert.equal(T.celulaCSV("a;b"), '"a;b"');
  assert.equal(T.celulaCSV('diz "oi"'), '"diz ""oi"""');
  assert.equal(T.celulaCSV(null), "");
  const csv = T.paraCSV(["A", "B"], [["1", "=x"]]);
  assert.ok(csv.startsWith("\ufeffA;B\r\n1;'=x"));
});

teste("termoSeguro não quebra o filtro do PostgREST", () => {
  assert.equal(T.termoSeguro('graxa, (azul) "x"*\\'), "graxa azul x");
  assert.equal(T.termoSeguro("a".repeat(100)).length, 60);
});

teste("o nome da foto bate com o que o banco aceita", () => {
  const sql = readFileSync(join(RAIZ, "sql/01_esquema.sql"), "utf8");
  const reMov = new RegExp(sql.match(/check \(foto ~ '([^']+)'\)/)[1]);
  const reObj = new RegExp(sql.match(/name ~ '([^']+)'\)/)[1]);
  const c = T.caminhoFoto("0f8fad5b-d9cb-469f-a165-70867728950e", new Date(2026, 0, 5));
  assert.equal(c, "2026/01/0f8fad5b-d9cb-469f-a165-70867728950e.jpg");
  assert.ok(reMov.test(c), "a foto da movimentação");
  assert.ok(reObj.test(c), "o arquivo da foto");
  assert.ok(reObj.test(T.miniaturaDe(c)), "o arquivo da miniatura");
  assert.ok(!reMov.test(T.miniaturaDe(c)), "a miniatura não serve de foto de registro");
  assert.throws(() => T.caminhoFoto("../../x"));
});

teste("dimensoes cabe sem distorcer e sem aumentar", () => {
  assert.deepEqual(T.dimensoes(4000, 3000, 1280), { w: 1280, h: 960 });
  assert.deepEqual(T.dimensoes(4032, 3024, 1024), { w: 1024, h: 768 });
  assert.deepEqual(T.dimensoes(3000, 4000, 1280), { w: 960, h: 1280 });
  assert.deepEqual(T.dimensoes(800, 600, 1280), { w: 800, h: 600 });
});

teste("situação do saldo", () => {
  assert.equal(T.situacaoSaldo(-1, 0), "negativo");
  assert.equal(T.situacaoSaldo(2, 5), "baixo");
  assert.equal(T.situacaoSaldo(5, 5), "baixo");
  assert.equal(T.situacaoSaldo(0, 0), "zerado");
  assert.equal(T.situacaoSaldo(6, 5), "ok");
});

teste("filtroHistorico monta os filtros do PostgREST", () => {
  assert.equal(filtroHistorico({ tipo: "saida" }), "&tipo=eq.saida");
  assert.equal(filtroHistorico({ tipo: "qualquer" }), "");
  assert.equal(filtroHistorico({ materialId: "7" }), "&material_id=eq.7");
  assert.equal(filtroHistorico({ pessoaId: 3, termo: "x" }), "&or=(retirante_id.eq.3,responsavel_id.eq.3)");
  const q = decodeURIComponent(filtroHistorico({ termo: "frota 1,2" }));
  assert.ok(q.startsWith('&or=(material.ilike."*frota 1 2*",'), q);
  assert.ok(filtroHistorico({ desde: "2026-11-26T03:00:00.000Z" }).includes("registrado_em=gte.2026-11-26T03%3A00"));
});

teste("referência se acha sem espaço, ponto, barra ou traço", () => {
  assert.equal(T.compacto(" 0 986-452.041 "), "0986452041");
  const l = [{ id: 1, d: "Filtro de óleo", r: "0 986 452 041" }, { id: 2, d: "Graxa", r: "SKF LGWA 2/1" }];
  assert.deepEqual(T.filtrar(l, "0986452041", (x) => [x.d, x.r]).map((x) => x.id), [1]);
  assert.deepEqual(T.filtrar(l, "lgwa21", (x) => [x.d, x.r]).map((x) => x.id), [2]);
  assert.deepEqual(T.filtrar(l, "ab", (x) => [x.d, x.r]).map((x) => x.id), [], "termo curto não casa por pedaço compacto");
});

teste("busca: \"de\", \"do\", \"para\" não precisam aparecer", () => {
  const l = [{ id: 1, d: "Tubo Para Intercooler" }, { id: 2, d: "Mangueira de silicone" }];
  assert.deepEqual(T.filtrar(l, "tubo do intercooler", (x) => [x.d]).map((x) => x.id), [1]);
  assert.deepEqual(T.filtrar(l, "de", (x) => [x.d]).map((x) => x.id), [2], "só palavra vazia: aí ela vale");
});

teste("parecidos: o mesmo material com outro nome ou a mesma referência; o que não é fica de fora", () => {
  assert.deepEqual(T.palavrasChave("Tubo do Intercooler p/ Volvo FH"), ["tubo", "intercooler", "volvo"]);
  assert.ok(T.mesmaPalavra("mangueira", "mangueiras") && T.mesmaPalavra("intercoler", "intercooler") && T.mesmaPalavra("dianteiro", "dianteira"));
  assert.ok(!T.mesmaPalavra("porca", "porta") && !T.mesmaPalavra("40981123", "40981124") && !T.mesmaPalavra("tubo", "tubulacao"));
  const l = [
    { id: 1, descricao: "Mangueira de Silicone Para Intercooler", referencia: "X-1" },
    { id: 2, descricao: "Tubo de saída da água", referencia: null },
    { id: 3, descricao: "Filtro de óleo", referencia: "0 986 452 041", codigo: null },
    { id: 4, descricao: "Graxa", referencia: null },
  ];
  assert.deepEqual(T.materiaisParecidos({ descricao: "Tubo do intercooler" }, l).map((m) => m.id), [1, 2]);
  assert.deepEqual(T.materiaisParecidos({ descricao: "Tubo para intercooler" }, [...l, { id: 9, descricao: "Tubo do intercooler" }])[0].id, 9,
    "o mesmo nome escrito de outro jeito vem primeiro");
  assert.deepEqual(T.materiaisParecidos({ descricao: "Elemento filtrante", referencia: "0986452041" }, l).map((m) => m.id), [3]);
  assert.deepEqual(T.materiaisParecidos({ id: 4, descricao: "Graxa" }, l), [], "não se acha a si mesmo");
  assert.deepEqual(T.materiaisParecidos({ descricao: "Correia dentada" }, l), []);
  // a marca, o lado e o material sozinhos não fazem duas peças parecidas
  const v = [
    { id: 11, descricao: "Silencioso Volvo FH" },
    { id: 12, descricao: "Amortecedor dianteiro Volvo FH D13" },
    { id: 13, descricao: "Junta da tampa de válvulas Elring" },
    { id: 14, descricao: "Batente de borracha traseiro" },
    { id: 15, descricao: "Graxa de lítio EP2 para rolamentos" },
    { id: 16, descricao: "Embreagem Volvo FH 540" },
  ];
  assert.deepEqual(T.materiaisParecidos({ descricao: "Radiador Volvo FH D13" }, v), [], "só a marca e o modelo em comum");
  assert.deepEqual(T.materiaisParecidos({ descricao: "Filtro Volvo FH 540" }, v), [], "o 540 do modelo não conta");
  assert.deepEqual(T.materiaisParecidos({ descricao: "Mangueira de borracha traseira" }, v), [], "só o material e o lado em comum");
  assert.deepEqual(T.materiaisParecidos({ descricao: "Junta da tampa" }, v).map((m) => m.id), [13], "o mesmo tipo de peça");
  assert.deepEqual(T.materiaisParecidos({ descricao: "Amortecedor traseiro" }, v).map((m) => m.id), [12]);
  assert.deepEqual(T.materiaisParecidos({ descricao: "Graxa azul" }, v).map((m) => m.id), [15], "o que se digita na busca, curto");
});

teste("juntar: o resumo das movimentações e o que impede juntar (o mesmo que o banco recusa)", () => {
  assert.equal(J.contarMovimentos([{ tipo: "saida" }]), "1 saída");
  assert.equal(J.contarMovimentos([{ tipo: "entrada" }, { tipo: "entrada" }, { tipo: "saida" }, { tipo: "saida", cancelada_em: "x" }]),
    "2 entradas, 1 saída e 1 cancelada");
  assert.equal(J.contarMovimentos([]), "nenhuma movimentação");
  assert.match(J.explicaJuncao("Tubo", [{ tipo: "saida" }]), /^“Tubo” tem 1 saída\. Ela passa para o cadastro certo como está —/);
  assert.match(J.explicaJuncao("Tubo", [{ tipo: "saida" }, { tipo: "entrada" }]), /tem 1 entrada e 1 saída\. Elas passam .* como estão —/);
  assert.match(J.explicaJuncao("Tubo", []), /não tem movimentação: juntar só tira este cadastro do estoque\./);
  const rep = { unidade: "un" }, certo = { unidade: "UN", ultima_vistoria: null };
  const saida = { tipo: "saida", registrado_em: "2026-12-10T12:59:09Z" };
  assert.deepEqual(J.impedimentosDaJuncao(rep, certo, [saida]), []);
  assert.match(J.impedimentosDaJuncao(rep, { unidade: "M" }, [saida])[0], /unidades são diferentes \(un e M\)/);
  assert.match(J.impedimentosDaJuncao(rep, certo, [saida, { tipo: "ajuste", registrado_em: "2026-12-10T13:00:00Z" }])[0], /já passou por vistoria/);
  assert.match(J.impedimentosDaJuncao(rep, { ...certo, ultima_vistoria: "2026-12-10T15:00:00Z" }, [saida])[0], /teve vistoria em/);
  assert.deepEqual(J.impedimentosDaJuncao(rep, { ...certo, ultima_vistoria: "2026-12-09T15:00:00Z" }, [saida]), [], "vistoria antes: junta");
  assert.deepEqual(J.impedimentosDaJuncao(rep, { ...certo, ultima_vistoria: "2026-12-10T15:00:00Z" }, [{ ...saida, cancelada_em: "x" }]), [],
    "no repetido só cancelada: junta");
});

teste("lista de frotas colada do Excel", () => {
  const r = T.lerListaDeFrotas("Frota\tModelo\tPlaca\r\nc-433\tScania R450\tABC-1D23\nC-433\trepetida\n\nT-12; Volvo FH; XYZ9876\nM-07 - Munck Hyva\n  k  1 \n" + "X".repeat(21));
  assert.deepEqual(r, [
    { numero: "C-433", descricao: "Scania R450", placa: "ABC1D23" },
    { numero: "T-12", descricao: "Volvo FH", placa: "XYZ9876" },
    { numero: "M-07", descricao: "Munck Hyva", placa: null },
    { numero: "K 1", descricao: null, placa: null },
  ]);
  assert.deepEqual(T.lerListaDeFrotas(""), []);
});

teste("filtroHistorico: frota e busca por referência e frota", () => {
  assert.equal(filtroHistorico({ frotaId: "9" }), "&frota_id=eq.9");
  const q = decodeURIComponent(filtroHistorico({ termo: "c-433" }));
  assert.ok(q.includes('referencia.ilike."*c-433*"') && q.includes('frota.ilike."*c-433*"'), q);
});

teste("todo ícone usado nas telas existe", () => {
  const ic = readFileSync(join(RAIZ, "js/icones.js"), "utf8");
  const existentes = new Set([...ic.matchAll(/^  ([a-z]+): '/gm)].map((m) => m[1]));
  for (const f of arquivos(join(RAIZ, "js"))) {
    for (const m of readFileSync(f, "utf8").matchAll(/icone\("([a-z]+)"/g)) {
      assert.ok(existentes.has(m[1]), `${relative(RAIZ, f)} usa o ícone "${m[1]}", que não existe`);
    }
  }
  const app = readFileSync(join(RAIZ, "js/app.js"), "utf8");
  for (const m of app.matchAll(/\["[a-z]*", "[^"]+", "([a-z]+)", \(\)/g)) assert.ok(existentes.has(m[1]), `menu: ícone "${m[1]}"`);
});

// ── o QR Code das etiquetas ──
// Os exemplos da norma ISO/IEC 18004 e um leitor que lê cada QR gerado de volta.

teste("QR: correção Reed-Solomon igual ao exemplo da norma (\"01234567\", 1-M)", () => {
  const dados = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
  assert.deepEqual(QR.correcaoRS(dados, 10), [0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
});

teste("QR: bits de formato e de versão iguais às tabelas da norma", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((m) => QR.bitsDeFormato(0, m)),
    [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0], "nível M, máscaras 0 a 7");
  assert.equal(QR.bitsDeFormato(1, 0), 0x77c4, "nível L, máscara 0");
  assert.equal(QR.bitsDeVersao(7), 0x07c94, "versão 7");
  assert.deepEqual([1, 2, 5, 7, 10].map(QR.posicoesDeAlinhamento), [[], [6, 18], [6, 30], [6, 22, 38], [6, 28, 50]]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(QR.capacidadeDeDados), [16, 28, 44, 64, 86, 108, 124, 154, 182, 216]);
});

teste("QR: o que se gera se lê de volta (todas as máscaras e tamanhos)", () => {
  const textos = ["A", "https://zodkaps.github.io/sala-aplicacao-direta/#/material/12",
    "Graxa de lítio — referência SKF LGWA 2/1 ç ã é", "x".repeat(100), "y".repeat(150), "z".repeat(213)];
  for (const t of textos) {
    for (let m = 0; m < 8; m++) {
      const q = QR.gerarQR(t, { mascara: m });
      assert.equal(lerQR(q.modulos), t, `versão ${q.versao}, máscara ${m}`);
    }
    const auto = QR.gerarQR(t);
    assert.equal(lerQR(auto.modulos), t);
  }
  assert.equal(QR.gerarQR("https://zodkaps.github.io/sala-aplicacao-direta/#/material/1234").versao, 5);
  assert.throws(() => QR.gerarQR("w".repeat(300)), /longo demais/);
  assert.match(QR.caminhoSVG([[true, false], [false, true]], 4), /^M4 4h1v1h-1zM5 5h1v1h-1z$/);
});

// ── a função `acessos` do Supabase (criar conta e senha provisória) ──
function adminFalso() {
  const contas = new Map(), perfis = new Map();
  return {
    contas, perfis,
    auth: {
      admin: {
        async createUser({ email, password, email_confirm, user_metadata }) {
          if ([...contas.values()].some((c) => c.email === email)) {
            return { data: null, error: { status: 422, message: "A user with this email address has already been registered" } };
          }
          const id = crypto.randomUUID();
          contas.set(id, { email, password, email_confirm });
          perfis.set(id, { id, email, nome: user_metadata.nome, papel: "pendente" });
          return { data: { user: { id } }, error: null };
        },
        async updateUserById(id, { password, email, email_confirm }) {
          const c = contas.get(id);
          if (!c) return { data: null, error: { message: "User not found" } };
          if (email !== undefined) {
            if ([...contas.entries()].some(([k, x]) => k !== id && x.email === email)) {
              return { data: null, error: { status: 422, code: "email_exists", message: "A user with this email address has already been registered" } };
            }
            c.email = email;
            c.email_confirm = email_confirm;
          }
          if (password !== undefined) c.password = password;
          return { data: {}, error: null };
        },
      },
    },
    from() {
      return {
        update: (campos) => ({ eq: async (_c, id) => { if (perfis.has(id)) Object.assign(perfis.get(id), campos); return { error: null }; } }),
        select: () => ({ eq: (_c, id) => ({ maybeSingle: async () => ({ data: perfis.has(id) ? { id, email: perfis.get(id).email } : null, error: null }) }) }),
      };
    },
  };
}

teste("função acessos: cria a conta já com o acesso, e recusa o que não serve", async () => {
  const a = adminFalso();
  const ok = await FN.tratar({ acao: "criar", email: " Karla@Exemplo-Teste.com.br ", nome: "  Karla   Teste ", senha: "Kpwzr48273", papel: "operador" }, a);
  assert.equal(ok.status, 200);
  const conta = a.contas.get(ok.corpo.id);
  assert.equal(conta.email, "karla@exemplo-teste.com.br");
  assert.equal(conta.email_confirm, true, "a conta já nasce confirmada");
  assert.deepEqual(a.perfis.get(ok.corpo.id), { id: ok.corpo.id, email: "karla@exemplo-teste.com.br", nome: "Karla Teste", papel: "operador" });
  assert.equal((await FN.tratar({ acao: "criar", email: "karla@exemplo-teste.com.br", nome: "Outra", senha: "Abcd12345", papel: "consulta" }, a)).status, 409);
  for (const [pedido, msg] of [
    [{ email: "sem-arroba", nome: "Fulano", senha: "Abcd12345", papel: "consulta" }, /e-mail/],
    [{ email: "f@exemplo-teste.com.br", nome: "F", senha: "Abcd12345", papel: "consulta" }, /nome/],
    [{ email: "f@exemplo-teste.com.br", nome: "Fulano", senha: "Abcd12345", papel: "pendente" }, /acesso/],
    [{ email: "f@exemplo-teste.com.br", nome: "Fulano", senha: "Abcd12345", papel: "chefe" }, /acesso/],
    [{ email: "f@exemplo-teste.com.br", nome: "Fulano", senha: "Ab12", papel: "consulta" }, /8 caracteres/],
    [{ email: "f@exemplo-teste.com.br", nome: "Fulano", senha: "abcdefghij", papel: "consulta" }, /letras e números/],
  ]) {
    const r = await FN.tratar({ acao: "criar", ...pedido }, a);
    assert.equal(r.status, 400, JSON.stringify(pedido));
    assert.match(r.corpo.erro, msg);
  }
  assert.equal(a.contas.size, 1, "nada além da primeira conta foi criado");
});

teste("função acessos: senha provisória para quem já tem conta", async () => {
  const a = adminFalso();
  const { corpo } = await FN.tratar({ acao: "criar", email: "b@exemplo-teste.com.br", nome: "Bia", senha: "Abcd12345", papel: "consulta" }, a);
  assert.equal((await FN.tratar({ acao: "senha", id: corpo.id, senha: "Nova12345x" }, a)).status, 200);
  assert.equal(a.contas.get(corpo.id).password, "Nova12345x");
  assert.equal((await FN.tratar({ acao: "senha", id: corpo.id, senha: "curta1" }, a)).status, 400);
  assert.equal((await FN.tratar({ acao: "senha", id: "nao-e-uuid", senha: "Nova12345x" }, a)).status, 400);
  assert.equal((await FN.tratar({ acao: "senha", id: crypto.randomUUID(), senha: "Nova12345x" }, a)).status, 404);
  assert.equal((await FN.tratar({ acao: "apagar-tudo" }, a)).status, 400);
});

teste("e-mail: a mesma regra no site e na função, e vale domínio sem ponto (o da empresa)", () => {
  const vale = ["nome.sobrenome@empresa", "a@b.com.br", "x+obra@sub.empresa-teste.com", "Joana.Teste@EMPRESA", "a_b-c@e1"];
  const naoVale = ["", "sem-arroba", "a@", "@empresa", "a b@empresa", "a@b@c", "a@.empresa", "a@empresa.", "a..b@empresa",
    ".a@empresa", "a.@empresa", "joão@empresa", "a@-empresa", "a@empresa-", "a@em..presa", "a@em presa", `${"a".repeat(250)}@empresa`];
  for (const e of vale) { assert.ok(T.emailValido(e), e); assert.ok(FN.emailValido(e), e); }
  for (const e of naoVale) { assert.ok(!T.emailValido(e), e); assert.ok(!FN.emailValido(e), e); }
  assert.ok(T.emailSemFinal("nome.sobrenome@empresa"));
  for (const e of ["a@b.com.br", "lixo", "", null]) assert.ok(!T.emailSemFinal(e), String(e));
});

teste("função acessos: cria a conta com e-mail sem o final (.com.br)", async () => {
  const a = adminFalso();
  const r = await FN.tratar({ acao: "criar", email: " Joana.Teste@Oficina-Teste ", nome: "Joana", senha: "Abcd12345", papel: "operador" }, a);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(a.contas.get(r.corpo.id).email, "joana.teste@oficina-teste");
});

teste("função acessos: cada recusa do Supabase vira a mensagem certa", async () => {
  const recusa = (error) => ({ auth: { admin: { createUser: async () => ({ data: null, error }) } } });
  const pedido = { acao: "criar", email: "f@oficina-teste", nome: "Fulano", senha: "Abcd12345", papel: "consulta" };
  for (const [error, status, msg] of [
    [{ status: 422, code: "weak_password", message: "Password should contain at least one character of each: ..." }, 400, /senha/],
    [{ status: 422, code: "email_exists", message: "A user with this email address has already been registered" }, 409, /Já existe/],
    [{ status: 422, message: "A user with this email address has already been registered" }, 409, /Já existe/],
    [{ status: 400, code: "validation_failed", message: "Unable to validate email address: invalid format" }, 400, /e-mail/],
    [{ status: 500, message: "Database error creating new user" }, 502, /não criou/],
  ]) {
    const r = await FN.tratar(pedido, recusa(error));
    assert.equal(r.status, status, error.message);
    assert.match(r.corpo.erro, msg);
  }
});

teste("senha provisória gerada sempre passa na regra (a mesma no site e na função)", () => {
  for (let i = 0; i < 300; i++) {
    const s = T.gerarSenha();
    assert.equal(T.senhaFraca(s), "", s);
    assert.equal(FN.senhaFraca(s), "", s);
    assert.ok(!/[ilo]/i.test(s.slice(1, 5)), s);
  }
  for (const s of ["", "Ab1", "abcdefgh", "12345678", "a".repeat(80) + "1", "Abcd1234"]) assert.equal(T.senhaFraca(s), FN.senhaFraca(s), s);
});

teste("função acessos: o administrador troca o e-mail de entrar", async () => {
  const a = adminFalso();
  const { corpo: c1 } = await FN.tratar({ acao: "criar", email: "eva@oficina-teste", nome: "Eva", senha: "Abcd12345", papel: "operador" }, a);
  await FN.tratar({ acao: "criar", email: "rui@oficina-teste", nome: "Rui", senha: "Abcd12345", papel: "operador" }, a);
  const ok = await FN.tratar({ acao: "email", id: c1.id, email: " Eva.Nova@Oficina-Teste " }, a);
  assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
  assert.equal(a.contas.get(c1.id).email, "eva.nova@oficina-teste");
  assert.equal(a.contas.get(c1.id).email_confirm, true, "o e-mail novo já vale, sem esperar confirmação");
  assert.equal(a.perfis.get(c1.id).email, "eva.nova@oficina-teste", "a lista de contas mostra o e-mail novo");
  assert.equal(a.contas.get(c1.id).password, "Abcd12345", "a senha não muda");
  for (const [pedido, status, msg] of [
    [{ id: c1.id, email: "rui@oficina-teste" }, 409, /outra conta/],
    [{ id: c1.id, email: "eva.nova@oficina-teste" }, 400, /já é o e-mail/],
    [{ id: c1.id, email: "sem arroba" }, 400, /e-mail/],
    [{ id: "nao-e-uuid", email: "x@oficina-teste" }, 400, /Conta inválida/],
    [{ id: crypto.randomUUID(), email: "x@oficina-teste" }, 404, /não encontrada/],
  ]) {
    const r = await FN.tratar({ acao: "email", ...pedido }, a);
    assert.equal(r.status, status, JSON.stringify(pedido));
    assert.match(r.corpo.erro, msg);
  }
  assert.equal(a.contas.get(c1.id).email, "eva.nova@oficina-teste", "as recusas não mexeram em nada");
  const falha = { ...a, auth: { admin: { updateUserById: async () => ({ data: null, error: { status: 500, message: "Database error" } }) } } };
  const r = await FN.tratar({ acao: "email", id: c1.id, email: "eva3@oficina-teste" }, falha);
  assert.equal(r.status, 502);
  assert.match(r.corpo.erro, /não trocou/);
});

// ── a assinatura de quem retira ──
teste("assinatura: o padrão do site é o mesmo do banco (e do Supabase de mentira)", () => {
  const sql = readFileSync(join(RAIZ, "sql/01_esquema.sql"), "utf8");
  const m = sql.match(/assinatura ~ '([^']+)'/);
  assert.ok(m, "o padrão da assinatura sumiu do sql/01_esquema.sql");
  assert.equal(m[1], A.ASSINATURA_PADRAO);
  assert.ok(sql.includes(`char_length(assinatura) between 12 and ${A.MAXIMO}`), "o tamanho máximo bate com o do banco");
  const falso = readFileSync(join(RAIZ, "testes/supabase_falso.mjs"), "utf8");
  assert.ok(falso.includes(`const RE_ASSINATURA = /${A.ASSINATURA_PADRAO.replace(/\//g, "\\/")}/;`), "o padrão do falso é outro");
});

teste("assinatura: os traços viram o caminho curto, e o caminho vira os traços de volta", () => {
  const tracos = [[[10.4, 20.6], [12, 20.6], [12.2, 20.9], [30, 40]], [[100, 100]], [[-5, 400], [700, -2]]];
  const c = A.caminhoDosTracos(tracos);
  assert.equal(c, "M10 21l2 0 18 19M100 100l0 0M0 300l600 -300");
  assert.ok(A.assinaturaValida(c));
  assert.deepEqual(A.tracosDoCaminho(c), [[[10, 21], [12, 21], [30, 40]], [[100, 100]], [[0, 300], [600, 0]]]);
  assert.equal(A.caminhoDosTracos([]), "");
  for (const ruim of ["", "M1 1", "M1 1l", "M1 1l1", "M1 1l1 1 1", "m1 1l1 1", "M1 1l1 1;", "M1000 1l1 1", "M1 1l1 1\nM2 2l0 0",
    "<script>", "M1 1l1 1 " + "1 1 ".repeat(10), null, 42]) {
    assert.ok(!A.assinaturaValida(ruim), String(ruim).slice(0, 30));
  }
});

teste("assinatura: rabisco curto não vale; assinatura comprida demais é reduzida até caber no banco", () => {
  assert.ok(A.tinta([[[0, 0], [3, 4]]]) === 5);
  assert.ok(A.tinta([[[0, 0], [20, 0]], [[50, 50]]]) < A.MINIMO_DE_TINTA);
  // um zigue-zague de 9000 pontos: passa de 40 mil caracteres e precisa caber
  const longo = [Array.from({ length: 9000 }, (_, i) => [(i * 7) % 600, i % 2 ? 250 : 20])];
  assert.ok(A.caminhoDosTracos(longo).length > A.MAXIMO);
  const c = A.caminhoQueCabe(longo);
  assert.ok(c.length <= A.MAXIMO && A.assinaturaValida(c), String(c.length));
  assert.equal(A.tracosDoCaminho(c)[0][0].join(), "0,20", "começa no mesmo ponto");
});

teste("assinatura: a caixa em volta do traço tem folga e a proporção de uma assinatura", () => {
  assert.equal(A.caixaDosTracos([[[100, 100], [300, 150]]]), "90 90 220 70");
  const [, , w, h] = A.caixaDosTracos([[[100, 100], [110, 200]]]).split(" ").map(Number);
  assert.ok(w >= 2 * h, `${w} × ${h}`);
  assert.equal(A.caixaDosTracos([]), `0 0 ${A.LARGURA} ${A.ALTURA}`);
});

// ── o relatório ──
teste("relatório: contas por material, sem as canceladas", () => {
  const l = [
    { id: 1, tipo: "entrada", material_id: 1, material: "Óleo 15W40", unidade: "L", quantidade: 20 },
    { id: 2, tipo: "saida", material_id: 1, material: "Óleo 15W40", unidade: "L", quantidade: 0.1, assinada: true },
    { id: 3, tipo: "saida", material_id: 1, material: "Óleo 15W40", unidade: "L", quantidade: 0.2, assinada: false },
    { id: 4, tipo: "saida", material_id: 2, material: "Abraçadeira", unidade: "UN", quantidade: 5, assinada: true, cancelada_em: "2026-12-02T10:00:00Z" },
    { id: 5, tipo: "ajuste", material_id: 2, material: "Abraçadeira", unidade: "UN", quantidade: -3 },
    { id: 6, tipo: "ajuste", material_id: 2, material: "Abraçadeira", unidade: "UN", quantidade: 1 },
  ];
  const r = resumoDoRelatorio(l);
  assert.deepEqual(r.total, { saidas: 2, entradas: 1, vistorias: 2, canceladas: 1, assinadas: 1, semAssinatura: 1 });
  assert.deepEqual(r.materiais.map((m) => [m.material, m.entrou, m.saiu, m.acerto]), [
    ["Abraçadeira", 0, 0, -2],
    ["Óleo 15W40", 20, 0.3, 0],
  ]);
  assert.deepEqual(resumoDoRelatorio([]).materiais, []);
  assert.ok(MAXIMO_DO_RELATORIO >= 1000);
});

teste("relatório: o período dos campos de data e os atalhos", () => {
  const p = T.periodoDosCampos("2026-12-01", "2026-12-07");
  assert.equal(new Date(p.desde).getTime(), new Date(2026, 11, 1).getTime());
  assert.equal(new Date(p.ate).getTime(), new Date(2026, 11, 8).getTime(), "o último dia entra inteiro");
  assert.ok(T.periodoDosCampos("2026-12-07", "2026-12-07"));
  for (const [a, b] of [["2026-12-08", "2026-12-07"], ["", "2026-12-07"], ["2026-02-30", "2026-03-01"], ["07/12/2026", "2026-12-08"]]) {
    assert.equal(T.periodoDosCampos(a, b), null, `${a} a ${b}`);
  }
  assert.equal(T.dataDoCampo("2026-12-07"), "07/12/2026");
  assert.equal(T.dataDoCampo("lixo"), "");
  assert.equal(T.diaDoCampo(new Date(2026, 0, 5)), "2026-01-05");
  const hoje = new Date(2026, 0, 15, 9, 30);
  assert.deepEqual(periodoDoAtalho("hoje", hoje), ["2026-01-15", "2026-01-15"]);
  assert.deepEqual(periodoDoAtalho("7dias", hoje), ["2026-01-09", "2026-01-15"]);
  assert.deepEqual(periodoDoAtalho("mes", hoje), ["2026-01-01", "2026-01-15"]);
  assert.deepEqual(periodoDoAtalho("mespassado", hoje), ["2025-12-01", "2025-12-31"], "janeiro: o mês passado é dezembro do ano anterior");
  assert.deepEqual(periodoDoAtalho("mespassado", new Date(2026, 2, 31)), ["2026-02-01", "2026-02-28"]);
  assert.equal(periodoDoAtalho("qualquer", hoje), null);
});

teste("filtroHistorico: entradas e saídas sem vistoria, até uma data, e busca por quem acompanhou", () => {
  assert.equal(filtroHistorico({ tipo: "movimento" }), "&tipo=in.(entrada,saida)");
  assert.equal(filtroHistorico({ ate: "2026-12-08T03:00:00.000Z" }), "&registrado_em=lt.2026-12-08T03%3A00%3A00.000Z");
  assert.ok(decodeURIComponent(filtroHistorico({ termo: "ana" })).includes('acompanhou.ilike."*ana*"'));
  assert.equal(quemAcompanhou({ acompanhou: "Conta Teste", responsavel: null }), "Conta Teste");
  assert.equal(quemAcompanhou({ acompanhou: null, responsavel: "Pessoa Antiga" }), "Pessoa Antiga");
  assert.equal(quemAcompanhou({}), "—");
});

// ── o service worker guarda todos os arquivos do site ──
function arquivos(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? arquivos(p) : [p];
  });
}

teste("sw.js lista todo arquivo de js/, css/, img/ e fontes/ (e só arquivos que existem)", () => {
  const sw = readFileSync(join(RAIZ, "sw.js"), "utf8");
  const lista = [...sw.matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
  for (const d of ["js", "css", "img", "fontes"]) {
    for (const f of arquivos(join(RAIZ, d)).filter((x) => !x.endsWith(".txt"))) {
      const r = relative(RAIZ, f).split("\\").join("/");
      assert.ok(lista.includes(r), `falta no sw.js: ${r}`);
    }
  }
  for (const f of lista) assert.ok(existsSync(join(RAIZ, f)), `o sw.js lista um arquivo que não existe: ${f}`);
});

// ── segurança do código ──
teste("texto de gente nunca entra por innerHTML/outerHTML/insertAdjacentHTML", () => {
  for (const f of arquivos(join(RAIZ, "js"))) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/.test(s), relative(RAIZ, f));
  }
});

teste("index.html: CSP fechada e nenhum script embutido", () => {
  const h = readFileSync(join(RAIZ, "index.html"), "utf8");
  const csp = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(csp.includes("script-src 'self'") && !csp.includes("unsafe"), csp);
  assert.ok(csp.includes("connect-src 'self' https://ogaaapaondalugvezdtd.supabase.co"), csp);
  assert.ok(!/<script(?![^>]*src=)[^>]*>/.test(h), "script embutido no HTML");
  assert.ok(!/ on[a-z]+="/.test(h), "atributo on…= no HTML");
});

teste("Trusted Types ligado, sem referrer, e nada no código que interprete HTML", () => {
  const h = readFileSync(join(RAIZ, "index.html"), "utf8");
  const csp = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(csp.includes("require-trusted-types-for 'script'") && csp.includes("trusted-types sad"), csp);
  assert.ok(h.includes('<meta name="referrer" content="no-referrer">'));
  for (const f of arquivos(join(RAIZ, "js"))) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/DOMParser|parseFromString|createContextualFragment|srcdoc|setTimeout\(\s*["'`]/.test(s), relative(RAIZ, f));
  }
});

teste("nenhum e-mail de verdade no repositório (ele é público; nome da equipe também não entra)", () => {
  // "@(makro)" com parênteses: o próprio texto daqui não casa com a regra.
  const proibidos = /@(gmail|hotmail|outlook|yahoo|live|icloud|bol|uol|terra)\.|@(makro)/i;
  const pastas = ["js", "css", "sql", "testes", "supabase"].flatMap((d) => arquivos(join(RAIZ, d)));
  for (const f of [...pastas, ...["README.md", "CLAUDE.md", "index.html", "sw.js"].map((x) => join(RAIZ, x))]) {
    if (!existsSync(f)) continue;
    const m = readFileSync(f, "utf8").match(proibidos);
    assert.ok(!m, `${relative(RAIZ, f)}: "${m && m[0]}"`);
  }
});

teste("a chave do config.js é a publicável (nunca a secreta)", () => {
  const c = readFileSync(join(RAIZ, "js/config.js"), "utf8");
  assert.ok(/chave: "sb_publishable_[A-Za-z0-9_-]+"/.test(c));
  assert.ok(!/service_role|sb_secret_/.test(c.replace(/\/\/.*$/gm, "")));
});

teste(":hover só dentro de @media (hover: hover)", () => {
  const css = readFileSync(join(RAIZ, "css/app.css"), "utf8");
  const i = css.indexOf("@media (hover: hover)");
  assert.ok(i > 0);
  assert.ok(!css.slice(0, i).includes(":hover"), ":hover fora do @media");
});

await Promise.all(pendentes);
console.log(process.exitCode ? `\nfalhou (${n} passaram)` : `✓ ${n} testes de unidade passaram`);
