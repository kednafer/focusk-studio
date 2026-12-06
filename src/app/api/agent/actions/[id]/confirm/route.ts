/**
 * POST /api/agent/actions/[id]/confirm
 * Confirmação EXPLÍCITA da administradora → transição proposed→confirmed e
 * execução da operação pelo backend. Executa SÓ depois deste endpoint.
 */

import { z } from "zod";
import { clientIp, fail, log, ok, rateLimit } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { confirmAndExecute } from "@/lib/agent/executor";
import { safeErrorMessage } from "@/lib/agent/engine";
import type { ActionDto } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idSchema = z.uuid("ID de ação inválido.");

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const limit = rateLimit(`agent-confirm:${clientIp(request)}`, 20, 60_000);
  if (!limit.allowed) {
    return fail(
      `Muitas tentativas. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("ID de ação inválido.", 400);

  try {
    const result = await confirmAndExecute(parsedId.data, auth.session);

    if (!result.ok) {
      return fail(result.message, result.status, { action: result.action });
    }

    return ok({ action: result.action as ActionDto });
  } catch (err) {
    log.error("agent.action_confirm_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return fail(safeErrorMessage(err), 500);
  }
}
