// Evolução das notas: indicadores, gráfico de linha e minigráfico.
import { esc, fmtData, variacao, tendencia } from "./ui.js";

export const META = 900;

// Lista das redações corrigidas em ordem, com número e variação
export function estatisticas(redacoes) {
  const lista = redacoes.filter((r) => r.status === "corrigida" && r.nota != null)
    .sort((a, b) => new Date(a.enviada_em) - new Date(b.enviada_em))
    .map((r, i, arr) => ({ ...r, n: i + 1, dif: i > 0 ? r.nota - arr[i - 1].nota : null }));
  const notas = lista.map((r) => r.nota);
  const total = lista.length;
  const est = { lista, total };
  if (!total) return est;
  est.primeira = notas[0];
  est.ultima = notas[total - 1];
  est.melhor = Math.max(...notas);
  est.media = Math.round(notas.reduce((s, n) => s + n, 0) / total);
  est.evolucao = total > 1 ? est.ultima - est.primeira : null;
  est.ultimaDif = lista[total - 1].dif;
  if (total >= 2) {
    const ult = notas.slice(-3);
    const d = ult[ult.length - 1] - ult[0];
    est.tendencia = d >= 20 ? "Subindo" : d <= -20 ? "Caindo" : "Estável";
  }
  return est;
}

export function cardsResumo(est) {
  if (!est.total) return "";
  const card = (rotulo, valor, extra = "") => `<div class="card-num"><span class="card-num-rotulo">${rotulo}</span><strong>${valor}</strong>${extra}</div>`;
  return `<div class="cards-resumo">
    ${card("Redações corrigidas", est.total)}
    ${card("Primeira nota", est.primeira)}
    ${card("Última nota", est.ultima, variacao(est.ultimaDif))}
    ${card("Melhor nota", est.melhor, est.melhor >= META ? `<span class="selo selo-amarelo">Meta atingida!</span>` : "")}
    ${card("Média", est.media)}
    ${card("Evolução total", variacao(est.evolucao), `<small>da 1ª para a última</small>`)}
    ${card("Tendência (últimas 3)", tendencia(est.tendencia))}
  </div>`;
}

// Gráfico completo com filtro (últimas 5 / últimas 10 / todas)
export function montarGrafico(container, est) {
  if (!est.total) {
    container.innerHTML = `<div class="vazio"><div class="vazio-icone">📈</div><p>O gráfico aparece assim que a primeira redação for corrigida.</p></div>`;
    return;
  }
  let filtro = localStorage.getItem("hf-filtro-grafico") || "10";
  container.innerHTML = `
    <div class="grafico-filtros" role="group" aria-label="Quantas redações mostrar">
      ${[["5", "Últimas 5"], ["10", "Últimas 10"], ["todas", "Todas"]].map(([v, t]) => `<button class="chip" data-f="${v}">${t}</button>`).join("")}
    </div>
    <div class="grafico-area"><div class="grafico-svg"></div><div class="grafico-dica" role="status" hidden></div></div>`;
  const area = container.querySelector(".grafico-svg");
  const dica = container.querySelector(".grafico-dica");

  const desenhar = () => {
    container.querySelectorAll(".chip").forEach((b) => b.classList.toggle("ativo", b.dataset.f === filtro));
    const dados = filtro === "todas" ? est.lista : est.lista.slice(-Number(filtro));
    area.innerHTML = svgEvolucao(dados, area.clientWidth || 600);
    dica.hidden = true;
    area.querySelectorAll(".alvo").forEach((alvo) => {
      const mostrar = () => {
        const r = dados[Number(alvo.dataset.i)];
        area.querySelectorAll(".ponto").forEach((p) => p.classList.remove("ativo"));
        area.querySelector(`.ponto[data-i="${alvo.dataset.i}"]`)?.classList.add("ativo");
        dica.innerHTML = `<strong>${r.n}ª redação · ${fmtData(r.enviada_em)}</strong><span>${esc(r.tema_titulo)}</span>
          <span class="dica-nota">Nota <b>${r.nota}</b> ${r.dif == null ? "<small>(primeira redação)</small>" : variacao(r.dif)}</span>`;
        dica.hidden = false;
        const cx = Number(alvo.getAttribute("cx")), cy = Number(alvo.getAttribute("cy"));
        const larg = area.clientWidth;
        dica.style.left = Math.min(Math.max(cx - 120, 0), larg - 240) + "px";
        dica.style.top = (cy > 150 ? cy - 110 : cy + 18) + "px";
      };
      alvo.addEventListener("mouseenter", mostrar);
      alvo.addEventListener("click", mostrar);
      alvo.addEventListener("focus", mostrar);
      alvo.addEventListener("keydown", (e) => { if (e.key === "Enter") mostrar(); });
    });
    area.addEventListener("mouseleave", () => { dica.hidden = true; area.querySelectorAll(".ponto").forEach((p) => p.classList.remove("ativo")); });
  };
  container.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
    filtro = b.dataset.f; localStorage.setItem("hf-filtro-grafico", filtro); desenhar();
  }));
  desenhar();
  let t;
  const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(desenhar, 150); });
  ro.observe(area);
}

function svgEvolucao(dados, W) {
  const H = W < 480 ? 260 : 300;
  const m = { e: 40, d: 16, t: 18, b: 46 };
  const w = W - m.e - m.d, h = H - m.t - m.b;
  const n = dados.length;
  const x = (i) => m.e + (n === 1 ? w / 2 : (i * w) / (n - 1));
  const y = (v) => m.t + h - (v / 1000) * h;
  const passo = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 56))));

  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de evolução das notas">`;
  for (let v = 0; v <= 1000; v += 200) {
    s += `<line x1="${m.e}" x2="${W - m.d}" y1="${y(v)}" y2="${y(v)}" class="grade"/>`;
    s += `<text x="${m.e - 8}" y="${y(v) + 4}" class="eixo" text-anchor="end">${v}</text>`;
  }
  s += `<line x1="${m.e}" x2="${W - m.d}" y1="${y(META)}" y2="${y(META)}" class="meta"/>`;
  s += `<text x="${m.e + 6}" y="${y(META) - 6}" class="meta-rotulo">Meta: 900+</text>`;
  dados.forEach((r, i) => {
    if (i % passo === 0 || i === n - 1) {
      s += `<text x="${x(i)}" y="${H - m.b + 18}" class="eixo" text-anchor="middle">${r.n}ª</text>`;
      s += `<text x="${x(i)}" y="${H - m.b + 32}" class="eixo eixo-data" text-anchor="middle">${fmtData(r.enviada_em, false)}</text>`;
    }
  });
  if (n > 1) s += `<polyline class="linha" points="${dados.map((r, i) => `${x(i)},${y(r.nota)}`).join(" ")}"/>`;
  dados.forEach((r, i) => {
    s += `<circle class="ponto ${i === n - 1 ? "ultimo" : ""}" data-i="${i}" cx="${x(i)}" cy="${y(r.nota)}" r="5.5"/>`;
  });
  const ult = dados[n - 1];
  s += `<text x="${x(n - 1)}" y="${y(ult.nota) - 12}" class="rotulo-ultimo" text-anchor="${n > 1 ? "end" : "middle"}">${ult.nota}</text>`;
  dados.forEach((r, i) => {
    s += `<circle class="alvo" tabindex="0" data-i="${i}" cx="${x(i)}" cy="${y(r.nota)}" r="18" aria-label="${r.n}ª redação, nota ${r.nota}"/>`;
  });
  return s + "</svg>";
}

export function miniGrafico(lista) {
  if (!lista.length) return `<span class="mini-vazio">—</span>`;
  const W = 84, H = 28, ult = lista.slice(-10);
  const x = (i) => (ult.length === 1 ? W / 2 : 3 + (i * (W - 6)) / (ult.length - 1));
  const y = (v) => H - 3 - (v / 1000) * (H - 6);
  const pts = ult.map((r, i) => `${x(i)},${y(r.nota)}`).join(" ");
  const l = ult[ult.length - 1];
  return `<svg class="mini" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <line x1="0" x2="${W}" y1="${y(META)}" y2="${y(META)}" class="mini-meta"/>
    <polyline points="${pts}" class="mini-linha"/><circle cx="${x(ult.length - 1)}" cy="${y(l.nota)}" r="2.8" class="mini-ponto"/></svg>`;
}
