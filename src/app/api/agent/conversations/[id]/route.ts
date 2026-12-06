/**
 * DELETE /api/agent/conversations/[id]
 * Apaga uma conversa da administradora (mensagens caem em cascata).
 * Ações propostas mantêm o histórico (`conversation_id` vira null).
 */

import { z } from "zod";
import { audit, clientIp, fail, log, ok, rateLimit, serverError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idSchema = z.uuid("ID de conversa inválido.");

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const limit = rateLimit(`agent-conv-del:${clientIp(request)}`, 20, 60_000);
  if (!limit.allowed) {
    return fail(
      `Muitas requisições. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("ID de conversa inválido.", 400);

  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("agent_conversations")
      .delete()
      .eq("id", parsedId.data)
      .eq("admin_id", auth.session.id)
      .select("id, title");

    if (error) {
      log.error("agent.conversation_delete_failed", { error: error.message });
      return serverError();
    }

    const deleted = (data ?? []) as Array<{ id: string; title: string }>;
    if (deleted.length === 0) {
      // Não vaza a existência de conversas de outras contas.
      return fail("Conversa não encontrada.", 404);
    }

    await audit({
      actor: auth.session,
      action: "agent_conversation_delete",
      entityType: "agent_conversations",
      entityId: parsedId.data,
      summary: `Conversa “${deleted[0]?.title ?? ""}” excluída do agente.`,
      metadata: {},
    });

    return ok({ deleted: true });
  } catch (err) {
    log.error("agent.conversation_delete_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return serverError();
  }
}
