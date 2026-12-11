// Função "gerenciar-alunos": a professora cria o login dos alunos,
// redefine senhas e exclui alunos. Cole este código no Supabase
// (Edge Functions > Deploy a new function > Via Editor), com o nome gerenciar-alunos.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Confere se quem chamou é a professora
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: quem } = await admin.auth.getUser(token);
    if (!quem?.user) return resposta({ erro: "Faça login novamente." }, 401);
    const { data: perfil } = await admin.from("perfis").select("papel").eq("id", quem.user.id).single();
    if (perfil?.papel !== "professora") return resposta({ erro: "Acesso permitido só para a professora." }, 403);

    const corpo = await req.json();
    const { acao } = corpo;

    if (acao === "criar") {
      const { email, senha, nome, plano, dia_semana, horario, link_aula, telefone, observacoes } = corpo;
      if (!email || !senha || senha.length < 6) return resposta({ erro: "Informe e-mail e uma senha com pelo menos 6 caracteres." }, 400);
      const { data, error } = await admin.auth.admin.createUser({
        email, password: senha, email_confirm: true, user_metadata: { nome },
      });
      if (error) {
        const msg = /already|registered|exists/i.test(error.message) ? "Já existe um cadastro com este e-mail." : error.message;
        return resposta({ erro: msg }, 400);
      }
      const id = data.user!.id;
      const { error: e2 } = await admin.from("perfis").upsert({
        id, email, nome, papel: "aluno", plano: plano || "semanal",
        dia_semana: dia_semana ?? null, horario: horario || null,
        link_aula: link_aula || null, telefone: telefone || null, observacoes: observacoes || null, ativo: true,
      });
      if (e2) return resposta({ erro: e2.message }, 400);
      await admin.rpc("gerar_aulas", { p_aluno: id, p_semanas: 6 });
      return resposta({ ok: true, id });
    }

    if (acao === "senha") {
      const { id, senha } = corpo;
      if (!senha || senha.length < 6) return resposta({ erro: "A senha precisa ter pelo menos 6 caracteres." }, 400);
      const { error } = await admin.auth.admin.updateUserById(id, { password: senha });
      if (error) return resposta({ erro: error.message }, 400);
      return resposta({ ok: true });
    }

    if (acao === "email") {
      const { id, email } = corpo;
      const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
      if (error) return resposta({ erro: error.message }, 400);
      await admin.from("perfis").update({ email }).eq("id", id);
      return resposta({ ok: true });
    }

    if (acao === "excluir") {
      const { id } = corpo;
      if (id === quem.user.id) return resposta({ erro: "Você não pode excluir a sua própria conta." }, 400);
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) return resposta({ erro: error.message }, 400);
      return resposta({ ok: true });
    }

    return resposta({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return resposta({ erro: String(e?.message || e) }, 500);
  }
});
