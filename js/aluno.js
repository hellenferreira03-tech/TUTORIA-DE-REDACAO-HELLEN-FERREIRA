// Sala do aluno: uma página com todas as seções, igual ao design.
import {
  esc, $, $$, fmtData, fmtHoraCurta, variacao, seloRedacao, seloAula, seloPlano, proximaAula,
  textoMultilinha, vazio, modal, toast, comCarregando, DIAS, aulaFutura,
} from "./ui.js";
import { CONFIG } from "./config.js";
import { estatisticas, cardsResumo, montarGrafico } from "./grafico.js";
import { htmlAvisoPermissao, ligarAvisoPermissao } from "./notificacoes.js";

export const EMOCOES = ["Confiança", "Motivação", "Calma", "Ansiedade", "Cansaço", "Insegurança"];
const primeiroNome = (n) => (n || "").split(" ")[0] || "aluno";
const diaSemana = (iso) => new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("pt-BR", { weekday: "long" });

// Reduz fotos grandes (até 2000px, JPEG) para economizar espaço no plano gratuito
export async function reduzirFoto(arq) {
  if (!arq.type.startsWith("image/") || arq.type === "image/gif" || arq.size < 700 * 1024) return arq;
  try {
    const bmp = await createImageBitmap(arq, { imageOrientation: "from-image" });
    const escala = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * escala); c.height = Math.round(bmp.height * escala);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    if (!blob || blob.size >= arq.size) return arq;
    return new File([blob], arq.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return arq; }
}

// Abre um arquivo protegido (abre a janela antes, para o celular não bloquear)
export async function abrirArquivo(api, bucket, caminho, baixar = false) {
  const janela = window.open("", "_blank");
  try {
    const url = await api.urlArquivo(bucket, caminho, baixar);
    if (janela) janela.location.href = url; else location.href = url;
  } catch (e) { janela?.close(); toast("Não foi possível abrir o arquivo.", "erro"); }
}

export function statusDoTema(tema, redacoes) {
  const r = redacoes.filter((x) => x.tema_id === tema.id).sort((a, b) => (a.enviada_em < b.enviada_em ? 1 : -1))[0];
  return r ? r.status : "naoenviada";
}

/* ============================== SALA ============================== */
export async function sala(ctx, el) {
  const { api, perfil, imgFoto } = ctx;
  const [aulas, temas, redacoes, materiais] = await Promise.all([
    api.listar("aulas", { filtros: { aluno_id: perfil.id }, ordem: "data_hora", asc: false }),
    api.listar("temas", { ordem: "criado_em", asc: false }),
    api.listar("redacoes", { filtros: { aluno_id: perfil.id }, ordem: "enviada_em", asc: false }),
    api.listar("materiais", { ordem: "criado_em", asc: false }),
  ]);
  const pacote = perfil.plano === "pacote";
  const prox = proximaAula(perfil, aulas);
  const aConfirmar = aulas.filter((a) => a.status === "dada");
  const recemConfirmadas = aulas.filter((a) => a.status === "confirmada" && a.confirmada_em && Date.now() - new Date(a.confirmada_em) < 2 * 864e5);
  const tema = temas[0];
  const stTema = tema ? statusDoTema(tema, redacoes) : null;
  const est = estatisticas(redacoes);
  const difs = Object.fromEntries(est.lista.map((r) => [r.id, r]));
  const destaque = new URLSearchParams(location.hash.split("?")[1] || "").get("r");

  let proxTexto = "A professora vai definir o seu horário em breve.";
  if (prox) {
    const d = prox.data, fim = new Date(new Date(d).getTime() + 3600e3).toISOString();
    proxTexto = pacote
      ? `Aula mensal de redação: 4ª semana do mês · ${diaSemana(d).split("-")[0]}, ${fmtData(d, false)}, ${fmtHoraCurta(d)} às ${fmtHoraCurta(fim)}`
      : `Próxima aula: ${diaSemana(d)}, ${fmtData(d, false)}, ${fmtHoraCurta(d)} às ${fmtHoraCurta(fim)}`;
  }
  const iconeCamera = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2E2A36" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2"></rect><path d="M16 10l6-4v12l-6-4"></path></svg>`;

  const agora = Date.now();
  const futuras = aulas.filter((a) => aulaFutura(a) && new Date(a.data_hora) > agora - 3600e3).reverse().slice(0, 2);
  const anteriores = aulas.filter((a) => !futuras.includes(a) && !(aulaFutura(a) && new Date(a.data_hora) > agora)).slice(0, 8);
  const listaAulas = [...[...futuras].reverse(), ...anteriores];
  const cartilha = materiais.find((m) => m.cartilha);
  const categorias = [...new Set([...CONFIG.CATEGORIAS.filter((c) => c !== "Outros"), ...materiais.filter((m) => !m.cartilha).map((m) => m.categoria)])];

  el.innerHTML = `
    <section id="inicio" class="boas-vindas">
      <div class="quem">
        ${imgFoto("foto-circulo", true)}
        <div>
          <div class="rumo">Rumo aos 900+</div>
          <h1>Olá, ${esc(primeiroNome(perfil.nome))}!</h1>
          ${seloPlano(perfil.plano)}
          <div class="prox">${esc(proxTexto)}</div>
        </div>
      </div>
      ${perfil.link_aula
        ? `<a class="btn btn-laranja" href="${esc(perfil.link_aula)}" target="_blank" rel="noopener">${iconeCamera}${pacote ? "Entrar na aula mensal" : "Entrar na aula"}</a>`
        : `<button class="btn btn-laranja" disabled>${iconeCamera}Link da aula em breve</button>`}
    </section>

    ${htmlAvisoPermissao()}

    ${aConfirmar.map((a) => `
      <section class="aviso">
        <div><div class="titulo">${pacote ? "Aula mensal dada" : "Aula dada"} em ${fmtData(a.data_hora, false)}${a.assunto ? ` · ${esc(a.assunto)}` : ""}</div>
          <div class="texto">A professora marcou esta aula como dada. Confirme sua presença.</div></div>
        <button class="btn confirmar" data-id="${a.id}">Confirmar presença na aula</button>
      </section>`).join("")}
    ${recemConfirmadas.map((a) => `<section class="aviso-ok">Presença${pacote ? " na aula mensal" : ""} confirmada em ${fmtData(a.data_hora, false)} às ${fmtHoraCurta(a.confirmada_em)}. Obrigada!</section>`).join("")}

    <div class="grade-cartoes">
      <section id="tema" class="cartao">
        <div class="cartao-cab"><h2>Tema da semana</h2>${tema ? seloRedacao(stTema) : ""}</div>
        ${tema ? `
          <div class="tema-titulo">${esc(tema.titulo)}</div>
          ${tema.prazo ? `<div style="font-size:14px">Prazo de entrega: ${diaSemana(tema.prazo)}, ${fmtData(tema.prazo, false)}</div>` : ""}
          <a href="#" class="ver-proposta" style="font-weight:600">Ver proposta e textos motivadores</a>
          <div class="proposta" hidden>
            ${tema.proposta ? `<p style="margin:0 0 10px">${textoMultilinha(tema.proposta)}</p>` : ""}
            ${tema.textos_motivadores ? `<div class="textos-motivadores">${esc(tema.textos_motivadores)}</div>` : ""}
          </div>
          ${stTema === "naoenviada" ? `<div><button class="btn enviar" data-tema="${tema.id}">Enviar minha redação</button></div>` : ""}`
          : vazio("O tema da semana aparece aqui assim que a professora publicar.", "✨")}
      </section>
      <section id="folha" class="cartao">
        <h2>Folha de redação</h2>
        <div style="font-size:14px">Modelo oficial do ENEM com 30 linhas.</div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <a class="btn btn-borda" href="arquivos/folha-de-redacao-enem.pdf" download>Baixar folha</a>
          <button class="btn enviar">Enviar minha redação</button>
        </div>
      </section>
    </div>

    <section id="redacoes" class="cartao" style="gap:6px">
      <h2 style="margin-bottom:8px">Minhas redações</h2>
      ${redacoes.length ? redacoes.map((r) => {
        const d = difs[r.id];
        const sub = r.status === "corrigida"
          ? `Nota <strong>${r.nota ?? "—"}</strong> ${d ? variacao(d.dif) : ""}${r.comentario ? ` · "${esc(r.comentario)}"` : ""}`
          : `Enviada em ${fmtData(r.enviada_em, false)}`;
        const comp = r.status === "corrigida" && [r.c1, r.c2, r.c3, r.c4, r.c5].some((c) => c != null)
          ? `<div class="suave">${[r.c1, r.c2, r.c3, r.c4, r.c5].map((c, i) => `C${i + 1}: ${c ?? "—"}`).join(" · ")}</div>` : "";
        return `<div class="linha-item ${String(r.id) === destaque ? "destaque" : ""}" id="r-${r.id}">
          <div style="flex:1;min-width:220px"><div class="titulo">${esc(r.tema_titulo)}</div><div style="font-size:13px;color:var(--texto-suave)">${sub}</div>${comp}
            ${r.arquivo_path ? `<a href="#" class="ver suave" data-b="redacoes" data-p="${esc(r.arquivo_path)}">Ver minha redação</a>` : ""}</div>
          <div class="lado">${seloRedacao(r.status)}
            ${r.status === "corrigida" && r.correcao_path ? `<button class="btn btn-p ver" data-b="correcoes" data-p="${esc(r.correcao_path)}" data-baixar="1">Baixar correção</button>` : ""}</div>
        </div>`;
      }).join("") : vazio("Você ainda não enviou nenhuma redação. Que tal começar pelo tema da semana?", "📝")}
    </section>

    <section id="aulas" class="cartao" style="gap:14px">
      <h2>${pacote ? "Aula mensal" : "Minhas aulas"}</h2>
      <div class="suave">${perfil.dia_semana != null && perfil.horario
        ? (pacote ? `Sua aula mensal é na 4ª semana de cada mês, ${DIAS[perfil.dia_semana]}, às ${perfil.horario.slice(0, 5)}.` : `Sua aula é toda ${DIAS[perfil.dia_semana]}, às ${perfil.horario.slice(0, 5)}, com 1 hora de duração.`)
        : "A professora vai definir o seu horário em breve."}</div>
      <div>
      ${listaAulas.length ? listaAulas.map((a) => `
        <div class="linha-item">
          <div><span style="font-weight:600">${fmtData(a.data_hora, false)}</span> · ${a.assunto ? esc(a.assunto) : aulaFutura(a) ? (pacote ? "Próxima aula mensal (4ª semana)" : "Próxima aula") : "Aula"}${aulaFutura(a) ? ` <span class="suave">· ${fmtHoraCurta(a.data_hora)}</span>` : ""}</div>
          <div class="lado">${seloAula(a.status)}${a.status === "dada" ? `<button class="btn btn-p confirmar" data-id="${a.id}">Confirmar presença</button>` : ""}</div>
        </div>`).join("") : vazio("Suas aulas aparecem aqui.", "📅")}
      </div>
    </section>

    <section id="materiais" class="cartao" style="gap:14px">
      <h2>Materiais e cartilha</h2>
      <div class="blocos">
        <button class="bloco bloco-roxo cartilha">Cartilha da tutoria (PDF)${cartilha ? "" : "<small>em breve</small>"}</button>
        ${categorias.map((c) => { const n = materiais.filter((m) => !m.cartilha && m.categoria === c).length; return `<button class="bloco categoria" data-c="${esc(c)}">${esc(c)}<small>${n ? `${n} ${n > 1 ? "materiais" : "material"}` : "em breve"}</small></button>`; }).join("")}
      </div>
    </section>

    <div id="evolucao" class="bloco-evolucao"></div>`;

  blocoEvolucao($(".bloco-evolucao", el), redacoes, perfil, ctx);
  ligarAvisoPermissao(el);

  $(".ver-proposta", el)?.addEventListener("click", (e) => {
    e.preventDefault(); const p = $(".proposta", el); p.hidden = !p.hidden;
    e.target.textContent = p.hidden ? "Ver proposta e textos motivadores" : "Esconder proposta";
  });
  $$(".confirmar", el).forEach((b) => b.addEventListener("click", () => comCarregando(b, async () => {
    await api.rpc("confirmar_presenca", { p_aula: Number(b.dataset.id) });
    toast("Presença confirmada! Obrigada 💜");
    ctx.recarregar();
  })));
  $$(".enviar", el).forEach((b) => b.addEventListener("click", () => abrirEnvio(ctx, temas, redacoes, b.dataset.tema)));
  $$(".ver", el).forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); abrirArquivo(api, b.dataset.b, b.dataset.p, !!b.dataset.baixar); }));
  $(".cartilha", el).addEventListener("click", () => {
    if (!cartilha) { toast("A cartilha ainda não foi publicada."); return; }
    if (cartilha.link_url) window.open(cartilha.link_url, "_blank", "noopener"); else abrirArquivo(api, "materiais", cartilha.arquivo_path);
  });
  $$(".categoria", el).forEach((b) => b.addEventListener("click", () => {
    const itens = materiais.filter((m) => !m.cartilha && m.categoria === b.dataset.c);
    const m = modal(b.dataset.c, itens.length ? itens.map((x) => `<div class="material"><div class="info"><strong>${esc(x.titulo)}</strong><span class="suave">${esc(x.descricao || "")}</span></div>
      <button class="btn btn-p abrir" data-id="${x.id}">${x.link_url ? "Abrir" : "Ver"}</button></div>`).join("") : vazio("Os materiais desta categoria aparecem aqui em breve.", "📚"));
    $$(".abrir", m.el).forEach((x) => x.addEventListener("click", () => {
      const mat = itens.find((i) => String(i.id) === x.dataset.id);
      if (mat.link_url) window.open(mat.link_url, "_blank", "noopener"); else abrirArquivo(api, "materiais", mat.arquivo_path);
    }));
  }));
  if (destaque) setTimeout(() => $(`#r-${destaque}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  return "Minha sala";
}

/* ----------------------- Enviar minha redação ----------------------- */
function abrirEnvio(ctx, temas, redacoes, temaId) {
  const { api, perfil } = ctx;
  const pendentes = temas.filter((t) => statusDoTema(t, redacoes) === "naoenviada");
  const opcoes = (pendentes.length ? pendentes : temas).slice(0, 12);
  const m = modal("Enviar minha redação", `
    <form id="form-envio" novalidate>
      <div class="campo"><label for="tema">Tema</label>
        <select id="tema" name="tema">
          ${opcoes.map((t) => `<option value="${t.id}" ${String(t.id) === String(temaId) ? "selected" : ""}>${esc(t.titulo)}</option>`).join("")}
          <option value="outro">Outro tema (tema livre)</option>
        </select></div>
      <div class="campo" id="campo-outro" ${opcoes.length ? "hidden" : ""}><label for="outro">Qual é o tema?</label><input id="outro" name="outro" placeholder="Digite o tema da sua redação"></div>
      <div class="anexo-zona">
        <div class="anexo-nome" style="font-size:14px">Tire uma foto da folha ou escolha o PDF da sua redação.</div>
        <label class="btn btn-borda" for="arquivo" style="margin:0">Escolher arquivo<input id="arquivo" name="arquivo" type="file" accept="image/*,application/pdf"></label>
      </div>
      <div class="grade-2" style="margin-top:14px">
        <div class="campo"><label for="tempo">Tempo que levou (opcional)</label><input id="tempo" name="tempo" placeholder="1h10"></div>
        <div class="campo"><label for="emocao">Emoção do dia (opcional)</label><select id="emocao" name="emocao"><option value="">—</option>${EMOCOES.map((e) => `<option>${e}</option>`).join("")}</select></div>
      </div>
      <div class="erro-form" hidden></div>
      <div class="acoes"><button type="button" class="btn btn-claro cancelar">Cancelar</button><button class="btn" type="submit">Enviar minha redação</button></div>
    </form>`);
  const f = $("#form-envio", m.el), erro = $(".erro-form", m.el);
  if (!opcoes.length) f.tema.value = "outro";
  f.tema.addEventListener("change", () => { $("#campo-outro", m.el).hidden = f.tema.value !== "outro"; });
  f.arquivo.addEventListener("change", () => {
    const a = f.arquivo.files[0];
    $(".anexo-nome", m.el).innerHTML = a ? `<span class="anexo-arquivo">📄 ${esc(a.name)}</span>` : "Tire uma foto da folha ou escolha o PDF da sua redação.";
  });
  $(".cancelar", m.el).onclick = m.fechar;
  f.addEventListener("submit", async (e) => {
    e.preventDefault(); erro.hidden = true;
    let arq = f.arquivo.files[0];
    const outro = f.tema.value === "outro";
    const titulo = outro ? f.outro.value.trim() : opcoes.find((t) => String(t.id) === f.tema.value)?.titulo;
    if (!titulo) { erro.textContent = "Escreva o tema da sua redação."; erro.hidden = false; return; }
    if (!arq) { erro.textContent = "Escolha a foto ou o PDF da sua redação."; erro.hidden = false; return; }
    await comCarregando(f.querySelector("button[type=submit]"), async () => {
      arq = await reduzirFoto(arq);
      if (arq.size > 10 * 1024 * 1024) { erro.textContent = "O arquivo passou de 10 MB. Tente uma foto menor."; erro.hidden = false; return; }
      const ext = (arq.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const caminho = `${perfil.id}/${Date.now()}.${ext}`;
      await api.enviarArquivo("redacoes", caminho, arq);
      await api.inserir("redacoes", { aluno_id: perfil.id, tema_id: outro ? null : Number(f.tema.value), tema_titulo: titulo, arquivo_path: caminho,
        tempo: f.tempo.value.trim() || null, emocao: f.emocao.value || null });
      m.fechar();
      toast("Redação enviada! A professora já foi avisada 🚀");
      ctx.recarregar();
    });
  });
}

/* ----------------------- Planilha de evolução ----------------------- */
// Usada na sala do aluno e no painel da professora.
export function blocoEvolucao(el, redacoes, perfil, ctx) {
  const { api, foguete } = ctx;
  const est = estatisticas(redacoes);
  const difs = Object.fromEntries(est.lista.map((r) => [r.id, r]));
  let ordem = JSON.parse(localStorage.getItem("hf-ordem-planilha") || '{"campo":"data","asc":true}');
  el.innerHTML = `
    <section class="planilha">
      <div class="planilha-cab">${foguete()}<div class="centro"><div class="nome">Hellen Ferreira</div><div class="redacao">REDAÇÃO</div></div>
        <div class="espaco"><button class="btn-icone imprimir nao-imprimir" title="Imprimir planilha" aria-label="Imprimir planilha" style="color:#fff">🖨️</button></div></div>
      <div class="planilha-corpo">
        <div class="planilha-titulo"><h2>PLANILHA DE EVOLUÇÃO</h2><div class="nome-aluno">NOME: <span>${esc(perfil.nome)}</span></div></div>
        ${cardsResumo(est)}
        <div class="grafico"></div>
        <div class="tabela-wrap tabela"></div>
        <form class="registrar nao-imprimir" novalidate>
          <div class="titulo">Registrar dados da redação</div>
          ${redacoes.length ? `<div class="campos">
            <div class="largo"><label for="reg-tema">Tema produzido</label><select id="reg-tema" name="redacao">${[...redacoes].sort((a, b) => (a.enviada_em < b.enviada_em ? 1 : -1)).map((r) => `<option value="${r.id}">${esc(r.tema_titulo)} (${fmtData(r.enviada_em, false)})</option>`).join("")}</select></div>
            <div><label for="reg-tempo">Tempo</label><input id="reg-tempo" name="tempo" placeholder="1h10"></div>
            <div><label for="reg-tct">TCT</label><input id="reg-tct" name="tct"></div>
            <div><label for="reg-emocao">Emoção do dia</label><select id="reg-emocao" name="emocao"><option value="">—</option>${EMOCOES.map((e) => `<option>${e}</option>`).join("")}</select></div>
            <button class="btn" type="submit">Salvar</button>
          </div>` : `<div class="suave">Assim que houver uma redação enviada, dá para registrar aqui o tempo, o TCT e a emoção do dia.</div>`}
        </form>
        <p class="planilha-nota">Esta planilha foi criada para acompanhar sua evolução na redação, registrando não apenas notas e temas, mas também o tempo de produção, a regularidade e até como você se sentiu no dia da escrita. Mais do que números, ela mostra sua jornada de crescimento: cada tema produzido é uma oportunidade de aprendizado, cada emoção registrada revela como o processo também é humano, e cada nota representa um passo em direção à sua meta. Use-a como espelho do seu progresso e lembrete de que constância + reflexão = resultados.</p>
      </div>
    </section>`;
  montarGrafico($(".grafico", el), est);

  const tabela = $(".tabela", el);
  const desenharTabela = () => {
    if (!redacoes.length) { tabela.innerHTML = vazio("As redações aparecem aqui.", "📊"); return; }
    const linhas = [...redacoes].sort((a, b) => {
      const v = ordem.campo === "nota" ? (a.nota ?? -1) - (b.nota ?? -1) || (a.enviada_em > b.enviada_em ? 1 : -1) : (a.enviada_em > b.enviada_em ? 1 : -1);
      return ordem.asc ? v : -v;
    });
    const cab = (campo, rotulo) => `<button class="ordenar ${ordem.campo === campo ? "ativo" : ""}" data-campo="${campo}" title="Ordenar por ${rotulo.toLowerCase()}">${rotulo} <span class="seta">${ordem.campo === campo ? (ordem.asc ? "▲" : "▼") : "↕"}</span></button>`;
    tabela.innerHTML = `<table class="tabela-planilha">
      <thead><tr><th>TEMAS PRODUZIDOS</th><th>${cab("nota", "NOTA")}</th><th>VARIAÇÃO</th><th>TEMPO</th><th>${cab("data", "DATA")}</th><th>TCT</th><th>EMOÇÃO DO DIA</th></tr></thead>
      <tbody>${linhas.map((r) => `<tr>
        <td>${esc(r.tema_titulo)}</td>
        <td class="nota">${r.status === "corrigida" ? r.nota ?? "–" : `<span class="suave">aguardando</span>`}</td>
        <td>${difs[r.id] ? variacao(difs[r.id].dif) : "–"}</td>
        <td>${esc(r.tempo || "–")}</td><td>${fmtData(r.enviada_em, false)}</td><td>${esc(r.tct || "–")}</td><td>${esc(r.emocao || "–")}</td></tr>`).join("")}</tbody>
    </table>`;
    $$(".ordenar", tabela).forEach((b) => b.addEventListener("click", () => {
      ordem = ordem.campo === b.dataset.campo ? { ...ordem, asc: !ordem.asc } : { campo: b.dataset.campo, asc: b.dataset.campo === "data" };
      localStorage.setItem("hf-ordem-planilha", JSON.stringify(ordem));
      desenharTabela();
    }));
  };
  desenharTabela();

  const f = $(".registrar", el);
  if (redacoes.length) {
    const preencher = () => { const r = redacoes.find((x) => String(x.id) === f.redacao.value); f.tempo.value = r?.tempo || ""; f.tct.value = r?.tct || ""; f.emocao.value = r?.emocao || ""; };
    f.redacao.addEventListener("change", preencher); preencher();
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      comCarregando(f.querySelector("button[type=submit]"), async () => {
        await api.rpc("registrar_dados", { p_redacao: Number(f.redacao.value), p_tempo: f.tempo.value.trim() || null, p_tct: f.tct.value.trim() || null, p_emocao: f.emocao.value || null });
        toast("Registro salvo na planilha!"); ctx.recarregar();
      });
    });
  }
  $(".imprimir", el).addEventListener("click", () => {
    el.classList.add("imprimir"); document.body.classList.add("imprimindo");
    window.print();
    setTimeout(() => { el.classList.remove("imprimir"); document.body.classList.remove("imprimindo"); }, 500);
  });
}
