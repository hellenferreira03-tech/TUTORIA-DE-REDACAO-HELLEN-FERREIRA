// Início da plataforma: login, menu, rotas e atualização em tempo real.
import { CONFIG, MODO_DEMO } from "./config.js";
import { obterApi } from "./api.js";
import { esc, $, $$, toast, comCarregando, modal } from "./ui.js";
import { iniciarNotificacoes, atualizarSino, htmlSino, ligarSino } from "./notificacoes.js";
import * as aluno from "./aluno.js";
import * as prof from "./professora.js";

const app = document.getElementById("app");
let api, usuario, perfil;
const FOGUETE = `img/foguete.svg`;
// Para trocar a foto, substitua img/professora.jpg (login) e img/professora-rosto.jpg (círculo).
export const imgFoto = (classe = "", rosto = false) => `<img class="${classe}" src="img/${rosto ? "professora-rosto" : "professora"}.jpg" alt="Foto da professora Hellen Ferreira" onerror="this.onerror=null;this.src='img/professora.svg'">`;
export const imgFoguete = (classe = "") => `<img class="${classe}" src="${FOGUETE}" alt="">`;
export const foguete = (classe = "") => `<span class="foguete-circulo ${classe}"><img src="${FOGUETE}" alt="Foguete, marca da Prof.ª Hellen Ferreira"></span>`;

const MENU_ALUNO = (p) => [
  ["#/sala", "🏠", "Início", "Início"],
  ["#/sala/tema", "✨", "Tema da semana", "Tema"],
  ["#/sala/redacoes", "📝", "Minhas redações", "Redações"],
  ["#/sala/aulas", "📅", p?.plano === "pacote" ? "Aula mensal" : "Minhas aulas", "Aulas"],
  ["#/sala/folha", "📄", "Folha de redação", null],
  ["#/sala/materiais", "📚", "Materiais e cartilha", null],
  ["#/sala/evolucao", "📈", "Minha evolução", "Evolução"],
];
const MENU_PROF = [
  ["#/painel", "🏠", "Aulas de hoje", "Hoje"],
  ["#/agenda", "📅", "Agenda semanal", "Agenda"],
  ["#/redacoes", "📝", "Redações para corrigir", "Corrigir"],
  ["#/alunos", "👥", "Alunos", "Alunos"],
  ["#/relatorio", "📊", "Relatório mensal", null],
  ["#/temas", "✨", "Temas da semana", "Temas"],
  ["#/materiais", "📚", "Materiais e cartilha", "Materiais"],
];

const ROTAS_ALUNO = [[/^#\/sala/, aluno.sala]];
const ROTAS_PROF = [
  [/^#\/painel\/?$/, prof.painel], [/^#\/agenda/, prof.agenda], [/^#\/alunos\/?$/, prof.alunos], [/^#\/aluno\/([^/?]+)/, prof.alunoDetalhe],
  [/^#\/corrigir\/(\d+)/, prof.corrigir], [/^#\/redacoes/, prof.redacoes], [/^#\/relatorio/, prof.relatorio], [/^#\/temas/, prof.temas],
  [/^#\/materiais/, prof.materiais],
];

async function iniciar() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try { api = await obterApi(); }
  catch (e) { app.innerHTML = `<div class="carregando-tela"><p>Não foi possível conectar. Verifique a internet e recarregue a página.</p></div>`; return; }
  api.aoRecuperarSenha(() => { location.hash = "#/nova-senha"; });
  window.addEventListener("hashchange", rotear);
  await rotear();
}

async function carregarUsuario() {
  usuario = await api.usuarioAtual();
  perfil = usuario ? await api.obter("perfis", usuario.id) : null;
  return perfil;
}

let rotaAtual = null, paginaAtual = null;
async function rotear() {
  const hash = location.hash || "#/";
  if (hash.startsWith("#/nova-senha")) return telaNovaSenha();
  if (hash.includes("access_token") || hash.includes("type=recovery")) return; // o Supabase cuida disso
  await carregarUsuario();

  if (!perfil) {
    if (usuario) { await api.sair(); toast("Seu cadastro não foi encontrado. Fale com a professora.", "erro"); }
    return telaLogin(hash.startsWith("#/professora"));
  }
  if (perfil.papel === "aluno" && perfil.ativo === false) {
    await api.sair();
    toast("Seu acesso está pausado. Fale com a professora.", "erro");
    return telaLogin(false);
  }
  const ehProf = perfil.papel === "professora";
  const rotas = ehProf ? ROTAS_PROF : ROTAS_ALUNO;
  let achou = null, params = [];
  for (const [re, fn] of rotas) { const m = hash.match(re); if (m) { achou = fn; params = m.slice(1); break; } }
  if (!achou) { location.replace(ehProf ? "#/painel" : "#/sala"); return; }

  if (!$(".casca")) await montarCasca(ehProf);
  marcarMenu(hash);
  const mesmaPagina = paginaAtual && paginaAtual.fn === achou && achou === aluno.sala && $(".conteudo #inicio");
  rotaAtual = hash; paginaAtual = { fn: achou, params };
  if (!mesmaPagina) await desenharPagina();
  const secao = hash.match(/^#\/sala\/(\w+)/);
  const alvo = secao && document.getElementById(secao[1]);
  if (alvo) alvo.scrollIntoView({ behavior: mesmaPagina ? "smooth" : "auto", block: "start" });
  else window.scrollTo(0, 0);
}

const ctx = () => ({ api, usuario, perfil, imgFoto, imgFoguete, foguete, recarregar: desenharPagina });

async function desenharPagina() {
  if (!paginaAtual) return;
  const el = $(".conteudo");
  try {
    const titulo = await paginaAtual.fn(ctx(), el, ...paginaAtual.params);
    if (titulo) document.title = `${titulo} · Prof.ª Hellen Ferreira`;
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="cartao"><div class="vazio"><div class="vazio-icone">😕</div><p>Não foi possível carregar esta página.<br><small>${esc(e.message)}</small></p><button class="btn" onclick="location.reload()">Tentar de novo</button></div></div>`;
  }
}

// Atualiza a tela sozinha quando algo muda no banco (tempo real)
let tempo, pendente = false;
function aoMudar(tabela) {
  if (tabela === "notificacoes" || tabela === "*") atualizarSino();
  if (tabela === "notificacoes") return;
  clearTimeout(tempo);
  tempo = setTimeout(tentarAtualizar, 400);
}
function tentarAtualizar() {
  const ativo = document.activeElement;
  const ocupado = $(".modal-fundo") || $(".conteudo [data-sem-atualizar]") ||
    (ativo && ativo.closest(".conteudo") && /INPUT|TEXTAREA|SELECT/.test(ativo.tagName));
  if (ocupado) { pendente = true; setTimeout(tentarAtualizar, 2500); return; }
  pendente = false;
  const y = window.scrollY;
  desenharPagina().then(() => window.scrollTo(0, y));
  if (perfil?.papel === "professora") prof.atualizarContadores?.(api);
}

async function montarCasca(ehProf) {
  const menu = ehProf ? MENU_PROF : MENU_ALUNO(perfil);
  const inicio = ehProf ? "#/painel" : "#/sala";
  app.innerHTML = `
    ${api.demo ? `<div class="faixa-demo">Modo demonstração · os dados ficam só neste navegador · <button class="link sair-demo">trocar de perfil</button> · <button class="link reiniciar-demo">reiniciar exemplo</button></div>` : ""}
    <div class="casca">
      <nav class="menu" aria-label="Menu principal">
        ${foguete()}
        <div class="menu-nome">Prof.ª Hellen Ferreira</div>
        <div class="menu-sub">${ehProf ? "PAINEL DA PROFESSORA" : "TUTORIA DE REDAÇÃO"}</div>
        ${menu.map(([h, , t]) => `<a class="item" href="${h}">${t}${h === "#/redacoes" ? `<span class="contador" id="cont-pendentes" hidden></span>` : ""}</a>`).join("")}
        <button class="sair">Sair</button>
      </nav>
      <div class="principal">
        <header class="topo">
          <a class="topo-marca" href="${inicio}">${foguete()}<span>Prof.ª Hellen Ferreira</span></a>
          ${htmlSino()}
          <button class="btn btn-p btn-claro sair-topo">Sair</button>
        </header>
        <main class="conteudo" id="conteudo"></main>
      </div>
    </div>
    <nav class="nav-baixo" aria-label="Menu">
      ${menu.filter((m) => m[3]).map(([h, ic, , curto]) => `<a href="${h}"><span class="ic">${ic}</span>${curto}</a>`).join("")}
    </nav>`;
  const sair = async () => { await api.sair(); perfil = null; paginaAtual = null; location.hash = "#/"; rotear(); };
  $$(".sair, .sair-topo, .sair-demo").forEach((b) => b.addEventListener("click", sair));
  $(".reiniciar-demo")?.addEventListener("click", () => { api.reiniciarDemo(); location.reload(); });
  ligarSino($(".sino"));
  await iniciarNotificacoes(api, usuario);
  api.aoMudar(aoMudar);
  if (ehProf) prof.atualizarContadores?.(api);
}

function marcarMenu(hash) {
  const base = hash.split("?")[0];
  $$(".menu a.item, .nav-baixo a").forEach((a) => {
    const h = a.getAttribute("href");
    const ativo = base === h || (h !== "#/sala" && base.startsWith(h + "/")) || (h === "#/alunos" && base.startsWith("#/aluno/")) || (h === "#/redacoes" && base.startsWith("#/corrigir"));
    a.classList.toggle("ativo", ativo);
    if (ativo) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}

/* ------------------------------ LOGIN ------------------------------ */
function telaLogin(daProfessora) {
  document.title = "Entrar · Prof.ª Hellen Ferreira | Tutoria de Redação";
  paginaAtual = null;
  app.innerHTML = `
  <div class="login">
    <section class="login-marca">
      <div class="marca-linha">${foguete()}<div><div class="marca-nome">Prof.ª Hellen Ferreira</div><div class="marca-sub">TUTORIA DE REDAÇÃO</div></div></div>
      ${imgFoto("foto-arco")}
      <div class="frase-900">Em busca dos 900+</div>
      <div class="login-texto">Sua sala de aula, seus temas e sua evolução em um só lugar.</div>
    </section>
    <section class="login-form">
      <form class="login-caixa" id="form-login" novalidate>
        ${daProfessora ? `<span class="selo-prof">Acesso da professora</span>` : ""}
        <h1>Entrar na minha sala</h1>
        <div class="erro-form" hidden></div>
        <label for="email">E-mail</label>
        <input id="email" name="email" type="email" autocomplete="username" inputmode="email" placeholder="seuemail@exemplo.com">
        <label for="senha">Senha</label>
        <div class="senha-wrap"><input id="senha" name="senha" type="password" autocomplete="current-password" placeholder="••••••••">
          <button type="button" class="btn-icone ver-senha" aria-label="Mostrar senha">👁️</button></div>
        <a href="#" class="esqueci">Esqueci minha senha</a>
        <button class="btn entrar" type="submit">Entrar</button>
        ${daProfessora ? `<a class="acesso-prof" href="#/">Voltar para o acesso do aluno</a>` : `<a class="acesso-prof" href="#/professora">Acesso da professora</a>`}
        ${MODO_DEMO ? `<div class="demo-caixa"><strong>Modo demonstração</strong><br>O Supabase ainda não foi ligado. Veja como a plataforma funciona com dados de exemplo:
          <div class="acoes"><button type="button" class="btn btn-p demo-aluno">Ver como aluno</button><button type="button" class="btn btn-p btn-borda demo-prof">Ver como professora</button></div></div>` : ""}
        <div class="login-redes">
          <a href="${CONFIG.INSTAGRAM}" target="_blank" rel="noopener">@profahellenferreira</a>
          <a href="${CONFIG.CONTATO}" target="_blank" rel="noopener">Fale com a professora</a>
        </div>
      </form>
    </section>
  </div>`;
  const form = $("#form-login"), erro = $(".erro-form");
  $(".ver-senha").onclick = () => { const s = $("#senha"); s.type = s.type === "password" ? "text" : "password"; };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erro.hidden = true;
    const email = form.email.value.trim(), senha = form.senha.value;
    if (!email || !senha) { erro.textContent = "Preencha o e-mail e a senha."; erro.hidden = false; return; }
    await comCarregando(form.querySelector(".entrar"), async () => {
      try { await api.entrar(email, senha); }
      catch (x) { erro.textContent = x.message; erro.hidden = false; return; }
      location.hash = "#/inicio"; await rotear();
    });
  });
  $(".esqueci").onclick = (e) => { e.preventDefault(); telaEsqueci(form.email.value); };
  const demo = async (email) => { await api.entrar(email, "demo"); location.hash = "#/inicio"; rotear(); };
  $(".demo-aluno")?.addEventListener("click", () => demo("aluno@demo.com"));
  $(".demo-prof")?.addEventListener("click", () => demo("professora@demo.com"));
}

function telaEsqueci(email = "") {
  const m = modal("Esqueci minha senha", `
    <p>Digite o seu e-mail. Vamos enviar um link para você criar uma senha nova.</p>
    <form><div class="campo"><label for="email-rec">E-mail</label><input id="email-rec" type="email" value="${esc(email)}" required></div>
    <div class="acoes"><button class="btn" type="submit">Enviar link</button></div></form>`);
  m.el.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = m.el.querySelector("input").value.trim();
    if (!v) return;
    await comCarregando(m.el.querySelector("button[type=submit]"), async () => {
      if (api.demo) { m.fechar(); toast("Na demonstração não há envio de e-mail. A senha é: demo"); return; }
      await api.recuperarSenha(v);
      m.el.querySelector(".modal-corpo").innerHTML = `<p>✅ Pronto! Se este e-mail estiver cadastrado, você vai receber um link em alguns minutos. Confira também a caixa de spam.</p><div class="acoes"><button class="btn ok">Ok</button></div>`;
      m.el.querySelector(".ok").onclick = m.fechar;
    });
  });
}

function telaNovaSenha() {
  app.innerHTML = `<div class="login"><section class="login-marca">
    <div class="marca-linha">${foguete()}<div><div class="marca-nome">Prof.ª Hellen Ferreira</div><div class="marca-sub">TUTORIA DE REDAÇÃO</div></div></div>
    <div class="frase-900">Em busca dos 900+</div></section>
    <section class="login-form"><div class="login-caixa"><h1>Criar senha nova</h1>
    <form id="form-nova"><div class="erro-form" hidden></div>
      <div class="campo"><label for="s1">Senha nova</label><input id="s1" type="password" autocomplete="new-password" minlength="6" required></div>
      <div class="campo"><label for="s2">Repita a senha</label><input id="s2" type="password" autocomplete="new-password" minlength="6" required></div>
      <button class="btn btn-bloco" type="submit">Salvar senha</button></form></div></section></div>`;
  const f = $("#form-nova"), erro = $(".erro-form");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const s1 = $("#s1").value, s2 = $("#s2").value;
    if (s1.length < 6) { erro.textContent = "A senha precisa ter pelo menos 6 caracteres."; erro.hidden = false; return; }
    if (s1 !== s2) { erro.textContent = "As duas senhas não são iguais."; erro.hidden = false; return; }
    await comCarregando(f.querySelector("button"), async () => {
      await api.definirSenha(s1);
      toast("Senha alterada! 🚀");
      location.hash = "#/inicio"; rotear();
    });
  });
}

iniciar();
