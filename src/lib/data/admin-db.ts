import "server-only";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { supabaseServer } from "@/lib/supabase/server";

export type AdminDb = Awaited<ReturnType<typeof supabaseServer>>;

/**
 * Cliente Supabase para o painel administrativo.
 *
 * Retorna `null` quando o banco ainda não foi configurado — as telas exibem
 * "banco não configurado" em vez de simular dados.
 *
 * A leitura acontece com o cliente de sessão (RLS): a dupla barreira é
 * papel verificado no servidor + regras do banco.
 */
export async function adminDb(): Promise<AdminDb | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    return await supabaseServer();
  } catch {
    return null;
  }
}
