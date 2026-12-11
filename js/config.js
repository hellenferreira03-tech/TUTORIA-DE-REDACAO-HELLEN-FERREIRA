// =====================================================================
//  CONFIGURAÇÃO DA PLATAFORMA
//  Troque só o que está entre aspas. Veja o passo a passo no GUIA.
// =====================================================================
export const CONFIG = {
  // Supabase > Project Settings > API (ou "Data API")
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_ANON_KEY: "COLE-AQUI-A-CHAVE-ANON-PUBLIC",

  // Chave PÚBLICA das notificações (gerada na página gerar-chaves.html)
  VAPID_PUBLIC_KEY: "COLE-AQUI-A-CHAVE-PUBLICA",

  // Links do login
  INSTAGRAM: "https://instagram.com/profahellenferreira",
  CONTATO: "https://contate.me/profahellenferreira",

  // Categorias da biblioteca de materiais
  CATEGORIAS: ["Competências do ENEM", "Repertório", "Proposta de intervenção", "Coesão e conectivos", "Outros"],
};

// Enquanto o Supabase não estiver configurado, a plataforma abre em
// MODO DEMONSTRAÇÃO, com dados de exemplo salvos só neste navegador.
export const MODO_DEMO = CONFIG.SUPABASE_URL.includes("SEU-PROJETO") || !CONFIG.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY.startsWith("COLE");
