// Função "enviar-push": envia a notificação para o celular/computador
// (Web Push, gratuito). É chamada automaticamente pelo banco de dados
// sempre que uma notificação nova é criada.
// IMPORTANTE: ao criar esta função, DESLIGUE a opção "Verify JWT".
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

Deno.serve(async (req) => {
  try {
    const { id } = await req.json();
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Marca como enviada (e só segue se ainda não tinha sido enviada)
    const { data: n } = await admin.from("notificacoes")
      .update({ push_enviado: true }).eq("id", id).eq("push_enviado", false)
      .select().maybeSingle();
    if (!n) return new Response("já enviada ou inexistente", { status: 200 });

    webpush.setVapidDetails(
      "mailto:" + (Deno.env.get("VAPID_EMAIL") || "contato@example.com"),
      Deno.env.get("VAPID_PUBLIC_KEY")!,
      Deno.env.get("VAPID_PRIVATE_KEY")!,
    );

    const { data: inscricoes } = await admin.from("push_inscricoes").select("*").eq("usuario_id", n.usuario_id);
    const conteudo = JSON.stringify({ titulo: n.titulo, corpo: n.corpo, link: n.link || "#/", id: n.id });
    let enviados = 0;
    for (const s of inscricoes || []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, conteudo, { TTL: 86400 });
        enviados++;
      } catch (e) {
        // Aparelho desinstalou ou bloqueou: remove a inscrição
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          await admin.from("push_inscricoes").delete().eq("id", s.id);
        }
      }
    }
    return new Response(JSON.stringify({ enviados }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(String(e?.message || e), { status: 500 });
  }
});
