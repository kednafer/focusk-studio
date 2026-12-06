/**
 * Conversas do agente (histórico do chat).
 *
 * GET  — lista as conversas da administradora logada.
 * POST — cria uma conversa nova ("Nova conversa"; o título é gerado
 *        automaticamente na primeira mensagem).
 */

import { z } from "zod";
import {
  audit,
  clientIp,
  fail,
  log,
  ok,
  parseBody,
  rateLimit,
  serverError,
} from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { ConversationDto } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
});

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const limit = rateLimit(`agent-conv:${clientIp(request)}`, 60, 60_000);
  if (!limit.allowed) {
    return fail(
      `Muitas requisições. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("agent_conversations")
      .select("id, title, created_at, updated_at")
      .eq("admin_id", auth.session.id)
      .order("updated_at", { ascending: false })
      .limit(100);

    if (error) {
      log.error("agent.conversations_list_failed", { error: error.message });
      return serverError();
    }

    return ok({ conversations: (data ?? []) as ConversationDto[] });
  } catch (err) {
    log.error("agent.conversations_list_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return serverError();
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const limit = rateLimit(`agent-conv-new:${clientIp(request)}`, 20, 60_000);
  if (!limit.allowed) {
    return fail(
      `Muitas requisições. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = parseBody(createSchema, body);
  if (!parsed) return fail("Dados inválidos para criar a conversa.", 422);

  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("agent_conversations")
      .insert({
        admin_id: auth.session.id,
        title: parsed.title ?? "Nova conversa",
      })
      .select("id, title, created_at, updated_at")
      .single();

    if (error || !data) {
      log.error("agent.conversation_create_failed", {
        error: error?.message ?? "sem dados",
      });
      return serverError();
    }

    const conversation = data as ConversationDto;

    await audit({
      actor: auth.session,
      action: "agent_conversation_create",
      entityType: "agent_conversations",
      entityId: conversation.id,
      summary: "Conversa criada no agente de IA.",
      metadata: {},
    });

    return ok({ conversation }, { status: 201 });
  } catch (err) {
    log.error("agent.conversation_create_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return serverError();
  }
}
