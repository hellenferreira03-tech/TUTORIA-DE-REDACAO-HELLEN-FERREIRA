// Painel da professora (fiel ao design "Painel da professora" e "Correção de redação").
import { CONFIG } from "./config.js";
import {
  esc, $, $$, fmtData, fmtHora, fmtHoraCurta, fmtDataLonga, variacao, tendencia, seloRedacao, seloAula, corAula,
  STATUS_AULA, NOME_PLANO, DIAS, modal, confirmar, toast, comCarregando, formDados, vazio, proximaAula, aulaFutura,
} from "./ui.js";
import { estatisticas, miniGrafico } from "./grafico.js";
import { abrirArquivo, blocoEvolucao, reduzirFoto } from "./aluno.js";
import { htmlAvisoPermissao, ligarAvisoPermissao } from "./notificacoes.js";

/* ------------------------------ ajudantes ------------------------------ */
const DIAS_NOME = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const iniciais = (n) => (n || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
const avatar = (p) => `<span class="avatar" aria-hidden="true">${esc(iniciais(p?.nome))}</span>`;
const primeiroNome = (n) => (n || "").split(" ")[0];
const horaDe = (hhmm) => { const [h, m] = (hhmm || "0:0").split(":").map(Number); return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`; };
const horarioTexto = (p) => {
  if (p?.dia_semana == null || !p?.horario) return "A definir";
  return p.plano === "pacote"
    ? `Aula mensal · 4ª semana, ${DIAS_NOME[p.dia_semana].toLowerCase()} ${horaDe(p.horario)}`
    : `${DIAS_NOME[p.dia_semana]}, ${horaDe(p.horario)}`;
};
const paraISO = (data, hora) => new Date(`${data}T${hora || "00:00"}`).toISOString();
const dataInput = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const horaInput = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const mesmoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const parametros = () => new URLSearchParams(location.hash.split("?")[1] || "");
const seloPlanoTabela = (p) => p === "pacote" ? `<span class="selo-plano" style="margin:0">Pacote de correção</span>` : (p ? NOME_PLANO[p] : "—");
const nomeArquivo = (caminho) => (caminho || "").split("/").pop().replace(/^\d+-/, "");
const ehPdf = (s) => /\.pdf($|\?)/i.test(s || "");
const CORES_LEGENDA = ["agendada", "dada", "confirmada", "falta", "remarcada"];
const legenda = () => `<div class="legenda">${CORES_LEGENDA.map((s) => `<span><i style="background:${corAula(s)}"></i>${STATUS_AULA[s][0]}</span>`).join("")}</div>`;

export async function atualizarContadores(api) {
  const pend = await api.listar("redacoes", { filtros: { status: "enviada" } }).catch(() => []);
  const c = $("#cont-pendentes");
  if (c) { c.textContent = pend.length; c.hidden = !pend.length; }
}

async function carregarTudo(api) {
  const [alunos, redacoes, aulas] = await Promise.all([
    api.listar("perfis", { filtros: { papel: "aluno" }, ordem: "nome" }),
    api.listar("redacoes", { ordem: "enviada_em" }),
    api.listar("aulas", { ordem: "data_hora" }),
  ]);
  const porId = Object.fromEntries(alunos.map((a) => [a.id, a]));
  return { alunos, redacoes, aulas, porId };
}

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia, professora!" : h < 18 ? "Boa tarde, professora!" : "Boa noite, professora!";
}
function dataHoje() {
  const d = new Date();
  const s = `${d.toLocaleDateString("pt-BR", { weekday: "long" })}, ${String(d.getDate()).padStart(2, "0")} de ${MESES[d.getMonth()]}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ============================ blocos do painel ============================ */
function htmlAulasHoje(aulasHoje, porId) {
  if (!aulasHoje.length) return vazio("Nenhuma aula marcada para hoje.", "🗓️");
  return aulasHoje.map((a) => {
    const al = porId[a.aluno_id];
    const pode = aulaFutura(a);
    const st = a.status === "dada" ? `<span class="selo selo-espera">Aguardando confirmação do aluno</span>` : seloAula(a.status);
    return `<div class="linha-caixa">
      <div style="display:flex;gap:14px;align-items:center">
        <div class="hora">${fmtHoraCurta(a.data_hora)}</div>
        <div><div style="font-weight:600">${esc(al?.nome || "Aluno")}</div><div style="font-size:13px">${esc(a.assunto || (a.tipo === "mensal" ? "Aula mensal de redação" : "Aula semanal"))}</div></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
        ${st}
        ${pode && al?.link_aula ? `<a class="btn btn-p btn-borda" href="${esc(al.link_aula)}" target="_blank" rel="noopener">Entrar</a>` : ""}
        ${pode ? `<button class="btn btn-p dada" data-id="${a.id}">Marcar aula dada</button>` : ""}
      </div></div>`;
  }).join("");
}

function inicioSemana(desloc = 0) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + desloc * 7); // segunda-feira
  return d;
}
function htmlAgenda(aulas, porId, desloc = 0) {
  const ini = inicioSemana(desloc);
  const dias = [...Array(7)].map((_, i) => { const d = new Date(ini); d.setDate(d.getDate() + i); return d; });
  const daSemana = aulas.filter((a) => a.status !== "cancelada" && new Date(a.data_hora) >= ini && new Date(a.data_hora) < new Date(ini.getTime() + 7 * 864e5));
  const visiveis = dias.filter((d, i) => i < 5 || daSemana.some((a) => mesmoDia(a.data_hora, d)));
  return `<div style="overflow-x:auto"><div class="agenda" style="--dias:${visiveis.length}">
    ${visiveis.map((d) => {
      const doDia = daSemana.filter((a) => mesmoDia(a.data_hora, d)).sort((a, b) => (a.data_hora > b.data_hora ? 1 : -1));
      return `<div class="dia ${mesmoDia(d, new Date()) ? "hoje" : ""}">
        <div class="dia-nome">${DIAS_NOME[d.getDay()]} <small>${fmtData(d.toISOString(), false)}</small></div>
        ${doDia.map((a) => `<button class="aula" data-id="${a.id}" style="background:${corAula(a.status)}" title="${esc(STATUS_AULA[a.status]?.[0] || "")}">
          <strong>${fmtHoraCurta(a.data_hora)}</strong>${esc(porId[a.aluno_id]?.nome || "Aluno")}${a.tipo === "mensal" ? " · mensal" : ""}</button>`).join("") || `<span class="suave">—</span>`}
      </div>`;
    }).join("")}
  </div></div>`;
}

function numerosMes(aulas, redacoes, ano, mes) {
  const noMes = (iso) => { const d = new Date(iso); return d.getFullYear() === ano && d.getMonth() === mes; };
  const a = aulas.filter((x) => noMes(x.data_hora));
  return {
    aulas: a,
    dadas: a.filter((x) => x.status === "dada" || x.status === "confirmada").length,
    confirmadas: a.filter((x) => x.status === "confirmada").length,
    faltas: a.filter((x) => x.status === "falta").length,
    remarcadas: a.filter((x) => x.status === "remarcada").length,
    corrigidas: redacoes.filter((r) => r.status === "corrigida" && r.corrigida_em && noMes(r.corrigida_em)),
  };
}
function htmlRelatorio(n, ano, mes, comSeletor = false) {
  return `<section class="relatorio imprimir" id="relatorio">
    <div class="cab-pagina" style="gap:10px"><h2>Relatório de ${MESES[mes]}${ano !== new Date().getFullYear() ? ` de ${ano}` : ""}</h2>${comSeletor ? seletorMes(ano, mes) : ""}</div>
    <div class="nums">
      <div class="num"><strong>${n.dadas}</strong><span>aulas dadas</span></div>
      <div class="num"><strong>${n.confirmadas}</strong><span>confirmadas</span></div>
      <div class="num"><strong>${n.faltas}</strong><span>faltas</span></div>
      <div class="num"><strong>${n.remarcadas}</strong><span>remarcações</span></div>
    </div>
    <div style="font-size:12px;color:var(--lilas)">${n.corrigidas.length} redaç${n.corrigidas.length === 1 ? "ão corrigida" : "ões corrigidas"} no mês</div>
    <div class="acoes-esq nao-imprimir" style="display:flex;flex-wrap:wrap;gap:10px">
      <button class="btn btn-branco exp-pdf">Exportar PDF</button>
      <button class="btn btn-laranja exp-csv">Exportar planilha</button>
    </div>
  </section>`;
}
function seletorMes(ano, mes) {
  const opcoes = [];
  const d = new Date(); d.setDate(1);
  for (let i = 0; i < 12; i++) {
    opcoes.push(`<option value="${d.getFullYear()}-${d.getMonth()}" ${d.getFullYear() === ano && d.getMonth() === mes ? "selected" : ""}>${MESES[d.getMonth()]} ${d.getFullYear()}</option>`);
    d.setMonth(d.getMonth() - 1);
  }
  return `<select class="mes nao-imprimir" aria-label="Escolher o mês">${opcoes.join("")}</select>`;
}
function exportarCSV(n, porId, ano, mes) {
  const linhas = [["Data", "Hora", "Aluno", "Plano", "Tipo", "Assunto", "Status"]];
  n.aulas.forEach((a) => linhas.push([fmtData(a.data_hora), fmtHora(a.data_hora), porId[a.aluno_id]?.nome || "", NOME_PLANO[porId[a.aluno_id]?.plano] || "",
    a.tipo === "mensal" ? "Mensal" : "Semanal", a.assunto || "", STATUS_AULA[a.status]?.[0] || a.status]));
  linhas.push([]);
  linhas.push(["Redações corrigidas no mês"]);
  linhas.push(["Data", "Aluno", "Tema", "Nota"]);
  n.corrigidas.forEach((r) => linhas.push([fmtData(r.corrigida_em), porId[r.aluno_id]?.nome || "", r.tema_titulo, r.nota]));
  const csv = "﻿" + linhas.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `relatorio-${MESES[mes]}-${ano}.csv`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function imprimir() {
  document.body.classList.add("imprimindo");
  setTimeout(() => { window.print(); document.body.classList.remove("imprimindo"); }, 50);
}
function ligarRelatorio(el, n, porId, ano, mes) {
  $(".exp-pdf", el)?.addEventListener("click", imprimir);
  $(".exp-csv", el)?.addEventListener("click", () => exportarCSV(n, porId, ano, mes));
}

/* ------------------------------ tabela de alunos ------------------------------ */
let ordemAlunos = JSON.parse(localStorage.getItem("hf-ordem-alunos") || '{"campo":"nome","asc":true}');
function linhasAlunos(alunos, redacoes) {
  return alunos.map((a) => ({ a, est: estatisticas(redacoes.filter((r) => r.aluno_id === a.id)), pend: redacoes.filter((r) => r.aluno_id === a.id && r.status === "enviada").length }));
}
function desenharTabelaAlunos(box, linhas, termo = "", aoOrdenar) {
  const t = termo.toLowerCase();
  const val = (l) => ordemAlunos.campo === "nota" ? l.est.ultima ?? -1 : ordemAlunos.campo === "variacao" ? l.est.ultimaDif ?? -9999 : ordemAlunos.campo === "evolucao" ? l.est.evolucao ?? -9999 : (l.a.nome || "").toLowerCase();
  const vis = linhas.filter((l) => !t || (l.a.nome || "").toLowerCase().includes(t) || (l.a.email || "").toLowerCase().includes(t))
    .sort((x, y) => { const a = val(x), b = val(y); const r = a > b ? 1 : a < b ? -1 : 0; return ordemAlunos.asc ? r : -r; });
  const cab = (campo, rotulo) => `<th><button class="ordenar ${ordemAlunos.campo === campo ? "ativo" : ""}" data-campo="${campo}">${rotulo} <span class="seta">${ordemAlunos.campo === campo ? (ordemAlunos.asc ? "▲" : "▼") : "↕"}</span></button></th>`;
  box.innerHTML = vis.length ? `<div class="tabela-wrap"><table class="tabela" style="min-width:900px">
    <thead><tr>${cab("nome", "Aluno")}<th>Plano</th><th>Horário</th>${cab("nota", "Última nota")}${cab("variacao", "Variação")}${cab("evolucao", "Evolução")}<th>Tendência</th><th>Notas</th><th>Sala</th></tr></thead>
    <tbody>${vis.map(({ a, est, pend }) => `<tr style="${a.ativo ? "" : "opacity:.55"}">
      <td><a class="aluno-nome" href="#/aluno/${a.id}">${avatar(a)}<span>${esc(a.nome || a.email)}${a.ativo ? "" : " <small>(pausado)</small>"}${pend ? ` <span class="selo selo-espera" style="font-size:11px">${pend} p/ corrigir</span>` : ""}</span></a></td>
      <td>${seloPlanoTabela(a.plano)}</td>
      <td>${esc(horarioTexto(a))}</td>
      <td><span class="nota-forte">${est.ultima ?? "—"}</span></td>
      <td>${variacao(est.ultimaDif)}</td>
      <td>${variacao(est.evolucao)}</td>
      <td>${tendencia(est.tendencia)}</td>
      <td>${miniGrafico(est.lista)}</td>
      <td><a href="#/aluno/${a.id}">Abrir sala</a></td></tr>`).join("")}</tbody></table></div>`
    : vazio(linhas.length ? "Nenhum aluno encontrado." : "Cadastre o seu primeiro aluno para começar! 🚀", "👥");
  $$(".ordenar", box).forEach((b) => b.addEventListener("click", () => {
    ordemAlunos = ordemAlunos.campo === b.dataset.campo ? { ...ordemAlunos, asc: !ordemAlunos.asc } : { campo: b.dataset.campo, asc: b.dataset.campo === "nome" };
    localStorage.setItem("hf-ordem-alunos", JSON.stringify(ordemAlunos));
    aoOrdenar?.(); desenharTabelaAlunos(box, linhas, termo, aoOrdenar);
  }));
}

/* ================================ PAINEL ================================ */
export async function painel(ctx, el) {
  const { api } = ctx;
  const { alunos, redacoes, aulas, porId } = await carregarTudo(api);
  const hoje = new Date();
  const aulasHoje = aulas.filter((a) => a.status !== "cancelada" && mesmoDia(a.data_hora, hoje));
  const passadasSemRegistro = aulas.filter((a) => aulaFutura(a) && new Date(a.data_hora) < new Date(Date.now() - 3600e3) && !mesmoDia(a.data_hora, hoje));
  const pendentes = redacoes.filter((r) => r.status === "enviada");
  const n = numerosMes(aulas, redacoes, hoje.getFullYear(), hoje.getMonth());

  el.innerHTML = `
    <div class="cab-pagina">
      <div class="saudacao"><div class="mao">${saudacao()}</div><h1>${dataHoje()}</h1></div>
      <button class="btn btn-laranja novo-aluno">+ Novo aluno</button>
    </div>
    ${htmlAvisoPermissao()}

    <section id="hoje" class="cartao">
      <h2>Aulas de hoje</h2>
      ${htmlAulasHoje(aulasHoje, porId)}
      ${passadasSemRegistro.length ? `<p class="ajuda" style="margin:0">⚠️ ${passadasSemRegistro.length} aula(s) que já passaram ainda não foram marcadas. <a href="#/agenda">Ver na agenda</a></p>` : ""}
    </section>

    <section id="agenda" class="cartao">
      <div class="cartao-cab"><h2>Agenda semanal</h2><a class="btn btn-p btn-borda" href="#/agenda">Abrir agenda</a></div>
      ${legenda()}
      ${htmlAgenda(aulas, porId)}
      <div class="nota-agenda">Alunos do <strong>pacote de correção</strong> aparecem na agenda só na 4ª semana do mês, na aula mensal de redação.</div>
    </section>

    <div class="grade-cartoes">
      <section id="correcoes" class="cartao" style="gap:4px">
        <h2 style="margin-bottom:6px">Redações para corrigir</h2>
        ${pendentes.length ? pendentes.map((r) => `<div class="linha-item">
            <span>${esc(porId[r.aluno_id]?.nome || "Aluno")}${porId[r.aluno_id]?.plano === "pacote" ? " · Pacote de correção" : ""}<br><small class="suave">${esc(r.tema_titulo)} · ${fmtData(r.enviada_em, false)}</small></span>
            <a href="#/corrigir/${r.id}" style="font-weight:600">Corrigir</a></div>`).join("")
          : vazio("Nenhuma redação esperando correção. 🎉", "☕")}
      </section>
      ${htmlRelatorio(n, hoje.getFullYear(), hoje.getMonth())}
    </div>

    <section id="alunos" class="cartao">
      <div class="cartao-cab"><h2>Alunos</h2><a class="btn btn-p btn-borda" href="#/alunos">Ver todos</a></div>
      <div class="tabela-alunos"></div>
    </section>`;

  ligarAvisoPermissao(el);
  $(".novo-aluno", el).addEventListener("click", () => formAluno(ctx));
  $$(".dada", el).forEach((b) => b.addEventListener("click", () => marcarDada(ctx, aulas.find((a) => String(a.id) === b.dataset.id), porId)));
  $$(".agenda .aula", el).forEach((b) => b.addEventListener("click", () => acoesAula(ctx, aulas.find((a) => String(a.id) === b.dataset.id), porId, alunos)));
  ligarRelatorio(el, n, porId, hoje.getFullYear(), hoje.getMonth());
  desenharTabelaAlunos($(".tabela-alunos", el), linhasAlunos(alunos, redacoes));
  return "Painel da professora";
}

/* ================================ AULAS ================================ */
function marcarDada(ctx, aula, porId) {
  const m = modal("Marcar aula dada", `
    <p style="margin-top:0"><strong>${esc(porId[aula.aluno_id]?.nome || "")}</strong> · ${fmtDataLonga(aula.data_hora)} às ${fmtHoraCurta(aula.data_hora)}</p>
    <form><div class="campo"><label for="assunto">Assunto trabalhado</label><input id="assunto" name="assunto" value="${esc(aula.assunto || "")}" placeholder="Ex.: Conectivos de oposição e concessão"></div>
    <p class="ajuda">O aluno recebe um aviso para confirmar a presença.</p>
    <div class="acoes"><button type="button" class="btn btn-claro falta">Marcar falta</button><button class="btn" type="submit">Aula dada</button></div></form>`);
  const f = $("form", m.el);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    await comCarregando(f.querySelector("[type=submit]"), async () => {
      await ctx.api.atualizar("aulas", aula.id, { status: "dada", assunto: f.assunto.value.trim() || aula.assunto || null });
      m.fechar(); toast("Aula marcada como dada. O aluno foi avisado para confirmar."); ctx.recarregar();
    });
  });
  $(".falta", m.el).onclick = async () => {
    await ctx.api.atualizar("aulas", aula.id, { status: "falta", assunto: f.assunto.value.trim() || aula.assunto || null });
    m.fechar(); toast("Falta registrada."); ctx.recarregar();
  };
}

function acoesAula(ctx, aula, porId, alunos) {
  if (!aula) return;
  const al = porId[aula.aluno_id];
  const m = modal("Aula", `
    <p style="margin-top:0"><strong>${esc(al?.nome || "")}</strong><br>${fmtDataLonga(aula.data_hora)} às ${fmtHoraCurta(aula.data_hora)} · ${aula.tipo === "mensal" ? "Aula mensal" : "Aula semanal"}</p>
    <p>${seloAula(aula.status)}${aula.assunto ? ` · ${esc(aula.assunto)}` : ""}</p>
    <div class="acoes" style="justify-content:flex-start">
      ${aulaFutura(aula) ? `<button class="btn dada">Marcar aula dada</button>` : ""}
      <button class="btn btn-borda editar">Remarcar / editar</button>
      ${al?.link_aula && aulaFutura(aula) ? `<a class="btn btn-claro" href="${esc(al.link_aula)}" target="_blank" rel="noopener">Entrar na aula</a>` : ""}
    </div>`);
  $(".dada", m.el)?.addEventListener("click", () => { m.fechar(); marcarDada(ctx, aula, porId); });
  $(".editar", m.el).addEventListener("click", () => { m.fechar(); formAula(ctx, aula, alunos); });
}

function formAula(ctx, aula, alunos) {
  const status = ["agendada", "remarcada", "dada", "confirmada", "falta", "cancelada"];
  const m = modal(aula ? "Remarcar ou editar aula" : "Nova aula", `<form novalidate>
    <div class="campo"><label for="aluno">Aluno</label><select id="aluno" name="aluno_id" ${aula ? "disabled" : ""}>${alunos.map((a) => `<option value="${a.id}" ${aula?.aluno_id === a.id ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}</select></div>
    <div class="grade-3">
      <div class="campo"><label for="data">Data</label><input id="data" name="data" type="date" required value="${aula ? dataInput(aula.data_hora) : ""}"></div>
      <div class="campo"><label for="hora">Horário</label><input id="hora" name="hora" type="time" required value="${aula ? horaInput(aula.data_hora) : ""}"></div>
      <div class="campo"><label for="tipo">Tipo</label><select id="tipo" name="tipo"><option value="semanal">Semanal</option><option value="mensal" ${aula?.tipo === "mensal" ? "selected" : ""}>Mensal</option></select></div>
    </div>
    <div class="campo"><label for="assunto">Assunto</label><input id="assunto" name="assunto" value="${esc(aula?.assunto || "")}"></div>
    ${aula ? `<div class="campo"><label for="status">Situação</label><select id="status" name="status">${status.map((s) => `<option value="${s}" ${aula.status === s ? "selected" : ""}>${STATUS_AULA[s][0]}</option>`).join("")}</select>
      <p class="ajuda">Se você mudar a data ou o horário, a aula fica como “Remarcada” e o aluno é avisado.</p></div>` : ""}
    <div class="acoes">${aula ? `<button type="button" class="btn btn-perigo apagar">Excluir</button>` : ""}<button class="btn" type="submit">Salvar</button></div></form>`);
  const f = $("form", m.el);
  if (!aula) {
    f.aluno_id.addEventListener("change", () => { const a = alunos.find((x) => x.id === f.aluno_id.value); if (a?.horario) f.hora.value = a.horario.slice(0, 5); f.tipo.value = a?.plano === "pacote" ? "mensal" : "semanal"; });
    f.aluno_id.dispatchEvent(new Event("change"));
  } else {
    const marcarRemarcada = () => {
      const mudou = f.data.value !== dataInput(aula.data_hora) || f.hora.value !== horaInput(aula.data_hora);
      if (mudou && aulaFutura(aula)) f.status.value = "remarcada";
    };
    f.data.addEventListener("change", marcarRemarcada); f.hora.addEventListener("change", marcarRemarcada);
  }
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!f.data.value || !f.hora.value) { toast("Informe a data e o horário.", "erro"); return; }
    await comCarregando(f.querySelector("[type=submit]"), async () => {
      const campos = { data_hora: paraISO(f.data.value, f.hora.value), tipo: f.tipo.value, assunto: f.assunto.value.trim() || null };
      if (aula) await ctx.api.atualizar("aulas", aula.id, { ...campos, status: f.status.value });
      else await ctx.api.inserir("aulas", { ...campos, aluno_id: f.aluno_id.value });
      m.fechar(); toast(aula && f.status.value === "remarcada" ? "Aula remarcada! O aluno foi avisado." : "Aula salva!"); ctx.recarregar();
    });
  });
  $(".apagar", m.el)?.addEventListener("click", async () => {
    m.fechar();
    if (await confirmar("Excluir esta aula?", "Excluir")) { await ctx.api.excluir("aulas", aula.id); toast("Aula excluída."); ctx.recarregar(); }
  });
}

function listaAulas(aulas, porId, mostrarAluno = true) {
  if (!aulas.length) return vazio("Nenhuma aula aqui.", "📅");
  return aulas.map((a) => `<div class="linha-item">
    <div><div class="titulo">${mostrarAluno ? esc(porId[a.aluno_id]?.nome || "Aluno") + " · " : ""}${fmtDataLonga(a.data_hora)}, ${fmtHoraCurta(a.data_hora)}</div>
      <div class="suave">${a.tipo === "mensal" ? "Aula mensal" : "Aula semanal"}${a.assunto ? " · " + esc(a.assunto) : ""}</div></div>
    <div class="lado">${seloAula(a.status)}
      ${aulaFutura(a) ? `<button class="btn btn-p dada" data-id="${a.id}">Marcar aula dada</button>` : ""}
      <button class="btn btn-p btn-borda editar" data-id="${a.id}">Editar</button></div></div>`).join("");
}
function ligarAulas(ctx, box, aulas, porId, alunos) {
  $$(".dada", box).forEach((b) => (b.onclick = () => marcarDada(ctx, aulas.find((a) => String(a.id) === b.dataset.id), porId)));
  $$(".editar", box).forEach((b) => (b.onclick = () => formAula(ctx, aulas.find((a) => String(a.id) === b.dataset.id), alunos)));
  $$(".agenda .aula", box).forEach((b) => (b.onclick = () => acoesAula(ctx, aulas.find((a) => String(a.id) === b.dataset.id), porId, alunos)));
}

export async function agenda(ctx, el) {
  const { api } = ctx;
  const { alunos, aulas, porId } = await carregarTudo(api);
  const desloc = Number(parametros().get("s") || 0);
  const ini = inicioSemana(desloc), fim = new Date(ini.getTime() + 6 * 864e5);
  const agora = Date.now();
  const semRegistro = aulas.filter((a) => aulaFutura(a) && new Date(a.data_hora).getTime() < agora - 3600e3).reverse();
  const aguardando = aulas.filter((a) => a.status === "dada").reverse();
  el.innerHTML = `
    <div class="cab-pagina">
      <div class="saudacao"><div class="mao">Organize a semana</div><h1>Agenda semanal</h1></div>
      <div class="acoes" style="margin:0"><button class="btn btn-borda gerar">Gerar agenda de todos</button><button class="btn btn-laranja nova">+ Nova aula</button></div>
    </div>
    <section class="cartao">
      <div class="cartao-cab">
        <h2>${fmtData(ini.toISOString(), false)} a ${fmtData(fim.toISOString(), false)}</h2>
        <div class="semana-nav"><a class="btn btn-p btn-claro" href="#/agenda?s=${desloc - 1}">‹ Anterior</a>${desloc ? `<a class="btn btn-p btn-claro" href="#/agenda">Esta semana</a>` : ""}<a class="btn btn-p btn-claro" href="#/agenda?s=${desloc + 1}">Próxima ›</a></div>
      </div>
      ${legenda()}
      ${htmlAgenda(aulas, porId, desloc)}
      <div class="nota-agenda">Toque numa aula para marcar como dada, remarcar ou editar. Alunos do <strong>pacote de correção</strong> aparecem só na 4ª semana do mês, na aula mensal de redação.</div>
    </section>
    <section class="cartao" style="gap:4px"><h2 style="margin-bottom:6px">Aguardando confirmação do aluno (${aguardando.length})</h2>${listaAulas(aguardando, porId)}</section>
    <section class="cartao" style="gap:4px"><h2 style="margin-bottom:6px">Aulas que já passaram sem registro (${semRegistro.length})</h2>${listaAulas(semRegistro, porId)}</section>`;
  ligarAulas(ctx, el, aulas, porId, alunos);
  $(".nova", el).onclick = () => alunos.length ? formAula(ctx, null, alunos.filter((a) => a.ativo)) : toast("Cadastre um aluno primeiro.");
  $(".gerar", el).addEventListener("click", (e) => comCarregando(e.currentTarget, async () => {
    let n = 0;
    for (const a of alunos.filter((x) => x.ativo)) n += (await api.rpc("gerar_aulas", { p_aluno: a.id, p_semanas: 6 })) || 0;
    toast(n ? `${n} aula(s) adicionada(s).` : "A agenda já está completa."); ctx.recarregar();
  }));
  return "Agenda semanal";
}

/* ============================== RELATÓRIO ============================== */
export async function relatorio(ctx, el) {
  const { api } = ctx;
  const { alunos, redacoes, aulas, porId } = await carregarTudo(api);
  const hoje = new Date();
  const [ano, mes] = (parametros().get("mes") || `${hoje.getFullYear()}-${hoje.getMonth()}`).split("-").map(Number);
  const n = numerosMes(aulas, redacoes, ano, mes);
  const porAluno = alunos.map((a) => {
    const x = n.aulas.filter((y) => y.aluno_id === a.id);
    const c = n.corrigidas.filter((r) => r.aluno_id === a.id);
    return { a, dadas: x.filter((y) => y.status === "dada" || y.status === "confirmada").length, conf: x.filter((y) => y.status === "confirmada").length,
      faltas: x.filter((y) => y.status === "falta").length, rem: x.filter((y) => y.status === "remarcada").length, corr: c.length,
      media: c.length ? Math.round(c.reduce((s, r) => s + r.nota, 0) / c.length) : null };
  }).filter((l) => l.a.ativo || l.dadas || l.corr);
  el.innerHTML = `
    <div class="imprimir" style="display:flex;flex-direction:column;gap:24px">
      ${htmlRelatorio(n, ano, mes, true)}
      <section class="cartao">
        <h2>Por aluno</h2>
        ${porAluno.length ? `<div class="tabela-wrap"><table class="tabela" style="min-width:720px"><thead><tr><th>Aluno</th><th>Plano</th><th>Aulas dadas</th><th>Confirmadas</th><th>Faltas</th><th>Remarcações</th><th>Redações corrigidas</th><th>Média do mês</th></tr></thead>
          <tbody>${porAluno.map((l) => `<tr><td>${esc(l.a.nome)}</td><td>${seloPlanoTabela(l.a.plano)}</td><td>${l.dadas}</td><td>${l.conf}</td><td>${l.faltas}</td><td>${l.rem}</td><td>${l.corr}</td><td><span class="nota-forte">${l.media ?? "—"}</span></td></tr>`).join("")}</tbody></table></div>`
          : vazio("Nenhum dado neste mês.", "📊")}
      </section>
    </div>`;
  $(".mes", el).addEventListener("change", (e) => { location.hash = `#/relatorio?mes=${e.target.value}`; });
  ligarRelatorio(el, n, porId, ano, mes);
  return "Relatório mensal";
}

/* ================================ ALUNOS ================================ */
let buscaAlunos = "";
export async function alunos(ctx, el) {
  const { api } = ctx;
  const { alunos: lista, redacoes } = await carregarTudo(api);
  const linhas = linhasAlunos(lista, redacoes);
  el.innerHTML = `
    <div class="cab-pagina">
      <div class="saudacao"><div class="mao">Rumo aos 900+</div><h1>Alunos</h1></div>
      <button class="btn btn-laranja novo">+ Novo aluno</button>
    </div>
    <section class="cartao">
      <div class="barra-ferramentas">
        <input type="search" class="busca" placeholder="Buscar aluno pelo nome ou e-mail" value="${esc(buscaAlunos)}" aria-label="Buscar aluno">
        <select class="ordem" aria-label="Ordenar alunos">
          <option value="nome:1">Nome (A–Z)</option>
          <option value="nota:0">Última nota (maior primeiro)</option><option value="nota:1">Última nota (menor primeiro)</option>
          <option value="variacao:0">Variação (maior primeiro)</option><option value="variacao:1">Variação (menor primeiro)</option>
          <option value="evolucao:0">Evolução (maior primeiro)</option><option value="evolucao:1">Evolução (menor primeiro)</option>
        </select>
      </div>
      <div class="tabela-alunos"></div>
    </section>`;
  const sel = $(".ordem", el), box = $(".tabela-alunos", el);
  const sincronizar = () => { sel.value = `${ordemAlunos.campo}:${ordemAlunos.asc ? 1 : 0}`; if (!sel.value) sel.value = "nome:1"; };
  const desenhar = () => desenharTabelaAlunos(box, linhas, buscaAlunos, sincronizar);
  sincronizar();
  $(".busca", el).addEventListener("input", (e) => { buscaAlunos = e.target.value; desenhar(); });
  sel.addEventListener("change", () => { const [c, a] = sel.value.split(":"); ordemAlunos = { campo: c, asc: a === "1" }; localStorage.setItem("hf-ordem-alunos", JSON.stringify(ordemAlunos)); desenhar(); });
  $(".novo", el).addEventListener("click", () => formAluno(ctx));
  desenhar();
  return "Alunos";
}

function camposAluno(a = {}) {
  return `
    <div class="campo"><label for="nome">Nome completo</label><input id="nome" name="nome" required value="${esc(a.nome || "")}"></div>
    <div class="campo"><label for="plano">Plano</label><select id="plano" name="plano">
      <option value="semanal" ${a.plano !== "pacote" ? "selected" : ""}>Tutoria semanal (aula de 1h toda semana + tema semanal)</option>
      <option value="pacote" ${a.plano === "pacote" ? "selected" : ""}>Pacote de correção (correções + 1 aula mensal na 4ª semana)</option></select></div>
    <div class="grade-2">
      <div class="campo"><label for="dia_semana">Dia da aula</label><select id="dia_semana" name="dia_semana"><option value="">A definir</option>
        ${DIAS.map((d, i) => `<option value="${i}" ${a.dia_semana === i ? "selected" : ""}>${d}</option>`).join("")}</select></div>
      <div class="campo"><label for="horario">Horário</label><input id="horario" name="horario" type="time" value="${esc((a.horario || "").slice(0, 5))}"></div>
    </div>
    <p class="ajuda dica-plano" style="margin-top:-.4rem"></p>
    <div class="campo"><label for="link_aula">Link da aula (Google Meet ou Zoom)</label><input id="link_aula" name="link_aula" type="url" placeholder="https://meet.google.com/..." value="${esc(a.link_aula || "")}"></div>
    <div class="grade-2">
      <div class="campo"><label for="telefone">WhatsApp (opcional)</label><input id="telefone" name="telefone" value="${esc(a.telefone || "")}"></div>
      <div class="campo"><label for="observacoes">Observações (só você vê)</label><input id="observacoes" name="observacoes" value="${esc(a.observacoes || "")}"></div>
    </div>`;
}
function ligarDicaPlano(f) {
  const dica = () => { $(".dica-plano", f).textContent = f.plano.value === "pacote" ? "No Pacote de correção, a aula mensal acontece na 4ª semana do mês, neste dia da semana e horário." : "A aula semanal acontece toda semana neste dia e horário."; };
  f.plano.addEventListener("change", dica); dica();
}
const senhaSugerida = () => "Red" + Math.random().toString().slice(2, 6) + "!" + "abcdefghjkmnpqrstuvwxyz"[Math.floor(Math.random() * 23)];

function formAluno(ctx) {
  const m = modal("Novo aluno", `
    <form id="form-aluno" novalidate>
      ${camposAluno()}
      <h3 style="margin:.6rem 0">Login do aluno</h3>
      <div class="grade-2">
        <div class="campo"><label for="email">E-mail</label><input id="email" name="email" type="email" required></div>
        <div class="campo"><label for="senha">Senha inicial</label><input id="senha" name="senha" value="${senhaSugerida()}" required minlength="6"></div>
      </div>
      <div class="erro-form" hidden></div>
      <div class="acoes"><button type="button" class="btn btn-claro cancelar">Cancelar</button><button class="btn" type="submit">Cadastrar e criar login</button></div>
    </form>`, { largo: true });
  const f = $("form", m.el), erro = $(".erro-form", m.el);
  ligarDicaPlano(f);
  $(".cancelar", m.el).onclick = m.fechar;
  f.addEventListener("submit", async (e) => {
    e.preventDefault(); erro.hidden = true;
    const d = formDados(f);
    if (!d.nome || !d.email) { erro.textContent = "Preencha o nome e o e-mail do aluno."; erro.hidden = false; return; }
    if (!d.senha || d.senha.length < 6) { erro.textContent = "A senha precisa ter pelo menos 6 caracteres."; erro.hidden = false; return; }
    const btn = f.querySelector("[type=submit]");
    btn.disabled = true; btn.textContent = "Criando login…";
    try {
      const r = await ctx.api.funcao("gerenciar-alunos", { acao: "criar", ...d, email: d.email.toLowerCase(), dia_semana: d.dia_semana === null ? null : Number(d.dia_semana) });
      const link = location.origin + location.pathname;
      const msg = `Oi, ${primeiroNome(d.nome)}! Sua sala da Tutoria de Redação está pronta 🚀\n\nAcesse: ${link}\nE-mail: ${d.email.toLowerCase()}\nSenha: ${d.senha}\n\nDica: adicione a plataforma à tela inicial do celular para receber os avisos.`;
      m.el.querySelector(".modal-corpo").innerHTML = `<p style="margin-top:0"><strong>${esc(d.nome)}</strong> foi cadastrado(a) e o login já funciona.</p>
        <p>Envie estes dados para o aluno:</p><textarea readonly style="min-height:170px">${esc(msg)}</textarea>
        <div class="acoes"><button class="btn btn-claro copiar">Copiar mensagem</button><a class="btn" href="#/aluno/${r.id}">Abrir sala do aluno</a></div>`;
      $(".copiar", m.el).onclick = () => navigator.clipboard.writeText(msg).then(() => toast("Mensagem copiada!"));
      $("a.btn", m.el).addEventListener("click", m.fechar);
      ctx.recarregar();
    } catch (x) { erro.textContent = x.message; erro.hidden = false; btn.disabled = false; btn.textContent = "Cadastrar e criar login"; }
  });
}

/* ============================ SALA DO ALUNO (visão da professora) ============================ */
export async function alunoDetalhe(ctx, el, id) {
  const { api } = ctx;
  const a = await api.obter("perfis", id);
  if (!a) { el.innerHTML = `<section class="cartao">${vazio("Aluno não encontrado.", "🔎")}<a class="btn" href="#/alunos">Voltar</a></section>`; return "Aluno"; }
  const [redacoes, aulas] = await Promise.all([
    api.listar("redacoes", { filtros: { aluno_id: id }, ordem: "enviada_em", asc: false }),
    api.listar("aulas", { filtros: { aluno_id: id }, ordem: "data_hora", asc: false }),
  ]);
  const prox = proximaAula(a, aulas);
  const aba = parametros().get("aba") || "evolucao";
  el.innerHTML = `
    <a href="#/alunos" style="font-size:14px">‹ Voltar para alunos</a>
    <section class="cartao cab-aluno" style="flex-direction:row;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between">
      <div style="display:flex;gap:14px;align-items:center">
        <span class="avatar" style="width:60px;height:60px;font-size:18px">${esc(iniciais(a.nome))}</span>
        <div><h1>${esc(a.nome)}</h1>
          <div style="font-size:14px">${a.plano ? NOME_PLANO[a.plano] : ""} · ${esc(horarioTexto(a))}${a.ativo ? "" : " · <strong>acesso pausado</strong>"}</div>
          <div class="suave">${esc(a.email || "")}${prox ? ` · Próxima aula: ${fmtData(prox.data, false)}, ${fmtHoraCurta(prox.data)}` : ""}</div></div>
      </div>
      ${a.link_aula ? `<a class="btn btn-laranja" href="${esc(a.link_aula)}" target="_blank" rel="noopener">Entrar na aula</a>` : ""}
    </section>
    <div class="abas" role="tablist">
      ${[["evolucao", "Planilha de evolução"], ["redacoes", `Redações (${redacoes.length})`], ["aulas", "Aulas"], ["dados", "Dados e acesso"]]
        .map(([k, t]) => `<button role="tab" data-aba="${k}" class="${aba === k ? "ativo" : ""}" aria-selected="${aba === k}">${t}</button>`).join("")}
    </div>
    <div class="aba-conteudo" style="display:flex;flex-direction:column;gap:24px"></div>`;
  $$(".abas button", el).forEach((b) => b.addEventListener("click", () => { history.replaceState(null, "", `#/aluno/${id}?aba=${b.dataset.aba}`); ctx.recarregar(); }));
  const box = $(".aba-conteudo", el);
  if (aba === "evolucao") { box.innerHTML = `<div class="bloco-evolucao imprimir"></div>`; blocoEvolucao($(".bloco-evolucao", box), redacoes, a, ctx); }
  if (aba === "redacoes") box.innerHTML = `<section class="cartao">${tabelaRedacoes(redacoes, { [a.id]: a }, false)}</section>`;
  if (aba === "aulas") {
    box.innerHTML = `<section class="cartao" style="gap:4px"><div class="cartao-cab" style="margin-bottom:6px"><h2>${a.plano === "pacote" ? "Aula mensal" : "Aulas"}</h2><div class="acoes" style="margin:0">
      <button class="btn btn-p btn-borda gerar">Gerar próximas aulas</button><button class="btn btn-p nova">+ Nova aula</button></div></div>
      ${listaAulas(aulas, { [a.id]: a }, false)}</section>`;
    ligarAulas(ctx, box, aulas, { [a.id]: a }, [a]);
    $(".gerar", box).addEventListener("click", (e) => comCarregando(e.currentTarget, async () => {
      const n = await api.rpc("gerar_aulas", { p_aluno: a.id, p_semanas: 6 });
      toast(n ? `${n} aula(s) adicionada(s) à agenda.` : (a.dia_semana == null || !a.horario ? "Defina o dia e o horário do aluno na aba Dados e acesso." : "A agenda já está completa."));
      ctx.recarregar();
    }));
    $(".nova", box).addEventListener("click", () => formAula(ctx, null, [a]));
  }
  if (aba === "dados") dadosAluno(ctx, box, a);
  return a.nome;
}

function dadosAluno(ctx, box, a) {
  box.innerHTML = `<section class="cartao"><h2>Dados do aluno</h2><form id="form-dados" novalidate>${camposAluno(a)}
      <label class="check"><input type="checkbox" name="ativo" ${a.ativo ? "checked" : ""}> Acesso ativo (desmarque para pausar o acesso do aluno)</label>
      <div class="erro-form" hidden style="margin-top:1rem"></div>
      <div class="acoes"><button class="btn" type="submit">Salvar alterações</button></div></form></section>
    <section class="cartao"><h2>Login</h2><p style="margin:0">E-mail de acesso: <strong>${esc(a.email || "")}</strong></p>
      <div class="acoes" style="justify-content:flex-start"><button class="btn btn-borda senha">Definir nova senha</button><button class="btn btn-borda email">Trocar e-mail</button><button class="btn btn-perigo excluir">Excluir aluno</button></div></section>`;
  const f = $("#form-dados", box);
  ligarDicaPlano(f);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = formDados(f);
    if (!d.nome) { toast("Preencha o nome.", "erro"); return; }
    await comCarregando(f.querySelector("[type=submit]"), async () => {
      const mudouAgenda = String(d.dia_semana ?? "") !== String(a.dia_semana ?? "") || (d.horario || "") !== (a.horario || "").slice(0, 5) || d.plano !== a.plano;
      await ctx.api.atualizar("perfis", a.id, { ...d, dia_semana: d.dia_semana === null ? null : Number(d.dia_semana) });
      if (mudouAgenda) {
        const futuras = (await ctx.api.listar("aulas", { filtros: { aluno_id: a.id } })).filter((x) => aulaFutura(x) && new Date(x.data_hora) > new Date());
        if (futuras.length && await confirmar("O horário mudou. Quer substituir as próximas aulas pelo novo horário?", "Substituir")) {
          for (const x of futuras) await ctx.api.excluir("aulas", x.id);
        }
        await ctx.api.rpc("gerar_aulas", { p_aluno: a.id, p_semanas: 6 });
      }
      toast("Dados salvos!"); ctx.recarregar();
    });
  });
  $(".senha", box).onclick = () => {
    const m = modal("Definir nova senha", `<form><div class="campo"><label for="ns">Nova senha para ${esc(a.nome)}</label><input id="ns" value="${senhaSugerida()}" minlength="6"></div>
      <div class="acoes"><button class="btn" type="submit">Salvar senha</button></div></form>`);
    $("form", m.el).addEventListener("submit", async (e) => {
      e.preventDefault();
      await comCarregando($("[type=submit]", m.el), async () => {
        const s = $("#ns", m.el).value.trim();
        await ctx.api.funcao("gerenciar-alunos", { acao: "senha", id: a.id, senha: s });
        m.fechar(); toast(`Senha alterada. Envie a nova senha para ${primeiroNome(a.nome)}: ${s}`);
      });
    });
  };
  $(".email", box).onclick = () => {
    const m = modal("Trocar e-mail", `<form><div class="campo"><label for="ne">Novo e-mail</label><input id="ne" type="email" value="${esc(a.email || "")}"></div>
      <div class="acoes"><button class="btn" type="submit">Salvar e-mail</button></div></form>`);
    $("form", m.el).addEventListener("submit", async (e) => {
      e.preventDefault();
      await comCarregando($("[type=submit]", m.el), async () => {
        await ctx.api.funcao("gerenciar-alunos", { acao: "email", id: a.id, email: $("#ne", m.el).value.trim().toLowerCase() });
        m.fechar(); toast("E-mail alterado!"); ctx.recarregar();
      });
    });
  };
  $(".excluir", box).onclick = async () => {
    if (!await confirmar(`Excluir ${a.nome}? Isso apaga o login, as redações, as notas e as aulas deste aluno. Não dá para desfazer. Se quiser só bloquear o acesso, desmarque "Acesso ativo".`, "Excluir definitivamente")) return;
    try { await ctx.api.funcao("gerenciar-alunos", { acao: "excluir", id: a.id }); toast("Aluno excluído."); location.hash = "#/alunos"; }
    catch (e) { toast(e.message, "erro"); }
  };
}

/* ============================== REDAÇÕES ============================== */
function tabelaRedacoes(lista, porId, mostrarAluno = true) {
  if (!lista.length) return vazio("Nenhuma redação aqui.", "📝");
  const est = {};
  Object.keys(porId).forEach((id) => { estatisticas(lista.filter((r) => r.aluno_id === id)).lista.forEach((r) => (est[r.id] = r)); });
  return `<div class="tabela-wrap"><table class="tabela" style="min-width:680px"><thead><tr>${mostrarAluno ? "<th>Aluno</th>" : ""}<th>Tema</th><th>Enviada</th><th>Situação</th><th>Nota</th><th>Variação</th><th></th></tr></thead><tbody>
    ${lista.map((r) => `<tr>
      ${mostrarAluno ? `<td><a class="aluno-nome" href="#/aluno/${r.aluno_id}">${avatar(porId[r.aluno_id])}${esc(porId[r.aluno_id]?.nome || "")}</a></td>` : ""}
      <td>${esc(r.tema_titulo)}</td><td>${fmtData(r.enviada_em, false)}</td><td>${seloRedacao(r.status)}</td>
      <td>${r.nota != null ? `<span class="nota-forte">${r.nota}</span>` : "—"}</td><td>${est[r.id] ? variacao(est[r.id].dif) : ""}</td>
      <td><a style="font-weight:600" href="#/corrigir/${r.id}">${r.status === "enviada" ? "Corrigir" : "Ver correção"}</a></td></tr>`).join("")}
  </tbody></table></div>`;
}

export async function redacoes(ctx, el) {
  const { api } = ctx;
  const { alunos, redacoes: todas, porId } = await carregarTudo(api);
  const q = parametros();
  const filtro = q.get("f") || "pendentes", alunoF = q.get("aluno") || "";
  const base = todas.filter((r) => !alunoF || r.aluno_id === alunoF);
  const pend = base.filter((r) => r.status === "enviada").sort((a, b) => (a.enviada_em > b.enviada_em ? 1 : -1));
  const corr = base.filter((r) => r.status === "corrigida").sort((a, b) => (a.corrigida_em < b.corrigida_em ? 1 : -1));
  const lista = filtro === "pendentes" ? pend : filtro === "corrigidas" ? corr : [...base].sort((a, b) => (a.enviada_em < b.enviada_em ? 1 : -1));
  el.innerHTML = `
    <div class="cab-pagina">
      <div class="saudacao"><div class="mao">Uma de cada vez</div><h1>Redações para corrigir</h1></div>
      <select class="filtro-aluno" style="width:auto" aria-label="Filtrar por aluno"><option value="">Todos os alunos</option>${alunos.map((a) => `<option value="${a.id}" ${a.id === alunoF ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}</select>
    </div>
    <section class="cartao">
      <div class="abas">${[["pendentes", `Aguardando correção (${pend.length})`], ["corrigidas", `Corrigidas (${corr.length})`], ["todas", "Todas"]]
        .map(([k, t]) => `<button data-f="${k}" class="${filtro === k ? "ativo" : ""}">${t}</button>`).join("")}</div>
      ${tabelaRedacoes(lista, porId)}
    </section>`;
  const ir = (f, a) => { location.hash = `#/redacoes?f=${f}${a ? `&aluno=${a}` : ""}`; };
  $$(".abas button", el).forEach((b) => b.addEventListener("click", () => ir(b.dataset.f, alunoF)));
  $(".filtro-aluno", el).addEventListener("change", (e) => ir(filtro, e.target.value));
  return "Redações para corrigir";
}

/* ============================== CORREÇÃO ============================== */
export async function corrigir(ctx, el, id) {
  const { api } = ctx;
  const r = await api.obter("redacoes", id);
  if (!r) { el.innerHTML = `<section class="cartao">${vazio("Redação não encontrada.", "🔎")}</section>`; return "Correção"; }
  const [aluno, doAluno] = await Promise.all([api.obter("perfis", r.aluno_id), api.listar("redacoes", { filtros: { aluno_id: r.aluno_id }, ordem: "enviada_em" })]);
  const anterior = doAluno.filter((x) => x.status === "corrigida" && x.id !== r.id && x.enviada_em < r.enviada_em).pop();
  const jaCorrigida = r.status === "corrigida";
  const enviada = new Date(r.enviada_em);
  const notas = [0, 40, 80, 120, 160, 200];
  const sel = (n, v) => `<div><label for="c${n}">C${n}</label><select id="c${n}" name="c${n}"><option value="">—</option>${notas.map((x) => `<option ${v === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>`;
  const iconeArq = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8A3FD1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><path d="M14 2v6h6"></path></svg>`;

  el.innerHTML = `
    <a href="#/redacoes" style="font-size:14px">‹ Voltar para redações para corrigir</a>
    <section class="cartao" style="flex-direction:row;flex-wrap:wrap;gap:16px;justify-content:space-between;align-items:center">
      <div style="display:flex;flex-direction:column;gap:4px">
        <h1 style="font-size:26px">${esc(aluno?.nome || "Aluno")}</h1>
        <div style="font-size:14px">${aluno?.plano ? NOME_PLANO[aluno.plano] + " · " : ""}Tema: ${esc(r.tema_titulo)}</div>
        <div class="suave">Enviada em ${fmtData(r.enviada_em, false)} às ${fmtHoraCurta(r.enviada_em)}${r.tempo || r.emocao ? ` · ${[r.tempo && "Tempo: " + esc(r.tempo), r.emocao && "Emoção do dia: " + esc(r.emocao)].filter(Boolean).join(" · ")}` : ""}</div>
      </div>
      <span class="selo-status">${seloRedacao(r.status)}</span>
    </section>

    <section class="cartao">
      <div class="cartao-cab"><h2>1. Redação enviada pelo aluno</h2>${r.arquivo_path ? `<button class="btn btn-p baixar-tudo">Baixar</button>` : ""}</div>
      ${r.arquivo_path ? `<div class="previas"><div class="previa"><div class="imagem"><span class="girando" style="color:var(--roxo)"></span></div>
        <div class="rodape"><span>${esc(nomeArquivo(r.arquivo_path))}</span><a href="#" class="abrir" style="font-weight:600">Abrir em nova aba</a></div></div></div>`
        : vazio("O aluno não anexou arquivo.", "📄")}
    </section>

    <form class="cartao" id="form-correcao" data-sem-atualizar novalidate>
      <h2>2. Sua correção</h2>
      <div class="anexo-zona">
        <div class="anexo-info"></div>
        <label class="btn btn-borda btn-p anexo-botao" for="arquivo"></label>
        <input id="arquivo" name="arquivo" type="file" accept="image/*,application/pdf">
      </div>
      <div>
        <label>Notas por competência (opcional)</label>
        <div class="comp-grade">${[1, 2, 3, 4, 5].map((n) => sel(n, r["c" + n])).join("")}</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:16px">
        <div class="campo" style="flex:0 1 180px;margin:0"><label for="nota">Nota (0 a 1000)</label><input id="nota" name="nota" type="number" min="0" max="1000" step="20" inputmode="numeric" value="${r.nota ?? ""}" style="font-size:16px;font-weight:600;color:var(--roxo-escuro)"></div>
        <div class="campo" style="flex:1 1 320px;margin:0"><label for="comentario">Comentário para o aluno (opcional)</label><textarea id="comentario" name="comentario" rows="3" placeholder="Pontos fortes, o que melhorar e a dica da semana…">${esc(r.comentario || "")}</textarea></div>
      </div>
      <div class="comparacao" aria-live="polite"></div>
      <div class="erro-form" hidden></div>
    </form>

    <div class="rodape-correcao" style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:flex-end">
      <span class="suave aviso-anexo"></span>
      <button type="button" class="btn devolver" style="font-size:16px;padding:16px 30px">${jaCorrigida ? "Salvar alterações" : "Devolver ao aluno"}</button>
    </div>
    <div class="resultado"></div>`;

  // Prévia da redação do aluno
  if (r.arquivo_path) {
    const area = $(".previa .imagem", el);
    api.urlArquivo("redacoes", r.arquivo_path).then((url) => {
      area.innerHTML = ehPdf(r.arquivo_path) || ehPdf(url) ? `<iframe src="${esc(url)}" title="Redação do aluno"></iframe>` : `<img src="${esc(url)}" alt="Redação de ${esc(aluno?.nome || "")}">`;
    }).catch(() => { area.textContent = "Não foi possível abrir o arquivo."; });
    $(".abrir", el).onclick = (e) => { e.preventDefault(); abrirArquivo(api, "redacoes", r.arquivo_path); };
    $(".baixar-tudo", el).onclick = () => abrirArquivo(api, "redacoes", r.arquivo_path, true);
  }

  const f = $("#form-correcao", el), comp = $(".comparacao", el), botao = $(".devolver", el);
  const temAnexo = () => !!(f.arquivo.files[0] || r.correcao_path);
  const atualizarAnexo = () => {
    const arq = f.arquivo.files[0];
    $(".anexo-info", el).innerHTML = arq ? `<div class="anexo-arquivo">${iconeArq}${esc(arq.name)}</div>`
      : r.correcao_path ? `<div class="anexo-arquivo">${iconeArq}${esc(nomeArquivo(r.correcao_path))}</div>`
      : `<div style="font-size:14px">Anexe a redação corrigida (PDF ou imagem).</div>`;
    $(".anexo-botao", el).textContent = temAnexo() ? "Trocar arquivo" : "Anexar correção";
    $(".aviso-anexo", el).textContent = temAnexo() ? "" : "Anexe a correção para poder devolver.";
    botao.disabled = !temAnexo();
  };
  const atualizarComparacao = () => {
    const n = f.nota.value === "" ? null : Number(f.nota.value);
    if (n == null) { comp.innerHTML = anterior ? `Redação anterior: ${anterior.nota} → Esta: …` : "Primeira redação corrigida deste aluno."; return; }
    comp.innerHTML = anterior ? `Redação anterior: ${anterior.nota} → Esta: ${n} (${variacao(n - anterior.nota)})` : `Esta: ${n} · primeira redação corrigida deste aluno`;
  };
  $$(".comp-grade select", el).forEach((s) => s.addEventListener("change", () => {
    const vals = [1, 2, 3, 4, 5].map((i) => f["c" + i].value);
    if (vals.every((v) => v !== "")) f.nota.value = vals.reduce((s, v) => s + Number(v), 0);
    atualizarComparacao();
  }));
  f.nota.addEventListener("input", atualizarComparacao);
  f.arquivo.addEventListener("change", atualizarAnexo);
  f.addEventListener("submit", (e) => { e.preventDefault(); botao.click(); });
  atualizarAnexo(); atualizarComparacao();

  botao.addEventListener("click", async () => {
    const erro = $(".erro-form", el); erro.hidden = true;
    if (!temAnexo()) return;
    const nota = f.nota.value === "" ? null : Number(f.nota.value);
    if (nota == null || nota < 0 || nota > 1000) { erro.textContent = "Informe a nota, de 0 a 1000."; erro.hidden = false; f.nota.focus(); return; }
    await comCarregando(botao, async () => {
      const campos = { nota, comentario: f.comentario.value.trim() || null, status: "corrigida" };
      for (let i = 1; i <= 5; i++) campos["c" + i] = f["c" + i].value === "" ? null : Number(f["c" + i].value);
      const arq = f.arquivo.files[0] && await reduzirFoto(f.arquivo.files[0]);
      if (arq) {
        const ext = (arq.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
        campos.correcao_path = await api.enviarArquivo("correcoes", `${r.aluno_id}/${r.id}-${Date.now()}.${ext}`, arq);
      }
      await api.atualizar("redacoes", r.id, campos);
      if (jaCorrigida) { toast("Alterações salvas!"); ctx.recarregar(); return; }
      const prox = (await api.listar("redacoes", { filtros: { status: "enviada" }, ordem: "enviada_em" }))[0];
      $(".rodape-correcao", el).remove();
      $(".selo-status", el).innerHTML = seloRedacao("corrigida");
      const nome = primeiroNome(aluno?.nome) || "O aluno";
      $(".resultado", el).innerHTML = `<section class="aviso-ok" style="display:flex;flex-direction:column;gap:4px">
          <div>Correção devolvida!</div>
          <div style="font-size:14px;font-weight:400">${esc(nome)} foi avisado(a), já pode baixar a correção na sala e a nota ${nota} entrou na planilha de evolução.</div>
        </section>
        <div class="acoes">${prox ? `<a class="btn" href="#/corrigir/${prox.id}">Próxima redação</a>` : ""}<a class="btn btn-borda" href="#/redacoes">Voltar para a lista</a></div>`;
      $(".resultado", el).scrollIntoView({ behavior: "smooth", block: "center" });
      atualizarContadores(api);
    });
  });
  return "Correção de redação";
}

/* ================================ TEMAS ================================ */
export async function temas(ctx, el) {
  const { api } = ctx;
  const [lista, { alunos, redacoes, porId }] = await Promise.all([api.listar("temas", { ordem: "criado_em", asc: false }), carregarTudo(api)]);
  el.innerHTML = `
    <div class="cab-pagina">
      <div class="saudacao"><div class="mao">Inspire a semana</div><h1>Temas da semana</h1></div>
      <button class="btn btn-laranja novo">+ Publicar tema</button>
    </div>
    <section class="cartao" style="gap:4px">
    ${lista.length ? lista.map((t, i) => {
      const env = redacoes.filter((r) => r.tema_id === t.id).length;
      return `<div class="linha-item">
        <div><div class="titulo">${esc(t.titulo)} ${i === 0 && t.publicado ? `<span class="selo-plano" style="margin:0 0 0 6px">Tema da semana</span>` : ""}${t.publicado ? "" : ` <span class="selo selo-cinza">Rascunho</span>`}</div>
          <div class="suave">Publicado em ${fmtData(t.criado_em, false)}${t.prazo ? ` · Prazo ${fmtData(t.prazo, false)}` : ""} · ${t.aluno_id ? "Só para " + esc(porId[t.aluno_id]?.nome || "um aluno") : "Para todos"} · ${env} redaç${env === 1 ? "ão" : "ões"}</div></div>
        <div class="lado"><button class="btn btn-p btn-borda editar" data-id="${t.id}">Editar</button><button class="btn btn-p btn-perigo apagar" data-id="${t.id}">Excluir</button></div>
      </div>`; }).join("") : vazio("Publique o primeiro tema da semana. Os alunos são avisados na hora!", "✨")}
    </section>`;
  $(".novo", el).onclick = () => formTema(ctx, null, alunos);
  $$(".editar", el).forEach((b) => (b.onclick = () => formTema(ctx, lista.find((t) => String(t.id) === b.dataset.id), alunos)));
  $$(".apagar", el).forEach((b) => (b.onclick = async () => {
    if (!await confirmar("Excluir este tema? As redações já enviadas continuam guardadas.", "Excluir")) return;
    await api.excluir("temas", Number(b.dataset.id)); toast("Tema excluído."); ctx.recarregar();
  }));
  return "Temas da semana";
}

function formTema(ctx, t, alunos) {
  const prazoPadrao = dataInput(new Date(Date.now() + 7 * 864e5).toISOString());
  const m = modal(t ? "Editar tema" : "Publicar tema da semana", `<form novalidate>
    <div class="campo"><label for="titulo">Tema</label><input id="titulo" name="titulo" required value="${esc(t?.titulo || "")}" placeholder="Ex.: Saúde mental dos jovens brasileiros"></div>
    <div class="campo"><label for="proposta">Proposta de redação</label><textarea id="proposta" name="proposta">${esc(t?.proposta || "A partir da leitura dos textos motivadores e com base nos conhecimentos construídos ao longo de sua formação, redija um texto dissertativo-argumentativo em modalidade escrita formal da língua portuguesa sobre o tema proposto, apresentando proposta de intervenção que respeite os direitos humanos.")}</textarea></div>
    <div class="campo"><label for="textos_motivadores">Textos motivadores</label><textarea id="textos_motivadores" name="textos_motivadores" style="min-height:160px" placeholder="TEXTO I&#10;...&#10;&#10;TEXTO II&#10;...">${esc(t?.textos_motivadores || "")}</textarea></div>
    <div class="grade-2">
      <div class="campo"><label for="prazo">Prazo de entrega</label><input id="prazo" name="prazo" type="date" value="${esc(t?.prazo || prazoPadrao)}"></div>
      <div class="campo"><label for="aluno_id">Para quem</label><select id="aluno_id" name="aluno_id"><option value="">Todos os alunos</option>
        ${alunos.filter((a) => a.ativo).map((a) => `<option value="${a.id}" ${t?.aluno_id === a.id ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}</select></div>
    </div>
    <label class="check"><input type="checkbox" name="publicado" ${t ? (t.publicado ? "checked" : "") : "checked"}> Publicar agora (os alunos recebem uma notificação)</label>
    <div class="acoes"><button type="button" class="btn btn-claro cancelar">Cancelar</button><button class="btn" type="submit">${t ? "Salvar" : "Publicar"}</button></div>
  </form>`, { largo: true });
  const f = $("form", m.el);
  $(".cancelar", m.el).onclick = m.fechar;
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = formDados(f);
    if (!d.titulo) { toast("Escreva o tema.", "erro"); return; }
    await comCarregando(f.querySelector("[type=submit]"), async () => {
      if (t) await ctx.api.atualizar("temas", t.id, d); else await ctx.api.inserir("temas", d);
      m.fechar(); toast(d.publicado ? "Tema publicado! Os alunos foram avisados." : "Tema salvo como rascunho."); ctx.recarregar();
    });
  });
}

/* ============================== MATERIAIS ============================== */
export async function materiais(ctx, el) {
  const { api } = ctx;
  const lista = await api.listar("materiais", { ordem: "criado_em", asc: false });
  const cats = [...new Set([...CONFIG.CATEGORIAS, ...lista.filter((m) => !m.cartilha).map((m) => m.categoria)])];
  el.innerHTML = `
    <div class="cab-pagina">
      <div class="saudacao"><div class="mao">Tudo num lugar só</div><h1>Materiais e cartilha</h1></div>
      <button class="btn btn-laranja novo">+ Adicionar material</button>
    </div>
    ${lista.length ? ["Cartilha", ...cats].map((c) => {
      const itens = c === "Cartilha" ? lista.filter((m) => m.cartilha) : lista.filter((m) => !m.cartilha && m.categoria === c);
      return itens.length ? `<section class="cartao" style="gap:4px"><h2 style="margin-bottom:6px">${c === "Cartilha" ? "Cartilha da tutoria" : esc(c)}</h2>${itens.map((m) => `
        <div class="linha-item"><div><div class="titulo">${esc(m.titulo)}</div><div class="suave">${esc(m.descricao || (m.link_url ? "Link" : "Arquivo"))}</div></div>
        <div class="lado"><button class="btn btn-p btn-borda abrir" data-id="${m.id}">Ver</button><button class="btn btn-p btn-perigo apagar" data-id="${m.id}" aria-label="Excluir ${esc(m.titulo)}">Excluir</button></div></div>`).join("")}</section>` : "";
    }).join("") : `<section class="cartao">${vazio("Adicione a cartilha e os materiais da tutoria.", "📚")}</section>`}`;
  $$(".abrir", el).forEach((b) => (b.onclick = () => { const m = lista.find((x) => String(x.id) === b.dataset.id); m.link_url ? window.open(m.link_url, "_blank", "noopener") : abrirArquivo(api, "materiais", m.arquivo_path); }));
  $$(".apagar", el).forEach((b) => (b.onclick = async () => {
    const m = lista.find((x) => String(x.id) === b.dataset.id);
    if (!await confirmar(`Excluir "${m.titulo}"?`, "Excluir")) return;
    if (m.arquivo_path) await api.excluirArquivo("materiais", m.arquivo_path);
    await api.excluir("materiais", m.id); toast("Material excluído."); ctx.recarregar();
  }));
  $(".novo", el).onclick = () => {
    const m = modal("Adicionar material", `<form novalidate>
      <div class="campo"><label for="titulo">Título</label><input id="titulo" name="titulo" required></div>
      <div class="campo"><label for="descricao">Descrição (opcional)</label><input id="descricao" name="descricao"></div>
      <div class="campo"><label for="categoria">Categoria</label><select id="categoria" name="categoria">${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></div>
      <label class="check" style="margin-bottom:1rem"><input type="checkbox" name="cartilha"> Este arquivo é a cartilha da tutoria</label>
      <div class="campo"><div class="anexo-zona"><span class="nome-arq" style="font-size:14px">Escolha um arquivo (PDF, imagem, Word…)</span><label class="btn btn-p btn-borda" for="arquivo">Escolher arquivo</label><input id="arquivo" name="arquivo" type="file"></div></div>
      <div class="campo"><label for="link_url">…ou cole um link (YouTube, Google Drive etc.)</label><input id="link_url" name="link_url" type="url" placeholder="https://"></div>
      <div class="acoes"><button class="btn" type="submit">Salvar</button></div></form>`);
    const f = $("form", m.el);
    f.arquivo.addEventListener("change", () => { if (f.arquivo.files[0]) { $(".nome-arq", m.el).textContent = f.arquivo.files[0].name; if (!f.titulo.value) f.titulo.value = f.arquivo.files[0].name.replace(/\.[^.]+$/, ""); } });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const d = formDados(f);
      if (!d.titulo) { toast("Escreva o título.", "erro"); return; }
      if (!d.arquivo && !d.link_url) { toast("Escolha um arquivo ou cole um link.", "erro"); return; }
      await comCarregando(f.querySelector("[type=submit]"), async () => {
        let caminho = null;
        if (d.arquivo) {
          const nome = d.arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9.]+/g, "-");
          caminho = await api.enviarArquivo("materiais", `${Date.now()}-${nome}`, d.arquivo);
        }
        if (d.cartilha) for (const c of lista.filter((x) => x.cartilha)) await api.atualizar("materiais", c.id, { cartilha: false });
        await api.inserir("materiais", { titulo: d.titulo, descricao: d.descricao, categoria: d.cartilha ? "Cartilha" : d.categoria, cartilha: d.cartilha, arquivo_path: caminho, link_url: d.link_url });
        m.fechar(); toast("Material adicionado!"); ctx.recarregar();
      });
    });
  };
  return "Materiais e cartilha";
}
