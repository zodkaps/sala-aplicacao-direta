// A assinatura de quem retira, feita com o dedo na tela (07/12/2026, contra
// fraude). O traço vira um caminho SVG curto: só "M x y" (onde cada traço
// começa) e "l dx dy dx dy …" (os passos), números inteiros num quadro de
// 600 × 300. O banco confere o mesmo padrão (assinatura_formato, no
// sql/01_esquema.sql) e guarda o caminho com a saída, sem como trocar depois.
// Desenhar de volta é pôr o caminho num <path>, criado com createElementNS:
// nada é interpretado como HTML.

import { el } from "./ui.js";

export const LARGURA = 600;
export const ALTURA = 300;
export const MAXIMO = 40000;
/** O mesmo padrão do banco (o teste de unidade confere que é igual). */
export const ASSINATURA_PADRAO = "^(M[0-9]{1,3} [0-9]{1,3}(l-?[0-9]{1,3} -?[0-9]{1,3}( -?[0-9]{1,3} -?[0-9]{1,3})*)?)+$";
const RE = new RegExp(ASSINATURA_PADRAO);
/** O traço mais curto que vale como assinatura (no quadro de 600 × 300). */
export const MINIMO_DE_TINTA = 60;
const PASSO_MINIMO = 1.5;
const NS = "http://www.w3.org/2000/svg";

const noQuadro = ([x, y]) => [
  Math.min(LARGURA, Math.max(0, Math.round(x))),
  Math.min(ALTURA, Math.max(0, Math.round(y))),
];

/** Os traços (listas de pontos [x, y] no quadro) viram o caminho. Ponto
 *  repetido sai; o traço de um ponto só vira um pingo ("l0 0"). */
export function caminhoDosTracos(tracos) {
  let s = "";
  for (const t of tracos || []) {
    if (!t || !t.length) continue;
    const [x0, y0] = noQuadro(t[0]);
    const passos = [];
    let px = x0, py = y0;
    for (const p of t.slice(1)) {
      const [x, y] = noQuadro(p);
      if (x === px && y === py) continue;
      passos.push(`${x - px} ${y - py}`);
      px = x; py = y;
    }
    s += `M${x0} ${y0}l${passos.length ? passos.join(" ") : "0 0"}`;
  }
  return s;
}

/** O caminho cabe no limite do banco: se passar, usa menos pontos. */
export function caminhoQueCabe(tracos) {
  let s = caminhoDosTracos(tracos);
  for (let passo = 2; s.length > MAXIMO && passo <= 64; passo *= 2) {
    s = caminhoDosTracos(tracos.map((t) => t.filter((_, i) => i % passo === 0 || i === t.length - 1)));
  }
  return s;
}

export function assinaturaValida(s) {
  return typeof s === "string" && s.length >= 12 && s.length <= MAXIMO && RE.test(s);
}

/** Os traços de volta, a partir do caminho (para medir e enquadrar). */
export function tracosDoCaminho(s) {
  if (!assinaturaValida(s)) return [];
  return s.split("M").slice(1).map((parte) => {
    const [inicio, passos = ""] = parte.split("l");
    let [x, y] = inicio.split(" ").map(Number);
    const t = [[x, y]];
    const n = passos ? passos.split(" ").map(Number) : [];
    for (let i = 0; i + 1 < n.length; i += 2) {
      x += n[i]; y += n[i + 1];
      if (n[i] || n[i + 1]) t.push([x, y]);
    }
    return t;
  });
}

/** O comprimento do traço: rabisco curto demais não vale como assinatura. */
export function tinta(tracos) {
  let total = 0;
  for (const t of tracos) {
    for (let i = 1; i < t.length; i++) total += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]);
  }
  return total;
}

/** A caixa em volta do traço, com folga — para a assinatura aparecer grande
 *  no relatório e na ficha, e não perdida num canto do quadro. */
export function caixaDosTracos(tracos, folga = 10) {
  const pts = tracos.flat();
  if (!pts.length) return `0 0 ${LARGURA} ${ALTURA}`;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - folga, y0 = Math.min(...ys) - folga;
  let w = Math.max(...xs) - Math.min(...xs) + 2 * folga;
  let h = Math.max(...ys) - Math.min(...ys) + 2 * folga;
  // Nem fina nem alta demais: mantém a proporção de uma linha de assinatura.
  if (w < h * 2) { const d = h * 2 - w; w += d; return `${x0 - d / 2} ${y0} ${w} ${h}`; }
  return `${x0} ${y0} ${w} ${h}`;
}

/** A assinatura gravada, como SVG na cor do texto em volta. */
export function svgDaAssinatura(caminho, rotulo = "Assinatura") {
  if (!assinaturaValida(caminho)) return el("span", { class: "sem-assinatura" }, "assinatura ilegível");
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({
    viewBox: caixaDosTracos(tracosDoCaminho(caminho)), class: "assinatura-svg", role: "img",
    "aria-label": rotulo, preserveAspectRatio: "xMidYMid meet",
  })) svg.setAttribute(k, v);
  const p = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({
    d: caminho, fill: "none", stroke: "currentColor", "stroke-width": "2.2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke",
  })) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}

/** O quadro de assinar: o dedo (a caneta ou o mouse) desenha, "Limpar" apaga.
 *  Os traços ficam no quadro de 600 × 300 e se redesenham se o tamanho mudar
 *  (o celular girou). O quadro não rola a página: dentro dele o dedo só assina. */
export function quadroDeAssinatura({ aoMudar = () => {} } = {}) {
  const tela = el("canvas", { class: "assinatura-tela", role: "img", "aria-label": "Quadro para assinar com o dedo" });
  const dica = el("span", { class: "assinatura-dica", "aria-hidden": "true" }, "Assine aqui com o dedo");
  const area = el("div", { class: "assinatura-area" }, tela, dica, el("span", { class: "assinatura-linha", "aria-hidden": "true" }));
  const limpar = el("button", { type: "button", class: "botao" }, "Limpar");
  const raiz = el("div", { class: "assinatura" }, area, el("div", { class: "assinatura-acoes" }, limpar));
  let tracos = [];
  let atual = null;
  let caixa = null;

  function medir() {
    const r = tela.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; redesenhar(); }
    return r;
  }
  function pincel() {
    const c = tela.getContext("2d");
    c.lineCap = "round"; c.lineJoin = "round";
    c.lineWidth = Math.max(2, (tela.width / LARGURA) * 2.8);
    c.strokeStyle = getComputedStyle(tela).color;
    return c;
  }
  function segmento(c, a, b) {
    const sx = tela.width / LARGURA, sy = tela.height / ALTURA;
    c.beginPath();
    c.moveTo(a[0] * sx, a[1] * sy);
    c.lineTo(b[0] * sx + (a === b ? 0.01 : 0), b[1] * sy);
    c.stroke();
  }
  function redesenhar() {
    const c = pincel();
    c.clearRect(0, 0, tela.width, tela.height);
    for (const t of tracos) {
      segmento(c, t[0], t[0]);
      for (let i = 1; i < t.length; i++) segmento(c, t[i - 1], t[i]);
    }
    dica.hidden = tracos.length > 0;
  }
  const noQuadroDaTela = (ev) => [
    ((ev.clientX - caixa.left) * LARGURA) / caixa.width,
    ((ev.clientY - caixa.top) * ALTURA) / caixa.height,
  ];

  tela.addEventListener("pointerdown", (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    caixa = medir();
    try { tela.setPointerCapture(ev.pointerId); } catch { /* segue sem captura */ }
    atual = [noQuadroDaTela(ev)];
    tracos.push(atual);
    segmento(pincel(), atual[0], atual[0]);
    dica.hidden = true;
  });
  tela.addEventListener("pointermove", (ev) => {
    if (!atual) return;
    ev.preventDefault();
    const c = pincel();
    const todos = typeof ev.getCoalescedEvents === "function" ? ev.getCoalescedEvents() : [];
    for (const e of todos.length ? todos : [ev]) {
      const p = noQuadroDaTela(e);
      const u = atual[atual.length - 1];
      if (Math.hypot(p[0] - u[0], p[1] - u[1]) < PASSO_MINIMO) continue;
      atual.push(p);
      segmento(c, u, p);
    }
  });
  const terminar = () => { if (!atual) return; atual = null; aoMudar(); };
  tela.addEventListener("pointerup", terminar);
  tela.addEventListener("pointercancel", terminar);
  tela.addEventListener("lostpointercapture", terminar);

  function apagar() { tracos = []; atual = null; redesenhar(); }
  limpar.addEventListener("click", () => { apagar(); aoMudar(); });

  const vigia = typeof ResizeObserver === "function" ? new ResizeObserver(() => medir()) : null;
  if (vigia) vigia.observe(tela);

  return {
    raiz,
    vazio: () => tracos.length === 0,
    suficiente: () => tinta(tracos) >= MINIMO_DE_TINTA,
    caminho: () => caminhoQueCabe(tracos),
    limpar: apagar,
    parar() { if (vigia) vigia.disconnect(); },
  };
}
