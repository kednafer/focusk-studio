/**
 * GET /api/agent/conversations/[id]/messages
 * Histórico de mensagens de uma conversa da administradora logada.
 */

import { z } from "zod";
import { clientIp, fail, log, ok, rateLimit, serverError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { MessageDto } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idSchema = z.uuid("ID de conversa inválido.");

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const limit = rateLimit(`agent-msgs:${clientIp(request)}`, 60, 60_000);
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

    const { data: conversation, error: convError } = await admin
      .from("agent_conversations")
      .select("id")
      .eq("id", parsedId.data)
      .eq("admin_id", auth.session.id)
      .maybeSingle();

    if (convError) {
      log.error("agent.messages_list_failed", { error: convError.message });
      return serverError();
    }
    if (!conversation) return fail("Conversa não encontrada.", 404);

    const { data, error } = await admin
      .from("agent_messages")
      .select("*")
      .eq("conversation_id", parsedId.data)
      .order("created_at", { ascending: true })
      .limit(500);

    if (error) {
      log.error("agent.messages_list_failed", { error: error.message });
      return serverError();
    }

    return ok({ messages: (data ?? []) as MessageDto[] });
  } catch (err) {
    log.error("agent.messages_list_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return serverError();
  }
}
