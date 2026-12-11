// Sininho, notificações push (gratuitas) e pedido de permissão.
import { CONFIG } from "./config.js";
import { esc, fmtRelativo, $, ehIOS, ehInstalado, toast, modal } from "./ui.js";

let api, usuario, notifs = [];

const ICONES = { "Nova redação": "📝", "Sua redação": "🏆", "Confirme": "✅", "Presença": "🙋", "Novo tema": "✨", "Sua aula": "⏰" };
const icone = (t) => Object.entries(ICONES).find(([k]) => t.startsWith(k))?.[1] || "🔔";

export async function iniciarNotificacoes(_api, _usuario) {
  api = _api; usuario = _usuario;
  await atualizarSino();
  // Se já autorizou antes, garante que este aparelho está inscrito
  if ("Notification" in window && Notification.permission === "granted") inscrever().catch(() => {});
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.abrir) location.hash = e.data.abrir; });
}

export async function atualizarSino() {
  if (!api) return;
  notifs = await api.listar("notificacoes", { filtros: { usuario_id: usuario.id }, ordem: "criada_em", asc: false, limite: 30 }).catch(() => []);
  const n = notifs.filter((x) => !x.lida).length;
  document.querySelectorAll(".sino .bolinha").forEach((b) => { b.textContent = n > 9 ? "9+" : n; b.hidden = !n; });
  document.querySelectorAll(".sino").forEach((b) => b.setAttribute("aria-label", n ? `Notificações: ${n} não lidas` : "Notificações"));
  const painel = $(".painel-notif");
  if (painel) desenharLista(painel);
}

export function htmlSino() {
  return `<button class="btn-icone sino" aria-label="Notificações" aria-haspopup="true">🔔<span class="bolinha" hidden>0</span></button>`;
}

export function ligarSino(botao) {
  botao.addEventListener("click", (e) => {
    e.stopPropagation();
    let painel = $(".painel-notif");
    if (painel) { painel.remove(); return; }
    painel = document.createElement("div");
    painel.className = "painel-notif";
    painel.setAttribute("role", "dialog");
    painel.setAttribute("aria-label", "Notificações");
    document.body.append(painel);
    desenharLista(painel);
    const fora = (ev) => { if (!painel.contains(ev.target)) { painel.remove(); document.removeEventListener("click", fora); } };
    setTimeout(() => document.addEventListener("click", fora), 0);
  });
}

function desenharLista(painel) {
  const temNaoLida = notifs.some((x) => !x.lida);
  painel.innerHTML = `<header><h3>Notificações</h3>${temNaoLida ? `<button class="link marcar">Marcar todas como lidas</button>` : ""}</header>
    <div class="lista-notif">${notifs.length ? notifs.map((x) => `
      <a class="notif ${x.lida ? "" : "nao-lida"}" href="${esc(x.link || "#/")}" data-id="${x.id}">
        <span class="notif-icone">${icone(x.titulo)}</span>
        <span><div class="notif-titulo">${esc(x.titulo)}</div><div class="notif-corpo">${esc(x.corpo || "")}</div><div class="notif-hora">${fmtRelativo(x.criada_em)}</div></span>
      </a>`).join("") : `<div class="vazio"><div class="vazio-icone">🔕</div><p>Nenhuma notificação por enquanto.</p></div>`}</div>
    ${"Notification" in window && Notification.permission !== "granted" ? `<div style="padding:.8rem 1rem"><button class="btn btn-p btn-claro btn-bloco ativar">🔔 Ativar notificações no aparelho</button></div>` : ""}`;
  painel.querySelector(".marcar")?.addEventListener("click", async (e) => {
    e.stopPropagation();
    await api.atualizarVarios("notificacoes", { usuario_id: usuario.id, lida: false }, { lida: true });
    await atualizarSino();
  });
  painel.querySelector(".ativar")?.addEventListener("click", (e) => { e.stopPropagation(); painel.remove(); pedirPermissao(); });
  painel.querySelectorAll(".notif").forEach((a) => a.addEventListener("click", async () => {
    painel.remove();
    const x = notifs.find((n) => String(n.id) === a.dataset.id);
    if (x && !x.lida) { await api.atualizar("notificacoes", x.id, { lida: true }).catch(() => {}); atualizarSino(); }
  }));
}

// Aviso amigável no primeiro acesso
export function htmlAvisoPermissao() {
  if (localStorage.getItem("hf-aviso-notif") === "fechado") return "";
  const suporta = "Notification" in window && "serviceWorker" in navigator;
  if (suporta && Notification.permission !== "default") return "";
  const iphoneSemInstalar = ehIOS() && !ehInstalado();
  if (!suporta && !iphoneSemInstalar) return "";
  return `<div class="aviso aviso-notif" id="aviso-notif">
    <span class="aviso-icone">🔔</span>
    <div class="aviso-texto"><strong>Quer receber os avisos no celular?</strong><br>
      ${iphoneSemInstalar ? "No iPhone, primeiro adicione a plataforma à tela de início pelo Safari. Depois é só ativar." : "Correções, novos temas e lembretes de aula chegam na hora, de graça."}</div>
    ${iphoneSemInstalar ? `<button class="btn btn-p como-iphone">Ver passo a passo</button>` : `<button class="btn btn-p ativar">Ativar notificações</button>`}
    <button class="btn-icone fechar-aviso" aria-label="Fechar aviso">✕</button>
  </div>`;
}

export function ligarAvisoPermissao(raiz) {
  const aviso = raiz.querySelector("#aviso-notif");
  if (!aviso) return;
  aviso.querySelector(".ativar")?.addEventListener("click", async () => { const ok = await pedirPermissao(); if (ok) aviso.remove(); });
  aviso.querySelector(".como-iphone")?.addEventListener("click", passosIphone);
  aviso.querySelector(".fechar-aviso").addEventListener("click", () => { localStorage.setItem("hf-aviso-notif", "fechado"); aviso.remove(); });
}

export function passosIphone() {
  modal("Notificações no iPhone", `
    <p>No iPhone, as notificações só funcionam depois de adicionar a plataforma à tela de início <strong>pelo Safari</strong>:</p>
    <ol class="passos-ios">
      <li>Abra este endereço no <strong>Safari</strong>.</li>
      <li>Toque no botão <strong>Compartilhar</strong> (o quadrado com a setinha para cima ⬆️).</li>
      <li>Escolha <strong>Adicionar à Tela de Início</strong> e toque em <strong>Adicionar</strong>.</li>
      <li>Abra a plataforma pelo <strong>ícone do foguete 🚀</strong> que apareceu na tela.</li>
      <li>Entre com seu e-mail e senha e toque em <strong>Ativar notificações</strong>.</li>
    </ol>
    <p class="ajuda">Funciona no iPhone com iOS 16.4 ou mais novo. No Android e no computador, é só tocar em "Ativar notificações".</p>
    <div class="acoes"><button class="btn fechar-ok">Entendi</button></div>`).el.querySelector(".fechar-ok").onclick = (e) => e.target.closest(".modal-fundo").querySelector(".fechar").click();
}

export async function pedirPermissao() {
  if (ehIOS() && !ehInstalado()) { passosIphone(); return false; }
  if (!("Notification" in window)) { toast("Este navegador não aceita notificações. Os avisos continuam no sininho 🔔."); return false; }
  const r = await Notification.requestPermission();
  if (r !== "granted") { toast("Tudo bem! Os avisos continuam aparecendo no sininho 🔔."); return false; }
  try { await inscrever(); toast("Notificações ativadas! 🚀"); } catch (e) { console.warn(e); toast("Notificações ativadas neste aparelho."); }
  return true;
}

async function inscrever() {
  if (api.demo || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  if (!CONFIG.VAPID_PUBLIC_KEY || CONFIG.VAPID_PUBLIC_KEY.startsWith("COLE")) return;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(CONFIG.VAPID_PUBLIC_KEY) });
  await api.salvarInscricaoPush(sub);
}

function base64ParaBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
