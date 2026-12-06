import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import type { Profile, UserRole } from "@/lib/types";

export type SessionUser = {
  id: string;
  email: string;
  role: UserRole;
  profile: Profile;
  clientId: string | null;
};

/**
 * Sessão do usuário autenticado, lida uma vez por request (cache do React).
 * Retorna null quando não há login ou quando o Supabase não está configurado.
 */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await supabaseServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active) return null;

    return {
      id: user.id,
      email: user.email ?? profile.email,
      role: profile.role,
      profile: profile as Profile,
      clientId: (profile as Profile).client_id,
    };
  } catch {
    return null;
  }
});

/** Exige administradora. Redireciona para /login quando não for. */
export async function requireAdmin(): Promise<SessionUser> {
  const session = await getSession();

  if (!session) redirect("/login?next=/admin");
  if (session.role !== "admin") redirect("/cliente");

  return session;
}

/** Exige cliente autenticado. */
export async function requireClient(): Promise<SessionUser> {
  const session = await getSession();

  if (!session) redirect("/login?next=/cliente");
  if (session.role !== "admin" && !session.clientId) redirect("/login?reason=sem-projeto");

  return session;
}

/** Exige qualquer usuário logado. */
export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Versão para Route Handlers: devolve erro em vez de redirecionar. */
export async function requireAdminApi(): Promise<
  { ok: true; session: SessionUser } | { ok: false; status: number; message: string }
> {
  const session = await getSession();

  if (!session) {
    return { ok: false, status: 401, message: "Sessão não encontrada. Entre novamente." };
  }
  if (session.role !== "admin") {
    return { ok: false, status: 403, message: "Acesso restrito à administradora." };
  }
  return { ok: true, session };
}

export async function requireClientApi(): Promise<
  { ok: true; session: SessionUser } | { ok: false; status: number; message: string }
> {
  const session = await getSession();

  if (!session) {
    return { ok: false, status: 401, message: "Sessão não encontrada. Entre novamente." };
  }
  if (session.role !== "admin" && !session.clientId) {
    return { ok: false, status: 403, message: "Sua conta ainda não está vinculada a um cliente." };
  }
  return { ok: true, session };
}
