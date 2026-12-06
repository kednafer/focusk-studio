import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Cliente administrativo (service_role).
 *
 * IGNORA o RLS — por isso só pode existir em módulos de servidor e nunca
 * ser importado por Client Component ou embutido no bundle do navegador.
 * Todo uso precisa de verificação explícita de papel antes da operação.
 */
export function supabaseAdmin() {
  if (!env.supabaseUrl || !env.serviceRoleKey) {
    throw new Error(
      "Supabase admin não configurado: falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY. " +
        "Sem essa chave a API não consegue operações administrativas.",
    );
  }

  return createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
