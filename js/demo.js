// Dados de exemplo usados só no modo demonstração.
export function criarDadosDemo() {
  const PROF = "demo-prof", ANA = "demo-ana", LUCAS = "demo-lucas", MARIA = "demo-maria";
  const dia = 864e5;
  const agora = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const emDias = (n, h = 19, m = 0) => { const d = new Date(agora + n * dia); d.setHours(h, m, 0, 0); return d.toISOString(); };

  const perfis = [
    { id: PROF, nome: "Hellen Ferreira", email: "professora@demo.com", papel: "professora", plano: null, ativo: true },
    { id: ANA, nome: "Ana Clara", email: "aluno@demo.com", papel: "aluno", plano: "semanal", dia_semana: (new Date(agora + 2 * dia)).getDay(), horario: "19:00", link_aula: "https://meet.google.com/", telefone: "", ativo: true, criado_em: iso(agora - 80 * dia) },
    { id: LUCAS, nome: "Lucas Martins", email: "lucas@demo.com", papel: "aluno", plano: "pacote", dia_semana: 6, horario: "10:00", link_aula: "https://zoom.us/", ativo: true, criado_em: iso(agora - 70 * dia) },
    { id: MARIA, nome: "Maria Eduarda", email: "maria@demo.com", papel: "aluno", plano: "semanal", dia_semana: 4, horario: "18:00", link_aula: "https://meet.google.com/", ativo: true, criado_em: iso(agora - 40 * dia) },
  ];

  const titulos = [
    "Desafios para a valorização de comunidades e povos tradicionais no Brasil",
    "Invisibilidade do trabalho de cuidado realizado pela mulher no Brasil",
    "Desafios para o combate à persistência da violência contra a mulher",
    "O estigma associado às doenças mentais na sociedade brasileira",
    "Democratização do acesso ao cinema no Brasil",
    "Manipulação do comportamento do usuário pelo controle de dados na internet",
    "Caminhos para combater a intolerância religiosa no Brasil",
    "Desafios da educação de surdos no Brasil",
    "O impacto das redes sociais na saúde mental dos jovens",
    "Desafios da educação digital no Brasil",
  ];
  const temas = titulos.map((t, i) => ({
    id: i + 1, titulo: t, aluno_id: null, publicado: true,
    prazo: new Date(agora - (titulos.length - 2 - i) * 7 * dia).toISOString().slice(0, 10),
    criado_em: iso(agora - (titulos.length - 1 - i) * 7 * dia),
    proposta: `A partir da leitura dos textos motivadores e com base nos conhecimentos construídos ao longo de sua formação, redija um texto dissertativo-argumentativo em modalidade escrita formal da língua portuguesa sobre o tema "${t}", apresentando proposta de intervenção que respeite os direitos humanos. Selecione, organize e relacione, de forma coerente e coesa, argumentos e fatos para defesa de seu ponto de vista.`,
    textos_motivadores: i === titulos.length - 1
      ? "TEXTO I\nSegundo a pesquisa TIC Educação, uma parcela importante dos estudantes de escolas públicas ainda não tem acesso a computador em casa, o que limita a realização de atividades on-line.\n\nTEXTO II\nA Base Nacional Comum Curricular (BNCC) inclui a cultura digital entre as competências gerais da educação básica, valorizando o uso crítico e responsável das tecnologias.\n\nTEXTO III\n\"Não basta ter acesso à internet: é preciso saber pesquisar, checar fontes e produzir conteúdo com autonomia.\" (adaptado)"
      : "TEXTO I\nTexto motivador de exemplo.\n\nTEXTO II\nOutro texto motivador de exemplo.",
  }));

  const redacoes = [];
  let rid = 1;
  const comp = (nota) => { const base = Math.round(nota / 5 / 40) * 40; const c = [base, base, base, base, base]; let resto = nota - base * 5; for (let k = 0; resto !== 0 && k < 10; k++) { const i = k % 5; const passo = resto > 0 ? 40 : -40; if (c[i] + passo <= 200 && c[i] + passo >= 0) { c[i] += passo; resto -= passo; } } return c; };
  const comentarios = [
    "Boa introdução! Atenção ao repertório: ele precisa ser legitimado e bem relacionado ao tema.",
    "Seu texto evoluiu muito na coesão. Agora vamos caprichar nos 5 elementos da proposta de intervenção.",
    "Ótimo projeto de texto. Cuidado com desvios de crase e concordância (C1).",
    "Argumentação consistente! Revise a conclusão: faltou detalhar o meio/modo da intervenção.",
  ];
  function addRedacoes(aluno, notas, primeiroTema, pendente) {
    notas.forEach((nota, i) => {
      const t = temas[primeiroTema + i];
      const c = comp(nota);
      const enviada = agora - (notas.length - i + (pendente ? 1 : 0)) * 7 * dia;
      redacoes.push({
        id: rid++, aluno_id: aluno, tema_id: t.id, tema_titulo: t.titulo, arquivo_path: "exemplo.pdf",
        enviada_em: iso(enviada), status: "corrigida", nota,
        c1: c[0], c2: c[1], c3: c[2], c4: c[3], c5: c[4],
        comentario: comentarios[i % comentarios.length], correcao_path: "arquivos/exemplo-redacao.pdf",
        corrigida_em: iso(enviada + 2 * dia),
        tempo: ["1h20", "1h15", "1h10", "1h05", "1h"][i % 5], tct: i % 3 === 0 ? "Sim" : "Não",
        emocao: ["Ansiedade", "Calma", "Confiança", "Motivação", "Cansaço", "Confiança"][i % 6],
      });
    });
    if (pendente) {
      const t = temas[primeiroTema + notas.length];
      redacoes.push({ id: rid++, aluno_id: aluno, tema_id: t.id, tema_titulo: t.titulo, arquivo_path: "exemplo.pdf",
        enviada_em: iso(agora - 1 * dia), status: "enviada", nota: null });
    }
  }
  addRedacoes(ANA, [560, 600, 640, 620, 720, 760, 800, 840], 0, false);
  addRedacoes(LUCAS, [680, 720, 700, 680], 3, true);
  addRedacoes(MARIA, [480, 560, 600], 6, false);

  const aulas = [];
  let aid = 1;
  const assuntos = ["Estrutura do texto dissertativo-argumentativo", "Competência 1: norma culta", "Repertório sociocultural", "Proposta de intervenção completa", "Coesão e conectivos", "Revisão da redação anterior"];
  // Ana: semanal
  for (let s = -5; s <= 3; s++) {
    const d = emDias(s * 7 + 2, 19);
    const passado = s < 0;
    aulas.push({ id: aid++, aluno_id: ANA, data_hora: d, tipo: "semanal", assunto: passado || s === 0 ? assuntos[(s + 5) % assuntos.length] : null,
      status: s === -1 ? "dada" : passado ? (s === -4 ? "falta" : "confirmada") : "agendada", lembrete_enviado: false });
  }
  // Maria: semanal
  for (let s = -3; s <= 3; s++) {
    aulas.push({ id: aid++, aluno_id: MARIA, data_hora: emDias(s * 7 + 3, 18), tipo: "semanal", assunto: s < 0 ? assuntos[(s + 6) % 6] : null, status: s < 0 ? "confirmada" : "agendada", lembrete_enviado: false });
  }
  // Lucas: pacote (4ª semana)
  const hoje = new Date(agora);
  for (let m = -2; m <= 2; m++) {
    const x = new Date(hoje.getFullYear(), hoje.getMonth() + m, 22, 10, 0, 0);
    x.setDate(x.getDate() + ((6 - x.getDay() + 7) % 7));
    aulas.push({ id: aid++, aluno_id: LUCAS, data_hora: x.toISOString(), tipo: "mensal", assunto: "Aula mensal de redação", status: x.getTime() < agora ? "confirmada" : "agendada", lembrete_enviado: false });
  }

  const materiais = [
    { id: 1, titulo: "Cartilha da Tutoria de Redação", descricao: "Tudo o que você precisa saber sobre a tutoria, as competências e a nossa rotina.", categoria: "Cartilha", arquivo_path: "arquivos/folha-de-redacao-enem.pdf", cartilha: true },
    { id: 2, titulo: "As 5 competências do ENEM", descricao: "Resumo do que a banca avalia em cada competência.", categoria: "Competências do ENEM", arquivo_path: "arquivos/exemplo-redacao.pdf" },
    { id: 3, titulo: "Banco de repertórios: tecnologia e sociedade", descricao: "Citações, dados e obras para usar com segurança.", categoria: "Repertório", arquivo_path: "arquivos/exemplo-redacao.pdf" },
    { id: 4, titulo: "Os 5 elementos da proposta de intervenção", descricao: "Agente, ação, meio/modo, finalidade e detalhamento.", categoria: "Proposta de intervenção", arquivo_path: "arquivos/exemplo-redacao.pdf" },
    { id: 5, titulo: "Lista de conectivos por função", descricao: "Adição, oposição, conclusão, causa e consequência.", categoria: "Coesão e conectivos", arquivo_path: "arquivos/exemplo-redacao.pdf" },
    { id: 6, titulo: "Vídeo: como montar o projeto de texto", descricao: "Aula gravada (link externo).", categoria: "Competências do ENEM", link_url: "https://www.youtube.com/" },
  ];

  const notificacoes = [
    { id: 1, usuario_id: ANA, titulo: "Sua redação foi corrigida!", corpo: "Nota: 840 (▲ +40 em relação à anterior)", link: "#/sala/redacoes?r=8", lida: false, criada_em: iso(agora - 3 * dia) },
    { id: 2, usuario_id: ANA, titulo: "Confirme sua presença", corpo: "A professora marcou a última aula como dada. Toque para confirmar sua presença.", link: "#/sala", lida: false, criada_em: iso(agora - 5 * dia) },
    { id: 3, usuario_id: ANA, titulo: "Novo tema da semana", corpo: titulos[titulos.length - 1], link: "#/sala", lida: true, criada_em: iso(agora - 6 * dia) },
    { id: 4, usuario_id: PROF, titulo: "Nova redação recebida", corpo: `Lucas Martins enviou ${titulos[7]}`, link: "#/corrigir/" + (8 + 4 + 1), lida: false, criada_em: iso(agora - 1 * dia) },
  ];

  return { perfis, temas, redacoes, aulas, materiais, notificacoes, senhas: {}, seq: { redacoes: 100, aulas: 100, temas: 100, materiais: 100, notificacoes: 100 } };
}
