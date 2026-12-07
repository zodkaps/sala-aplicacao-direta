// O histórico: tudo o que entrou e saiu, com filtro por tipo, período e busca,
// e a exportação para planilha (CSV que o Excel abre).

import { el, adiar, ocupar, baixar, aviso } from "../ui.js";
import { inicioDoDia } from "../texto.js";
import { listaMovimentos, filtroHistorico, titulo, csvDoHistorico, lerHistorico } from "./comum.js";

const PERIODOS = [["0", "Hoje"], ["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"], ["tudo", "Tudo"]];

export function telaHistorico(raiz, ctx) {
  const f = {
    tipo: ["saida", "entrada", "ajuste"].includes(ctx.query.tipo) ? ctx.query.tipo : "",
    periodo: PERIODOS.some(([v]) => v === ctx.query.periodo) ? ctx.query.periodo : "30",
    termo: "",
  };
  const desde = () => (f.periodo === "tudo" ? "" : inicioDoDia(f.periodo === "0" ? 0 : Number(f.periodo) - 1));
  const filtros = () => filtroHistorico({ tipo: f.tipo, desde: desde(), termo: f.termo });
  const lista = listaMovimentos({ filtros, vazio: "Nenhuma movimentação com esses filtros." });

  const botoesTipo = [["", "Tudo"], ["saida", "Saídas"], ["entrada", "Entradas"], ["ajuste", "Vistorias"]].map(([v, t]) =>
    el("button", {
      type: "button", class: `chip${f.tipo === v ? " ativo" : ""}`, "aria-pressed": String(f.tipo === v),
      onclick: (ev) => {
        f.tipo = v;
        for (const b of botoesTipo) { b.classList.remove("ativo"); b.setAttribute("aria-pressed", "false"); }
        ev.currentTarget.classList.add("ativo");
        ev.currentTarget.setAttribute("aria-pressed", "true");
        lista.recarregar();
      },
    }, t));

  const periodo = el("select", { "aria-label": "Período" },
    ...PERIODOS.map(([v, t]) => el("option", { value: v, selected: v === f.periodo }, t)));
  periodo.addEventListener("change", () => { f.periodo = periodo.value; lista.recarregar(); });

  const busca = el("input", {
    type: "search", class: "busca", placeholder: "Buscar material, referência, frota, pessoa, nota…",
    "aria-label": "Buscar", enterkeyhint: "search", autocomplete: "off",
  });
  busca.addEventListener("input", adiar(() => { f.termo = busca.value; lista.recarregar(); }, 350));

  const csv = el("button", { type: "button", class: "botao discreto" }, "Exportar planilha");
  csv.addEventListener("click", async () => {
    const soltar = ocupar(csv, "Gerando…");
    try {
      const linhas = await lerHistorico(filtros());
      if (!linhas.length) { aviso("Não há movimentações com esses filtros.", "alerta"); return; }
      const conteudo = csvDoHistorico(linhas);
      const hoje = new Date().toISOString().slice(0, 10);
      baixar(`movimentacoes-sala-aplicacao-direta-${hoje}.csv`, conteudo);
    } catch (e) {
      aviso(e.message, "erro", 6000);
    } finally {
      soltar();
    }
  });

  raiz.append(
    titulo("Histórico", csv),
    el("div", { class: "filtros" },
      el("div", { class: "chips" }, ...botoesTipo, periodo),
      busca),
    lista.raiz);
  lista.recarregar();
  return {};
}
