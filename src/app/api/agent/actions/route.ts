/**
 * GET /api/agent/actions
 * Ações propostas/confirmadas/executadas do agente (painel lateral do chat).
 * Filtro opcional por status via `?status=`.
 */

import { z } from "zod";
import { clientIp, fail, log, ok, rateLimit, serverError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { listActions } from "@/lib/agent/proposal";
import type { ActionDto } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const statusSchema = z.enum([
  "proposed",
  "confirmed",
  "executed",
  "failed",
  "cancelled",
]);

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const limit = rateLimit(`agent-actions:${clientIp(request)}`, 60, 60_000);
  if (!limit.allowed) {
    return fail(
      `Muitas requisições. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  const statusParam = new URL(request.url).searchParams.get("status");
  if (statusParam) {
    const parsed = statusSchema.safeParse(statusParam);
    if (!parsed.success) return fail("Status inválido.", 400);
  }

  try {
    const actions = await listActions(50);
    const filtered = statusParam
      ? actions.filter((action) => action.status === statusParam)
      : actions;

    return ok({ actions: filtered as ActionDto[] });
  } catch (err) {
    log.error("agent.actions_list_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return serverError();
  }
}
