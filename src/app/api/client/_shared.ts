import type { NextResponse } from "next/server";
import { requireClientApi, type SessionUser } from "@/lib/auth";
import { clientIp, fail, rateLimit } from "@/lib/api";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import type { ClientScope } from "@/lib/data/client-portal";

/**
 * Utilitários compartilhados das rotas `/api/client/**`.
 *
 * Todas as rotas seguem o mesmo contrato:
 *   1. Supabase configurado? senão 503 honesto;
 *   2. sessão de cliente válida? senão 401/403;
 *   3. rate limit por usuário + IP;
 *   4. escopo `client_id` aplicado em TODA consulta.
 */

export type ClientApiGuard =
  | { ok: true; session: SessionUser }
  | { ok: false; response: NextResponse };

export async function guardClientApi(
  request: Request,
  options: { scope: string; limit?: number; windowMs?: number },
): Promise<ClientApiGuard> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: fail(
        "O banco de dados ainda não foi configurado. Esta funcionalidade está indisponível.",
        503,
      ),
    };
  }

  const auth = await requireClientApi();
  if (!auth.ok) {
    return { ok: false, response: fail(auth.message, auth.status) };
  }

  const ip = clientIp(request);
  const limit = rateLimit(
    `client:${options.scope}:${auth.session.id}:${ip}`,
    options.limit ?? 60,
    options.windowMs ?? 60_000,
  );

  if (!limit.allowed) {
    return {
      ok: false,
      response: fail(
        `Muitas requisições. Tente novamente em ${limit.retryAfterSec}s.`,
        429,
        { retryAfter: limit.retryAfterSec },
      ),
    };
  }

  return { ok: true, session: auth.session };
}

/** Escopo do cliente. Sem cliente vinculado a resposta é 403 — sem vazamento. */
export function scopeOrForbidden(session: SessionUser): ClientScope | NextResponse {
  if (session.clientId) return { clientId: session.clientId };
  return fail("Sua conta não está vinculada a um cliente.", 403);
}

/** Mensagem única para "não existe" e "não é seu" — evita vazamento. */
export function forbiddenResource(): NextResponse {
  return fail("Solicitação não encontrada ou sem permissão.", 403);
}
