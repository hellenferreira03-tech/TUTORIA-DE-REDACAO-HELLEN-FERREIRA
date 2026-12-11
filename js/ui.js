// Pequenas ferramentas de interface usadas em todas as telas.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function fmtData(iso, ano = true) {
  if (!iso) return "—";
  const d = typeof iso === "string" && iso.length === 10 ? new Date(iso + "T12:00:00") : new Date(iso);
  return d.toLocaleDateString("pt-BR", ano ? { day: "2-digit", month: "2-digit", year: "numeric" } : { day: "2-digit", month: "2-digit" });
}
export function fmtHora(iso) { return iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""; }
export function fmtDataLonga(iso) {
  const d = new Date(iso);
  const s = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const fmtHoraCurta = (iso) => { const d = new Date(iso); return d.getMinutes() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, "0")}` : `${d.getHours()}h`; };
export function fmtRelativo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `há ${Math.floor(s / 86400)} d`;
  return fmtData(iso);
}

// "▲ +40" verde, "▼ –20" laranja, "= 0" cinza (sempre com seta e número)
export function variacao(dif, extra = "") {
  if (dif == null || isNaN(dif)) return `<span class="var var-nada">—</span>`;
  if (dif > 0) return `<span class="var var-sobe" title="Subiu ${dif} pontos">▲ +${dif}${extra}</span>`;
  if (dif < 0) return `<span class="var var-desce" title="Caiu ${Math.abs(dif)} pontos">▼ –${Math.abs(dif)}${extra}</span>`;
  return `<span class="var var-igual" title="Manteve a nota">= 0${extra}</span>`;
}
export const textoVariacao = (dif) => (dif > 0 ? `▲ +${dif}` : dif < 0 ? `▼ –${Math.abs(dif)}` : "= 0");

export function tendencia(t) {
  if (!t) return `<span class="tend tend-nada">—</span>`;
  const m = { Subindo: ["↗", "tend-sobe"], "Estável": ["→", "tend-igual"], Caindo: ["↘", "tend-desce"] }[t];
  return `<span class="tend ${m[1]}">${m[0]} ${t}</span>`;
}

export const STATUS_REDACAO = { naoenviada: ["Não enviada", "selo-naoenviada"], enviada: ["Enviada · aguardando correção", "selo-espera"], corrigida: ["Corrigida", "selo-ok"] };
export const seloRedacao = (s) => { const [t, c] = STATUS_REDACAO[s] || STATUS_REDACAO.naoenviada; return `<span class="selo ${c}">${t}</span>`; };

export const STATUS_AULA = {
  agendada: ["Agendada", "selo-agendada", "var(--s-agendada)"], remarcada: ["Remarcada", "selo-remarcada", "var(--s-remarcada)"],
  dada: ["Aguardando confirmação", "selo-espera", "var(--s-espera)"], confirmada: ["Confirmada", "selo-ok", "var(--s-ok)"],
  falta: ["Falta", "selo-falta", "var(--s-falta)"], cancelada: ["Cancelada", "selo-cinza", "#EEEAF2"],
};
export const seloAula = (s) => { const [t, c] = STATUS_AULA[s] || ["—", "selo-cinza"]; return `<span class="selo ${c}">${t}</span>`; };
export const corAula = (s) => (STATUS_AULA[s] || [])[2] || "#EEEAF2";
export const aulaFutura = (a) => a.status === "agendada" || a.status === "remarcada";

export const NOME_PLANO = { semanal: "Tutoria semanal", pacote: "Pacote de correção" };
export const seloPlano = (p) => p ? `<span class="selo-plano">${NOME_PLANO[p]}</span>` : "";

export function toast(msg, tipo = "ok") {
  let box = $("#toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("aria-live", "polite"); document.body.append(box); }
  const t = document.createElement("div");
  t.className = "toast toast-" + tipo; t.textContent = msg;
  box.append(t);
  setTimeout(() => t.classList.add("sair"), 3500);
  setTimeout(() => t.remove(), 4000);
}

// Janela (modal). Retorna { el, fechar }.
export function modal(titulo, conteudoHTML, { largo = false } = {}) {
  const fundo = document.createElement("div");
  fundo.className = "modal-fundo";
  fundo.innerHTML = `<div class="modal ${largo ? "modal-largo" : ""}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <div class="modal-topo"><h2>${esc(titulo)}</h2><button class="btn-icone fechar" aria-label="Fechar">✕</button></div>
      <div class="modal-corpo">${conteudoHTML}</div></div>`;
  document.body.append(fundo);
  document.body.classList.add("sem-rolagem");
  const fechar = () => { fundo.remove(); document.body.classList.remove("sem-rolagem"); document.removeEventListener("keydown", esc_); };
  const esc_ = (e) => { if (e.key === "Escape") fechar(); };
  document.addEventListener("keydown", esc_);
  fundo.addEventListener("click", (e) => { if (e.target === fundo) fechar(); });
  $(".fechar", fundo).onclick = fechar;
  setTimeout(() => $("input, textarea, select, button.btn", fundo)?.focus(), 50);
  return { el: fundo, fechar };
}

export function confirmar(pergunta, textoBotao = "Confirmar") {
  return new Promise((ok) => {
    const m = modal("Confirmar", `<p>${esc(pergunta)}</p><div class="acoes"><button class="btn btn-claro nao">Cancelar</button><button class="btn sim">${esc(textoBotao)}</button></div>`);
    $(".nao", m.el).onclick = () => { m.fechar(); ok(false); };
    $(".sim", m.el).onclick = () => { m.fechar(); ok(true); };
  });
}

// Botão com "carregando..." enquanto a ação roda
export async function comCarregando(botao, fn) {
  const texto = botao.innerHTML;
  botao.disabled = true; botao.innerHTML = `<span class="girando"></span> Aguarde…`;
  try { return await fn(); }
  catch (e) { toast(e.message || "Algo deu errado. Tente de novo.", "erro"); }
  finally { botao.disabled = false; botao.innerHTML = texto; }
}

export function formDados(form) {
  const d = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === "checkbox") d[el.name] = el.checked;
    else if (el.type === "file") d[el.name] = el.files?.[0] || null;
    else d[el.name] = el.value.trim() === "" ? null : el.value.trim();
  }
  return d;
}

// Próxima aula do aluno (pelo registro de aulas; se não houver, pelo horário fixo)
export function proximaAula(perfil, aulas) {
  const limite = Date.now() - 60 * 60 * 1000;
  const prox = aulas.filter((a) => aulaFutura(a) && new Date(a.data_hora).getTime() > limite)
    .sort((a, b) => new Date(a.data_hora) - new Date(b.data_hora))[0];
  if (prox) return { data: prox.data_hora, aula: prox };
  if (perfil?.dia_semana == null || !perfil.horario) return null;
  const [h, m] = perfil.horario.split(":").map(Number);
  const hoje = new Date();
  let d;
  if (perfil.plano === "pacote") {
    for (let i = 0; i < 3 && !d; i++) {
      const x = new Date(hoje.getFullYear(), hoje.getMonth() + i, 22, h, m);
      x.setDate(x.getDate() + ((perfil.dia_semana - x.getDay() + 7) % 7));
      if (x.getTime() > limite) d = x;
    }
  } else {
    d = new Date(hoje); d.setHours(h, m, 0, 0);
    d.setDate(d.getDate() + ((perfil.dia_semana - d.getDay() + 7) % 7));
    if (d.getTime() < limite) d.setDate(d.getDate() + 7);
  }
  return { data: d.toISOString(), aula: null };
}

export function textoMultilinha(t) { return esc(t || "").replace(/\n/g, "<br>"); }

export function vazio(texto, icone = "🚀") { return `<div class="vazio"><div class="vazio-icone">${icone}</div><p>${esc(texto)}</p></div>`; }

export const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const ehInstalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
