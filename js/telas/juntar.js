// Juntar cadastros (10/12/2026): o mesmo material cadastrado duas vezes — a
// saída foi lançada num cadastro novo, e o material já estava no outro. O
// administrador escolhe o cadastro certo, vê o que vai mudar e escreve o
// motivo; o banco (juntar_materiais) passa as movimentações deste cadastro para
// o certo como estão — foto, assinatura, data e quem registrou — e tira este do
// cadastro. A junção fica registrada em `juncoes`: a ficha de cada movimentação
// diz de onde ela veio, e a etiqueta QR deste cadastro leva ao certo.

import { el, janela, aviso, ocupar, confirmar } from "../ui.js";
import * as supa from "../supa.js";
import * as D from "../dados.js";
import { formatarQtd, dataHora, materiaisParecidos, normalizar } from "../texto.js";
import { seletor, detalheMaterial } from "./comum.js";

const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const NOMES = { entrada: ["entrada", "entradas"], saida: ["saída", "saídas"], ajuste: ["vistoria", "vistorias"] };

/** "1 saída" · "2 entradas e 1 saída" · "1 entrada e 1 cancelada". */
export function contarMovimentos(movs) {
  const conta = {};
  let canceladas = 0;
  for (const m of movs) {
    if (m.cancelada_em) canceladas += 1;
    else conta[m.tipo] = (conta[m.tipo] || 0) + 1;
  }
  const partes = Object.keys(NOMES).filter((t) => conta[t]).map((t) => `${conta[t]} ${NOMES[t][conta[t] === 1 ? 0 : 1]}`);
  if (canceladas) partes.push(`${canceladas} cancelada${canceladas === 1 ? "" : "s"}`);
  if (!partes.length) return "nenhuma movimentação";
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** O que a janela diz deste cadastro, no singular ou no plural. */
export function explicaJuncao(descricao, movs) {
  if (!movs.length) return `“${descricao}” não tem movimentação: juntar só tira este cadastro do estoque.`;
  const como = movs.length === 1 ? "Ela passa para o cadastro certo como está" : "Elas passam para o cadastro certo como estão";
  return `“${descricao}” tem ${contarMovimentos(movs)}. ${como} — foto, assinatura, data e quem registrou —, e este cadastro sai do estoque.`;
}

/** O que impede juntar — o banco recusa o mesmo, aqui só se avisa antes:
 *  unidade diferente, vistoria neste cadastro, ou vistoria no certo depois das
 *  movimentações deste (a contagem já acertou: juntar contaria duas vezes). */
export function impedimentosDaJuncao(rep, certo, movs) {
  const l = [];
  if (normalizar(rep.unidade) !== normalizar(certo.unidade)) {
    l.push(`As unidades são diferentes (${rep.unidade} e ${certo.unidade}): acerte a unidade de um dos dois antes de juntar.`);
  }
  if (movs.some((m) => m.tipo === "ajuste")) {
    l.push("Este cadastro já passou por vistoria: juntar deixaria o saldo do certo errado. Apague antes a vistoria dele.");
  }
  const validas = movs.filter((m) => !m.cancelada_em).map((m) => new Date(m.registrado_em).getTime());
  if (certo.ultima_vistoria && validas.length && new Date(certo.ultima_vistoria).getTime() >= Math.min(...validas)) {
    l.push(`O cadastro certo teve vistoria em ${dataHora(certo.ultima_vistoria)}, depois das movimentações deste: ` +
      "a contagem já acertou o saldo, e juntar contaria a diferença duas vezes. " +
      "Cancele as movimentações deste cadastro (elas ficam no histórico) e junte de novo.");
  }
  return l;
}

/** A janela de juntar. Devolve o cadastro certo, se juntou. */
export function dialogoJuntar(rep) {
  return janela("Juntar com outro cadastro", (fechar) => {
    let certo = null;
    let movs = null;  // as movimentações deste cadastro (null: ainda chegando)
    const outros = () => D.estado.materiais.filter((m) => m.id !== rep.id && m.ativo);
    const deste = el("p", { class: "explica" }, "Carregando as movimentações deste cadastro…");
    const previa = el("div", { class: "previa-juncao", hidden: true });
    const motivo = el("textarea", {
      rows: 2, maxlength: 300, "aria-label": "Motivo da junção",
      placeholder: "Ex.: cadastrado duas vezes; o material já existia",
    });
    const erro = el("p", { class: "erro-campo", hidden: true });
    const juntar = el("button", { type: "button", class: "botao perigo", disabled: true }, "Juntar");

    const sel = seletor({
      titulo: "Cadastro certo", vazio: "Buscar o cadastro certo", tipoRecente: "juntar",
      itens: outros, campos: (m) => [m.descricao, m.referencia, m.codigo, m.local],
      rotulo: (m) => m.descricao, detalhe: detalheMaterial, foto: (m) => m.foto || null,
      sugestoes: (ativos) => materiaisParecidos(rep, ativos, 5), textoSugestoes: "Parecidos com este:",
      parecidos: (termo, ativos) => materiaisParecidos({ descricao: termo, referencia: termo }, ativos, 5),
      aoMudar: (m) => { certo = m; desenhar(); },
    });

    function desenhar() {
      erro.hidden = true;
      if (movs) deste.textContent = explicaJuncao(rep.descricao, movs);
      if (!certo || !movs) { previa.hidden = true; juntar.disabled = true; return; }
      const problemas = impedimentosDaJuncao(rep, certo, movs);
      const depois = Math.round((Number(certo.saldo) + Number(rep.saldo)) * 1000) / 1000;
      const sobra = [rep.referencia && rep.referencia !== certo.referencia ? `a referência ${rep.referencia}` : "",
        rep.codigo && rep.codigo !== certo.codigo ? `o código ${rep.codigo}` : ""].filter(Boolean);
      previa.hidden = false;
      previa.replaceChildren(
        el("p", { class: "previa-titulo" }, "Depois de juntar:"),
        el("ul", {},
          el("li", {}, `“${certo.descricao}”: saldo ${formatarQtd(certo.saldo)} → ${formatarQtd(depois)} ${certo.unidade}.`),
          el("li", {}, `“${rep.descricao}” sai do cadastro (fica uma cópia, e a etiqueta QR dele abre o certo).`),
          sobra.length ? el("li", {}, `${maiuscula(sobra.join(" e "))} deste cadastro não ${sobra.length === 1 ? "passa" : "passam"} ` +
            "para o certo: se for o caso, ponha no cadastro certo depois (Editar).") : null),
        ...problemas.map((p) => el("p", { class: "erro-campo" }, p)));
      juntar.disabled = problemas.length > 0;
    }

    motivo.addEventListener("input", () => { erro.hidden = true; });
    juntar.addEventListener("click", async () => {
      const porque = motivo.value.trim();
      if (porque.length < 5) {
        erro.textContent = "Escreva o motivo da junção (pelo menos 5 letras).";
        erro.hidden = false;
        motivo.focus();
        return;
      }
      if (!(await confirmar(`Juntar “${rep.descricao}” com “${certo.descricao}”? Isso não tem volta pelo site.`,
        { sim: "Juntar", perigo: true }))) return;
      const soltar = ocupar(juntar, "Juntando…");
      try {
        const n = await supa.rpc("juntar_materiais", { p_repetido: rep.id, p_certo: certo.id, p_motivo: porque });
        D.removerMaterial(rep.id);
        await D.carregarCadastros().catch(() => {});
        aviso(`Cadastros juntados: ${n} ${n === 1 ? "movimentação passou" : "movimentações passaram"} para “${certo.descricao}”.`, "ok", 6000);
        fechar(D.materialPorId(certo.id) || certo);
      } catch (e) {
        soltar();
        erro.textContent = e.message;
        erro.hidden = false;
      }
    });

    supa.ler(`historico?select=id,tipo,quantidade,cancelada_em,registrado_em&material_id=eq.${Number(rep.id)}&order=id&limit=1000`)
      .then((l) => { movs = l; desenhar(); })
      .catch((e) => { deste.textContent = e.message; });

    return [
      deste,
      el("div", { class: "campo" }, el("span", { class: "rotulo" }, "Qual é o cadastro certo?"), sel.raiz),
      previa,
      el("label", { class: "campo" }, el("span", { class: "rotulo" }, "Motivo"), motivo),
      erro,
      el("div", { class: "acoes" },
        el("button", { type: "button", class: "botao", onclick: () => fechar(null) }, "Voltar"), juntar),
    ];
  }, { larga: true });
}
