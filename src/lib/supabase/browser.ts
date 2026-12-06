import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";

/**
 * Cliente Supabase para o navegador.
 * Usa somente a ANON KEY — as políticas RLS decidem o que é permitido.
 * A service_role jamais é importada aqui.
 */
export function supabaseBrowser() {
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    throw new Error(
      "Supabase não configurado: falta NEXT_PUBLIC_SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_ANON_KEY. Consulte .env.example.",
    );
  }
  return createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
}
