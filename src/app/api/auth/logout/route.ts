import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { audit, log } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Encerra a sessão atual e limpa os cookies de autenticação. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, message: "Banco não configurado; nenhuma sessão para encerrar." },
      { status: 400 },
    );
  }

  try {
    const supabase = await supabaseServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.auth.signOut();

    if (error) {
      log.warn("auth.signout_failed", { error: error.message });
      return NextResponse.json(
        { ok: false, message: "Não foi possível encerrar a sessão." },
        { status: 500 },
      );
    }

    await audit({
      action: "sign_out",
      entityType: "session",
      entityId: user?.id ?? null,
      summary: "Sessão encerrada",
    });

    const url = new URL(request.headers.get("referer") ?? "/");
    const next = url.pathname.startsWith("/admin") || url.pathname.startsWith("/cliente")
      ? "/login"
      : "/";

    return NextResponse.json({ ok: true, data: { next } });
  } catch (err) {
    log.error("auth.signout_exception", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, message: "Erro interno ao encerrar a sessão." },
      { status: 500 },
    );
  }
}
