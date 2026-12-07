// O relatório para conferir a sala (07/12/2026, pedido do PCM): num período,
// quanto entrou e quanto saiu de cada material, e cada movimentação com quem
// retirou, onde vai ser aplicada, quem acompanhou (a conta que registrou) e a
// assinatura de quem retirou, feita com o dedo na hora da retirada. Sai em A4
// pelo "Imprimir" (que também salva em PDF) e em planilha.
//
// As canceladas aparecem riscadas e ficam fora das contas. A folha é sempre
// papel (branca nos dois temas): a tela mostra o que vai sair impresso.

import { el, adiar, aviso, baixar, campo } from "../ui.js";
import * as supa from "../supa.js";
import * as D from "../dados.js";
import { icone } from "../icones.js";
import { svgDaAssinatura } from "../assinatura.js";
import { dataHora, formatarQtd, diaDoCampo, dataDoCampo, periodoDosCampos } from "../texto.js";
import {
  filtroHistorico, lerHistorico, csvDoHistorico, quemAcompanhou, diferencaDaVistoria,
  miniatura, carregarMiniaturas, titulo,
} from "./comum.js";

const TIPOS = [["movimento", "Entradas e saídas"], ["saida", "Saídas"], ["entrada", "Entradas"], ["tudo", "Com as vistorias"]];
const TITULOS = {
  movimento: "Relatório de entradas e saídas",
  saida: "Relatório de saídas",
  entrada: "Relatório de entradas",
  tudo: "Relatório de entradas, saídas e vistorias",
};
const ATALHOS = [["hoje", "Hoje"], ["7dias", "7 dias"], ["mes", "Este mês"], ["mespassado", "Mês passado"]];
const NOMES = { saida: "Saída", entrada: "Entrada", ajuste: "Vistoria" };
/** Mais que isso não se lê num relatório (nem a página aguenta): diminua o período. */
export const MAXIMO_DO_RELATORIO = 2000;

const arred = (n) => Math.round(n * 1000) / 1000;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** O período de um atalho, como valores dos campos de data ([de, até]). */
export function periodoDoAtalho(nome, hoje = new Date()) {
  const a = hoje.getFullYear(), m = hoje.getMonth(), d = hoje.getDate();
  const dia = (ano, mes, di) => diaDoCampo(new Date(ano, mes, di));
  switch (nome) {
    case "hoje": return [dia(a, m, d), dia(a, m, d)];
    case "7dias": return [dia(a, m, d - 6), dia(a, m, d)];
    case "mes": return [dia(a, m, 1), dia(a, m, d)];
    case "mespassado": return [dia(a, m - 1, 1), dia(a, m, 0)];
    default: return null;
  }
}

/** As contas do relatório: quantas de cada tipo e, por material, quanto
 *  entrou, saiu e foi acertado na vistoria. As canceladas ficam fora. */
export function resumoDoRelatorio(linhas) {
  const total = { saidas: 0, entradas: 0, vistorias: 0, canceladas: 0, assinadas: 0, semAssinatura: 0 };
  const por = new Map();
  for (const m of linhas) {
    if (m.cancelada_em) { total.canceladas += 1; continue; }
    let r = por.get(m.material_id);
    if (!r) {
      r = {
        material_id: m.material_id, material: m.material || "", referencia: m.referencia || "",
        codigo: m.codigo || "", unidade: m.unidade || "", entrou: 0, saiu: 0, acerto: 0,
      };
      por.set(m.material_id, r);
    }
    const q = Number(m.quantidade) || 0;
    if (m.tipo === "saida") {
      r.saiu += q;
      total.saidas += 1;
      if (m.assinada) total.assinadas += 1; else total.semAssinatura += 1;
    } else if (m.tipo === "entrada") {
      r.entrou += q;
      total.entradas += 1;
    } else if (m.tipo === "ajuste") {
      r.acerto += q;
      total.vistorias += 1;
    }
  }
  const materiais = [...por.values()]
    .map((r) => ({ ...r, entrou: arred(r.entrou), saiu: arred(r.saiu), acerto: arred(r.acerto) }))
    .sort((x, y) => x.material.localeCompare(y.material, "pt-BR"));
  return { total, materiais };
}

/** As assinaturas das saídas, cem por pedido (quatro pedidos de cada vez):
 *  elas não vêm na vista `historico`, que é lida pela lista o tempo todo. */
async function lerAssinaturas(ids) {
  const mapa = new Map();
  const pedacos = [];
  for (let i = 0; i < ids.length; i += 100) pedacos.push(ids.slice(i, i + 100));
  for (let i = 0; i < pedacos.length; i += 4) {
    const res = await Promise.all(pedacos.slice(i, i + 4).map((p) =>
      supa.ler(`movimentacoes?select=id,assinatura&id=in.(${p.map(Number).join(",")})`)));
    for (const l of res) for (const x of l) mapa.set(x.id, x.assinatura);
  }
  return mapa;
}

const comUnidade = (n, u) => `${formatarQtd(n)} ${u}`;
const comSinal = (n, u) => (n ? `${n > 0 ? "+" : "−"}${formatarQtd(Math.abs(n))} ${u}` : "—");

function folhaDoRelatorio({ linhas, assinaturas, f, passou }) {
  const { total, materiais } = resumoDoRelatorio(linhas);
  const so = f.tipo === "saida" || f.tipo === "entrada" ? f.tipo : null;
  const comEntradas = so !== "saida";
  const comSaidas = so !== "entrada";
  const comVistorias = f.tipo === "tudo";
  const p = D.estado.perfil || {};

  // ── as colunas da lista (o rótulo de cada célula serve à tela estreita) ──
  const assinaturaDe = (m) => {
    if (m.tipo !== "saida") return null;
    if (!m.assinada) return el("span", { class: "sem-assinatura" }, "sem assinatura (antes de 07/12/2026)");
    if (!assinaturas.has(m.id)) return el("span", { class: "sem-assinatura" }, "a assinatura não carregou");
    return svgDaAssinatura(assinaturas.get(m.id), `Assinatura de ${m.retirante || "quem retirou"}`);
  };
  const colunas = [
    { t: "Data", v: (m) => dataHora(m.registrado_em) },
    !so && { t: "Tipo", v: (m) => el("span", { class: `tipo-rel ${m.tipo}` }, NOMES[m.tipo] || m.tipo) },
    {
      t: "Material", c: "col-material",
      v: (m) => [
        el("span", { class: "riscar" }, m.material),
        m.referencia || m.codigo
          ? el("small", {}, [m.referencia ? `Ref. ${m.referencia}` : "", m.codigo ? `Protheus ${m.codigo}` : ""].filter(Boolean).join(" · "))
          : null,
        m.obs ? el("small", {}, `Obs.: ${m.obs}`) : null,
        m.cancelada_em
          ? el("small", { class: "cancelou" },
            `Cancelada em ${dataHora(m.cancelada_em)} por ${m.cancelada_por_nome || "—"}${m.motivo_cancelamento ? `: ${m.motivo_cancelamento}` : ""}`)
          : null,
      ],
    },
    {
      t: "Qtd.", c: "col-num",
      v: (m) => el("span", { class: "riscar" }, m.tipo === "ajuste" ? diferencaDaVistoria(m) : comUnidade(m.quantidade, m.unidade)),
    },
    {
      t: so === "saida" ? "Retirou" : so === "entrada" ? "Recebeu" : "Retirou / recebeu",
      r: (m) => (m.tipo === "saida" ? "Retirou" : m.tipo === "entrada" ? "Recebeu" : "Contagem"),
      v: (m) => (m.tipo === "saida"
        ? [m.retirante || "—", m.retirante_matricula ? el("small", {}, `mat. ${m.retirante_matricula}`) : null]
        : m.tipo === "entrada"
          ? m.responsavel || "—"
          : [`Contado: ${comUnidade(m.contado, m.unidade)}`, el("small", {}, `O sistema tinha ${formatarQtd(m.saldo_antes)}`)]),
    },
    {
      t: so === "saida" ? "Onde vai ser aplicada" : so === "entrada" ? "Origem" : "Onde / origem",
      r: (m) => (m.tipo === "saida" ? "Onde vai ser aplicada" : "Origem"),
      v: (m) => {
        if (m.tipo === "saida") return [m.frota ? `Frota ${m.frota}` : "", m.destino || ""].filter(Boolean).join(" · ") || "—";
        if (m.tipo === "entrada") {
          return [m.entregue_por ? `De: ${m.entregue_por}` : "", m.documento ? `Doc.: ${m.documento}` : ""].filter(Boolean).join(" · ") || null;
        }
        return null;
      },
    },
    {
      t: so === "saida" ? "Acompanhou" : so === "entrada" ? "Registrou" : "Acompanhou / registrou",
      r: (m) => (m.tipo === "saida" ? "Acompanhou" : "Registrou"),
      v: (m) => (m.tipo === "saida" ? quemAcompanhou(m) : m.registrado_por_nome || "—"),
    },
    comSaidas && { t: "Assinatura de quem retirou", r: () => "Assinatura", c: "ass-rel", v: assinaturaDe },
    f.fotos && { t: "Foto", c: "foto-rel", v: (m) => (m.tipo === "ajuste" ? null : miniatura(m.foto, "mini mini-rel")) },
  ].filter(Boolean);

  const celula = (col, m) => {
    const v = col.v(m);
    const vazia = v == null || v === "";
    return el("td", { "data-rotulo": col.r ? col.r(m) : col.t, class: [col.c, vazia ? "vazia" : ""].filter(Boolean).join(" ") || null },
      el("div", { class: "v" }, vazia ? "—" : v));
  };

  const item = (n, um, varios, extra) => el("li", {}, el("strong", {}, String(n)), ` ${n === 1 ? um : varios}`, extra || null);
  const numeros = el("ul", { class: "rel-numeros" },
    comSaidas ? item(total.saidas, "saída", "saídas", total.saidas
      ? el("small", {}, ` (${plural(total.assinadas, "assinada", "assinadas")}` +
        `${total.semAssinatura ? `, ${total.semAssinatura} de antes da assinatura` : ""})`)
      : null) : null,
    comEntradas ? item(total.entradas, "entrada", "entradas") : null,
    comVistorias ? item(total.vistorias, "vistoria", "vistorias") : null,
    total.canceladas ? item(total.canceladas, "cancelada", "canceladas",
      el("small", {}, total.canceladas === 1 ? " (riscada, fora das contas)" : " (riscadas, fora das contas)")) : null);

  const resumo = materiais.length ? [
    el("h2", {}, "Por material"),
    el("div", { class: "rolagem-tabela" }, el("table", { class: "tabela-rel tabela-resumo" },
      el("thead", {}, el("tr", {},
        el("th", {}, "Material"),
        comEntradas ? el("th", { class: "col-num" }, "Entrou") : null,
        comSaidas ? el("th", { class: "col-num" }, "Saiu") : null,
        comVistorias ? el("th", { class: "col-num" }, "Acerto na vistoria") : null)),
      el("tbody", {}, ...materiais.map((r) => el("tr", {},
        el("td", {}, r.material,
          r.referencia || r.codigo ? el("small", {}, [r.referencia ? `Ref. ${r.referencia}` : "", r.codigo ? `Protheus ${r.codigo}` : ""].filter(Boolean).join(" · ")) : null),
        comEntradas ? el("td", { class: "col-num" }, r.entrou ? comUnidade(r.entrou, r.unidade) : "—") : null,
        comSaidas ? el("td", { class: "col-num" }, r.saiu ? comUnidade(r.saiu, r.unidade) : "—") : null,
        comVistorias ? el("td", { class: "col-num" }, comSinal(r.acerto, r.unidade)) : null))))),
  ] : [];

  const busca = f.termo.trim();
  return el("article", { class: "folha-relatorio" },
    el("header", { class: "rel-cabeca" },
      el("div", {},
        el("h1", {}, TITULOS[f.tipo]),
        el("p", {}, "Sala de Aplicação Direta · Manutenção"),
        el("p", {}, `Período: ${dataDoCampo(f.de)} a ${dataDoCampo(f.ate)}${busca ? ` · busca: “${busca}”` : ""}`),
        el("p", { class: "gerado" }, `Gerado em ${dataHora(new Date().toISOString())} por ${p.nome || "—"}`)),
      el("img", { src: "img/makro.svg", alt: "Makro", width: 110, height: 25, class: "rel-logo" })),
    passou ? el("p", { class: "rel-passou" },
      `Só as primeiras ${MAXIMO_DO_RELATORIO} movimentações do período: para ver todas, diminua o período ou busque.`) : null,
    numeros,
    resumo,
    el("h2", {}, `Movimentações (${linhas.length})`),
    el("div", { class: "rolagem-tabela" }, el("table", { class: "tabela-rel tabela-mov" },
      el("thead", {}, el("tr", {}, ...colunas.map((c) => el("th", { class: c.c || null }, c.t)))),
      el("tbody", {}, ...linhas.map((m) =>
        el("tr", { class: `${m.tipo}${m.cancelada_em ? " cancelada" : ""}` }, ...colunas.map((c) => celula(c, m))))))),
    el("p", { class: "rel-nota" },
      comSaidas
        ? "Quem acompanhou a saída é a conta que registrou. A assinatura é de quem retirou, feita com o dedo na tela na hora " +
          "da retirada, depois de ver o que estava levando; fica gravada com o registro e não se troca depois. " +
          "Saídas de antes de 07/12/2026 não têm assinatura. "
        : "",
      "As canceladas aparecem riscadas e não entram nas contas."),
    el("div", { class: "rel-visto" },
      el("span", {}, "Conferido por"), el("span", {}, "Data"), el("span", {}, "Assinatura")));
}

export function telaRelatorio(raiz, ctx) {
  const [deMes, ateMes] = periodoDoAtalho("mes");
  const f = {
    de: dataDoCampo(ctx.query.de) ? ctx.query.de : deMes,
    ate: dataDoCampo(ctx.query.ate) ? ctx.query.ate : ateMes,
    tipo: TIPOS.some(([v]) => v === ctx.query.tipo) ? ctx.query.tipo : "movimento",
    termo: "",
    fotos: false,
  };
  let geracao = 0;
  let atual = null;            // as linhas do relatório que está na tela
  let prontas = Promise.resolve();

  const lugar = el("div", { class: "lugar-relatorio" });
  const status = el("p", { class: "status-relatorio nao-imprimir", role: "status", "aria-live": "polite" });
  const textoImprimir = el("span", {}, "Imprimir ou salvar PDF");
  const imprimir = el("button", { type: "button", class: "botao primario", disabled: true }, icone("imprimir", 18), textoImprimir);
  const csv = el("button", { type: "button", class: "botao discreto", disabled: true }, icone("baixar", 18), "Planilha");

  const de = el("input", { type: "date", value: f.de, max: diaDoCampo(), required: true });
  const ate = el("input", { type: "date", value: f.ate, max: diaDoCampo(), required: true });
  const atalhos = ATALHOS.map(([v, t]) => el("button", {
    type: "button", class: "chip", "aria-pressed": "false",
    onclick: () => { [f.de, f.ate] = periodoDoAtalho(v); de.value = f.de; ate.value = f.ate; marcarAtalho(); gerar(); },
  }, t));
  function marcarAtalho() {
    ATALHOS.forEach(([v], i) => {
      const [a, b] = periodoDoAtalho(v);
      const sim = a === f.de && b === f.ate;
      atalhos[i].classList.toggle("ativo", sim);
      atalhos[i].setAttribute("aria-pressed", String(sim));
    });
  }
  const aoMudarData = () => { f.de = de.value; f.ate = ate.value; marcarAtalho(); gerarLogo(); };
  de.addEventListener("change", aoMudarData);
  ate.addEventListener("change", aoMudarData);

  const botoesTipo = TIPOS.map(([v, t]) => el("button", {
    type: "button", class: `chip${f.tipo === v ? " ativo" : ""}`, "aria-pressed": String(f.tipo === v),
    onclick: (ev) => {
      f.tipo = v;
      for (const b of botoesTipo) { b.classList.remove("ativo"); b.setAttribute("aria-pressed", "false"); }
      ev.currentTarget.classList.add("ativo");
      ev.currentTarget.setAttribute("aria-pressed", "true");
      gerar();
    },
  }, t));

  const busca = el("input", {
    type: "search", class: "busca", placeholder: "Filtrar por material, referência, frota, pessoa, nota…",
    "aria-label": "Filtrar o relatório", enterkeyhint: "search", autocomplete: "off",
  });
  busca.addEventListener("input", adiar(() => { f.termo = busca.value; gerar(); }, 400));

  const fotos = el("input", { type: "checkbox" });
  fotos.addEventListener("change", () => { f.fotos = fotos.checked; gerar(); });

  const gerarLogo = adiar(() => gerar(), 300);

  async function gerar() {
    const g = ++geracao;
    imprimir.disabled = true;
    csv.disabled = true;
    const periodo = periodoDosCampos(f.de, f.ate);
    if (!periodo) {
      atual = null;
      lugar.replaceChildren();
      status.textContent = "Escolha as duas datas, a primeira antes (ou no mesmo dia) da última.";
      return;
    }
    status.textContent = "Montando o relatório…";
    lugar.classList.add("carregando");
    try {
      const filtros = filtroHistorico({ tipo: f.tipo === "tudo" ? "" : f.tipo, desde: periodo.desde, ate: periodo.ate, termo: f.termo });
      let linhas = await lerHistorico(filtros, { antigas: true, maximo: MAXIMO_DO_RELATORIO });
      if (g !== geracao) return;
      const passou = linhas.length > MAXIMO_DO_RELATORIO;
      if (passou) linhas = linhas.slice(0, MAXIMO_DO_RELATORIO);
      const assinaturas = await lerAssinaturas(linhas.filter((m) => m.tipo === "saida" && m.assinada).map((m) => m.id));
      if (g !== geracao) return;
      atual = linhas;
      if (!linhas.length) {
        lugar.replaceChildren(el("p", { class: "nada" }, "Nenhuma movimentação nesse período com esses filtros."));
        status.textContent = "";
        return;
      }
      const folha = folhaDoRelatorio({ linhas, assinaturas, f, passou });
      for (const i of folha.querySelectorAll("img")) i.loading = "eager"; // a impressão não rola até elas
      lugar.replaceChildren(folha);
      status.textContent = "";
      imprimir.disabled = false;
      csv.disabled = false;
      // As fotos chegam depois: a impressão espera por elas (até 10 s).
      prontas = f.fotos ? carregarMiniaturas(folha).then(() => esperarImagens(folha)) : Promise.resolve();
    } catch (e) {
      if (g !== geracao) return;
      atual = null;
      lugar.replaceChildren();
      status.textContent = e.message;
    } finally {
      if (g === geracao) lugar.classList.remove("carregando");
    }
  }

  imprimir.addEventListener("click", async () => {
    imprimir.disabled = true;
    textoImprimir.textContent = "Preparando…";
    try { await Promise.race([prontas, new Promise((r) => { setTimeout(r, 10000); })]); } catch { /* imprime assim mesmo */ }
    imprimir.disabled = false;
    textoImprimir.textContent = "Imprimir ou salvar PDF";
    // O título da página vira o nome do arquivo, quando se salva em PDF.
    const antes = document.title;
    document.title = `Relatório da sala de aplicação direta ${dataDoCampo(f.de).replaceAll("/", "-")} a ${dataDoCampo(f.ate).replaceAll("/", "-")}`;
    window.addEventListener("afterprint", () => { document.title = antes; }, { once: true });
    window.print();
  });

  csv.addEventListener("click", () => {
    if (!atual || !atual.length) { aviso("Não há movimentações no relatório.", "alerta"); return; }
    baixar(`relatorio-sala-aplicacao-direta-${f.de}-a-${f.ate}.csv`, csvDoHistorico(atual));
  });

  raiz.append(
    el("div", { class: "nao-imprimir" },
      titulo("Relatório"),
      el("p", { class: "explica" },
        "Para conferir o que entrou e o que saiu da sala num período: o total de cada material e cada movimentação, " +
        "com quem retirou, quem acompanhou e a assinatura de quem retirou. Imprima em A4 ou salve em PDF."),
      el("div", { class: "filtros filtros-relatorio" },
        el("div", { class: "periodo" },
          campo("De", de),
          campo("Até", ate),
          el("div", { class: "chips", role: "group", "aria-label": "Atalhos de período" }, ...atalhos)),
        el("div", { class: "chips", role: "group", "aria-label": "O que entra no relatório" }, ...botoesTipo),
        busca,
        el("label", { class: "marcar" }, fotos, "Com as fotos de cada movimentação")),
      el("div", { class: "acoes acoes-relatorio" }, imprimir, csv),
      status),
    lugar);
  marcarAtalho();
  gerar();
  return {};
}

/** Espera as imagens que já têm endereço terminarem de chegar. */
function esperarImagens(raiz) {
  return Promise.all([...raiz.querySelectorAll("img")].filter((i) => i.src)
    .map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
}
