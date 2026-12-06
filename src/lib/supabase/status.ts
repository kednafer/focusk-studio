/**
 * Estado da integração Supabase — seguro para o navegador.
 * Só lê variáveis NEXT_PUBLIC_* (embutidas no bundle).
 *
 * Mantido separado de `@/lib/env` para que componentes de cliente nunca
 * importem acidentalmente leituras de chaves de servidor.
 */
export const isSupabaseReady = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export const supabaseMissingHint =
  "O banco de dados ainda não foi configurado. Copie .env.example para .env e preencha " +
  "NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (guia em docs/configuracao.md).";
