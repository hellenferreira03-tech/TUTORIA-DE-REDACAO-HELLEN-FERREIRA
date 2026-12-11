// Camada de dados: Supabase (modo real) ou dados de exemplo (modo demonstração).
import { CONFIG, MODO_DEMO } from "./config.js";
import { criarDadosDemo } from "./demo.js";

let api;

/* ===================================================================
   MODO REAL (Supabase)
   =================================================================== */
async function criarApiSupabase() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  const erro = (e) => { if (e) throw new Error(traduzirErro(e.message)); };
  let canal = null;

  return {
    demo: false,
    async usuarioAtual() {
      const { data } = await sb.auth.getSession();
      return data.session?.user || null;
    },
    async entrar(email, senha) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
      erro(error); return data.user;
    },
    async sair() { await sb.auth.signOut(); },
    async recuperarSenha(email) {
      const volta = location.origin + location.pathname + "#/nova-senha";
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: volta });
      erro(error);
    },
    async definirSenha(senha) { const { error } = await sb.auth.updateUser({ password: senha }); erro(error); },
    aoRecuperarSenha(cb) {
      sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") cb(); });
    },
    async listar(tabela, { filtros = {}, ordem, asc = true, limite } = {}) {
      let q = sb.from(tabela).select("*");
      for (const [k, v] of Object.entries(filtros)) q = v === null ? q.is(k, null) : q.eq(k, v);
      if (ordem) q = q.order(ordem, { ascending: asc });
      if (limite) q = q.limit(limite);
      const { data, error } = await q; erro(error); return data || [];
    },
    async obter(tabela, id) {
      const { data, error } = await sb.from(tabela).select("*").eq("id", id).maybeSingle();
      erro(error); return data;
    },
    async inserir(tabela, obj) {
      const { data, error } = await sb.from(tabela).insert(obj).select().single();
      erro(error); return data;
    },
    async atualizar(tabela, id, campos) {
      const { data, error } = await sb.from(tabela).update(campos).eq("id", id).select().maybeSingle();
      erro(error); return data;
    },
    async atualizarVarios(tabela, filtros, campos) {
      let q = sb.from(tabela).update(campos);
      for (const [k, v] of Object.entries(filtros)) q = q.eq(k, v);
      const { error } = await q; erro(error);
    },
    async excluir(tabela, id) { const { error } = await sb.from(tabela).delete().eq("id", id); erro(error); },
    async rpc(nome, args) { const { data, error } = await sb.rpc(nome, args); erro(error); return data; },
    async enviarArquivo(bucket, caminho, arquivo) {
      const { error } = await sb.storage.from(bucket).upload(caminho, arquivo, { upsert: true, contentType: arquivo.type });
      erro(error); return caminho;
    },
    async urlArquivo(bucket, caminho, baixar = false) {
      const { data, error } = await sb.storage.from(bucket).createSignedUrl(caminho, 3600, baixar ? { download: true } : undefined);
      erro(error); return data.signedUrl;
    },
    async excluirArquivo(bucket, caminho) { await sb.storage.from(bucket).remove([caminho]); },
    async funcao(nome, corpo) {
      const { data, error } = await sb.functions.invoke(nome, { body: corpo });
      if (error) {
        let msg = error.message;
        try { const j = await error.context.json(); if (j?.erro) msg = j.erro; } catch {}
        throw new Error(msg);
      }
      if (data?.erro) throw new Error(data.erro);
      return data;
    },
    aoMudar(cb) {
      if (canal) sb.removeChannel(canal);
      canal = sb.channel("mudancas")
        .on("postgres_changes", { event: "*", schema: "public" }, (p) => cb(p.table, p))
        .subscribe();
    },
    async salvarInscricaoPush(sub) {
      const j = sub.toJSON();
      await this.rpc("salvar_inscricao", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    },
  };
}

function traduzirErro(m = "") {
  if (/Invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(m)) return "Este e-mail ainda não foi confirmado.";
  if (/rate limit/i.test(m)) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Sem conexão com a internet. Tente de novo.";
  if (/Password should be/i.test(m)) return "A senha precisa ter pelo menos 6 caracteres.";
  return m;
}

/* ===================================================================
   MODO DEMONSTRAÇÃO (dados de exemplo neste navegador)
   =================================================================== */
function criarApiDemo() {
  const CHAVE = "hf-demo-v1";
  const arquivos = new Map(); // arquivos enviados nesta sessão
  let db = JSON.parse(localStorage.getItem(CHAVE) || "null");
  if (!db) { db = criarDadosDemo(); salvar(); }
  const ouvintes = [];

  function salvar(tabela) {
    localStorage.setItem(CHAVE, JSON.stringify(db));
    if (tabela) setTimeout(() => ouvintes.forEach((cb) => cb(tabela)), 30);
  }
  window.addEventListener("storage", (e) => {
    if (e.key === CHAVE && e.newValue) { db = JSON.parse(e.newValue); ouvintes.forEach((cb) => cb("*")); }
  });

  const uid = () => sessionStorage.getItem("hf-demo-sessao");
  const eu = () => db.perfis.find((p) => p.id === uid());
  const ehProf = () => eu()?.papel === "professora";
  const novoId = (t) => (db.seq[t] = (db.seq[t] || 1000) + 1);
  const agora = () => new Date().toISOString();

  function visivel(tabela, r) {
    if (tabela === "notificacoes") return r.usuario_id === uid();
    if (ehProf()) return true;
    if (tabela === "perfis") return r.id === uid();
    if (tabela === "temas") return r.publicado && (!r.aluno_id || r.aluno_id === uid());
    if (tabela === "redacoes" || tabela === "aulas") return r.aluno_id === uid();
    if (tabela === "materiais") return true;
    return false;
  }

  function notificar(usuario_id, titulo, corpo, link) {
    db.notificacoes.push({ id: novoId("notificacoes"), usuario_id, titulo, corpo, link, lida: false, criada_em: agora() });
    if (usuario_id === uid() && "Notification" in window && Notification.permission === "granted") {
      navigator.serviceWorker?.ready.then((reg) => reg.showNotification(titulo, {
        body: corpo, icon: "img/icone-192.png", badge: "img/badge-96.png", data: { link },
      })).catch(() => {});
    }
  }
  const notificarProfs = (t, c, l) => db.perfis.filter((p) => p.papel === "professora").forEach((p) => notificar(p.id, t, c, l));
  const fmtData = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
  const variacao = (d) => (d > 0 ? `▲ +${d}` : d < 0 ? `▼ –${Math.abs(d)}` : "= 0");

  function gatilhos(tabela, antes, depois) {
    if (tabela === "redacoes" && !antes) {
      const a = db.perfis.find((p) => p.id === depois.aluno_id);
      notificarProfs("Nova redação recebida", `${a?.nome || "Um aluno"} enviou ${depois.tema_titulo}`, `#/corrigir/${depois.id}`);
    }
    if (tabela === "redacoes" && antes && depois.status === "corrigida" && antes.status !== "corrigida") {
      depois.corrigida_em = depois.corrigida_em || agora();
      const ant = db.redacoes.filter((r) => r.aluno_id === depois.aluno_id && r.status === "corrigida" && r.id !== depois.id && r.enviada_em < depois.enviada_em)
        .sort((x, y) => (x.enviada_em < y.enviada_em ? 1 : -1))[0];
      let txt = `Nota: ${depois.nota ?? "—"}`;
      if (ant && depois.nota != null) txt += ` (${variacao(depois.nota - ant.nota)} em relação à anterior)`;
      notificar(depois.aluno_id, "Sua redação foi corrigida!", txt, `#/sala/redacoes?r=${depois.id}`);
    }
    if (tabela === "aulas" && antes) {
      const quando = fmtData(depois.data_hora);
      if (depois.status === "dada" && antes.status !== "dada") {
        depois.dada_em = agora();
        notificar(depois.aluno_id, "Confirme sua presença", `A professora marcou a aula de ${quando} como dada. Toque para confirmar sua presença.`, "#/sala");
      }
      if (depois.status === "remarcada" && depois.data_hora !== antes.data_hora) {
        notificar(depois.aluno_id, "Aula remarcada", `Sua aula foi remarcada para ${quando}.`, "#/sala/aulas");
      }
      if (depois.status === "confirmada" && antes.status !== "confirmada") {
        depois.confirmada_em = agora();
        const a = db.perfis.find((p) => p.id === depois.aluno_id);
        notificarProfs("Presença confirmada", `${a?.nome || "Um aluno"} confirmou presença na aula de ${quando}.`, `#/aluno/${depois.aluno_id}`);
      }
    }
    if (tabela === "temas" && depois.publicado && (!antes || !antes.publicado)) {
      db.perfis.filter((p) => p.papel === "aluno" && p.ativo && (!depois.aluno_id || p.id === depois.aluno_id))
        .forEach((p) => notificar(p.id, "Novo tema da semana", depois.titulo, "#/sala"));
    }
  }

  function gerarAulas(alunoId, semanas = 6) {
    const p = db.perfis.find((x) => x.id === alunoId);
    if (!p || p.papel !== "aluno" || !p.ativo || p.dia_semana == null || !p.horario) return 0;
    const [h, m] = p.horario.split(":").map(Number);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const datas = [];
    if (p.plano === "semanal") {
      const d = new Date(hoje); d.setDate(d.getDate() + ((p.dia_semana - d.getDay() + 7) % 7));
      for (let i = 0; i < semanas; i++) { const x = new Date(d); x.setDate(d.getDate() + i * 7); datas.push(x); }
    } else {
      for (let i = 0; i < 3; i++) {
        const x = new Date(hoje.getFullYear(), hoje.getMonth() + i, 22);
        x.setDate(x.getDate() + ((p.dia_semana - x.getDay() + 7) % 7));
        if (x >= hoje) datas.push(x);
      }
    }
    let n = 0;
    for (const d of datas) {
      d.setHours(h, m, 0, 0);
      const iso = d.toISOString();
      if (db.aulas.some((a) => a.aluno_id === p.id && a.data_hora === iso)) continue;
      db.aulas.push({ id: novoId("aulas"), aluno_id: p.id, data_hora: iso, tipo: p.plano === "semanal" ? "semanal" : "mensal",
        assunto: p.plano === "semanal" ? null : "Aula mensal de redação", status: "agendada", lembrete_enviado: false });
      n++;
    }
    return n;
  }

  const copia = (o) => JSON.parse(JSON.stringify(o));

  return {
    demo: true,
    async usuarioAtual() { const p = eu(); return p ? { id: p.id, email: p.email } : null; },
    async entrar(email, senha) {
      const p = db.perfis.find((x) => x.email.toLowerCase() === String(email).trim().toLowerCase());
      if (!p || (db.senhas[p.id] || "demo") !== senha) throw new Error("E-mail ou senha incorretos. Na demonstração, use a senha: demo");
      sessionStorage.setItem("hf-demo-sessao", p.id);
      return { id: p.id, email: p.email };
    },
    async sair() { sessionStorage.removeItem("hf-demo-sessao"); },
    async recuperarSenha() {},
    async definirSenha() {},
    aoRecuperarSenha() {},
    async listar(tabela, { filtros = {}, ordem, asc = true, limite } = {}) {
      let r = (db[tabela] || []).filter((x) => visivel(tabela, x));
      for (const [k, v] of Object.entries(filtros)) r = r.filter((x) => (x[k] ?? null) === v);
      if (ordem) r = [...r].sort((a, b) => ((a[ordem] ?? "") > (b[ordem] ?? "") ? 1 : (a[ordem] ?? "") < (b[ordem] ?? "") ? -1 : 0) * (asc ? 1 : -1));
      if (limite) r = r.slice(0, limite);
      return copia(r);
    },
    async obter(tabela, id) {
      const r = (db[tabela] || []).find((x) => String(x.id) === String(id) && visivel(tabela, x));
      return r ? copia(r) : null;
    },
    async inserir(tabela, obj) {
      const novo = { id: novoId(tabela), ...obj };
      if (tabela === "redacoes") {
        Object.assign(novo, { enviada_em: agora(), status: "enviada", ...(ehProf() ? obj : { aluno_id: uid() }) });
        novo.aluno_id = novo.aluno_id || uid();
      }
      if (tabela === "aulas") Object.assign(novo, { status: "agendada", lembrete_enviado: false, ...obj });
      if (tabela === "temas") Object.assign(novo, { publicado: true, criado_em: agora(), ...obj });
      if (tabela === "materiais") novo.criado_em = agora();
      if (tabela !== "redacoes" && !ehProf()) throw new Error("Sem permissão.");
      db[tabela].push(novo); gatilhos(tabela, null, novo); salvar(tabela); return copia(novo);
    },
    async atualizar(tabela, id, campos) {
      const r = db[tabela].find((x) => String(x.id) === String(id));
      if (!r || !visivel(tabela, r)) throw new Error("Registro não encontrado.");
      if (!ehProf() && tabela !== "notificacoes" && tabela !== "perfis") throw new Error("Sem permissão.");
      const antes = copia(r); Object.assign(r, campos); gatilhos(tabela, antes, r); salvar(tabela); return copia(r);
    },
    async atualizarVarios(tabela, filtros, campos) {
      db[tabela].filter((x) => visivel(tabela, x) && Object.entries(filtros).every(([k, v]) => x[k] === v)).forEach((x) => Object.assign(x, campos));
      salvar(tabela);
    },
    async excluir(tabela, id) {
      if (!ehProf()) throw new Error("Sem permissão.");
      db[tabela] = db[tabela].filter((x) => String(x.id) !== String(id)); salvar(tabela);
    },
    async rpc(nome, args) {
      if (nome === "confirmar_presenca") {
        const a = db.aulas.find((x) => x.id === args.p_aula && x.aluno_id === uid() && x.status === "dada");
        if (a) { const antes = copia(a); a.status = "confirmada"; gatilhos("aulas", antes, a); salvar("aulas"); }
      }
      if (nome === "registrar_dados") {
        const r = db.redacoes.find((x) => x.id === Number(args.p_redacao) && (ehProf() || x.aluno_id === uid()));
        if (!r) throw new Error("Redação não encontrada.");
        Object.assign(r, { tempo: args.p_tempo ?? null, tct: args.p_tct ?? null, emocao: args.p_emocao ?? null }); salvar("redacoes"); return null;
      }
      if (nome === "gerar_aulas") { const n = gerarAulas(args.p_aluno, args.p_semanas); salvar("aulas"); return n; }
      return null;
    },
    async enviarArquivo(bucket, caminho, arquivo) { arquivos.set(bucket + "/" + caminho, URL.createObjectURL(arquivo)); return caminho; },
    async urlArquivo(bucket, caminho) {
      if (arquivos.has(bucket + "/" + caminho)) return arquivos.get(bucket + "/" + caminho);
      if (caminho?.startsWith("http") || caminho?.startsWith("arquivos/")) return caminho;
      return "arquivos/exemplo-redacao.pdf";
    },
    async excluirArquivo() {},
    async funcao(nome, corpo) {
      if (!ehProf()) throw new Error("Sem permissão.");
      if (corpo.acao === "criar") {
        if (db.perfis.some((p) => p.email.toLowerCase() === corpo.email.toLowerCase())) throw new Error("Já existe um cadastro com este e-mail.");
        if (!corpo.senha || corpo.senha.length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
        const id = "demo-" + Math.random().toString(36).slice(2, 10);
        const { acao, senha, ...dados } = corpo;
        db.perfis.push({ id, papel: "aluno", ativo: true, criado_em: agora(), ...dados });
        db.senhas[id] = senha; gerarAulas(id); salvar("perfis"); return { ok: true, id };
      }
      if (corpo.acao === "senha") { db.senhas[corpo.id] = corpo.senha; salvar(); return { ok: true }; }
      if (corpo.acao === "email") { const p = db.perfis.find((x) => x.id === corpo.id); p.email = corpo.email; salvar("perfis"); return { ok: true }; }
      if (corpo.acao === "excluir") {
        db.perfis = db.perfis.filter((p) => p.id !== corpo.id);
        for (const t of ["redacoes", "aulas", "notificacoes"]) db[t] = db[t].filter((x) => (x.aluno_id || x.usuario_id) !== corpo.id);
        salvar("perfis"); return { ok: true };
      }
    },
    aoMudar(cb) { ouvintes.length = 0; ouvintes.push(cb); },
    async salvarInscricaoPush() {},
    reiniciarDemo() { localStorage.removeItem(CHAVE); db = criarDadosDemo(); salvar("*"); },
  };
}

export async function obterApi() {
  if (!api) api = MODO_DEMO ? criarApiDemo() : await criarApiSupabase();
  return api;
}
