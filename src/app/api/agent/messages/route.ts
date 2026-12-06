/**
 * POST /api/agent/messages
 * Recebe `{conversationId, content}`, roda o motor do agente e devolve a
 * resposta + eventuais ações propostas (nenhuma executada neste ponto).
 *
 * Sem chave de IA configurada responde 503 com `code: "not_configured"` e a
 * lista do que falta — a interface mostra instruções e NÃO simula resposta.
 */

import { z } from "zod";
import {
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
import { AIProviderError, NotConfiguredError } from "@/lib/agent/llm";
import { runAgent, safeErrorMessage } from "@/lib/agent/engine";
import type { AgentConversation } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  conversationId: z.uuid("ID de conversa inválido."),
  content: z
    .string()
    .trim()
    .min(1, "Escreva uma mensagem.")
    .max(4000, "Mensagem longa demais (máx. 4000 caracteres)."),
});

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  // Chamadas ao provedor de IA são caras: limite por IP.
  const limit = rateLimit(`agent-run:${clientIp(request)}`, 12, 60_000);
  if (!limit.allowed) {
    return fail(
      `Muitas mensagens em pouco tempo. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Corpo da requisição inválido.", 400);
  }

  const parsed = parseBody(schema, body);
  if (!parsed) return fail("Revise os campos e envie novamente.", 422);

  try {
    const admin = supabaseAdmin();

    const { data: conversation, error } = await admin
      .from("agent_conversations")
      .select("*")
      .eq("id", parsed.conversationId)
      .eq("admin_id", auth.session.id)
      .maybeSingle();

    if (error) {
      log.error("agent.message_run_failed", { error: error.message });
      return serverError();
    }
    if (!conversation) return fail("Conversa não encontrada.", 404);

    const result = await runAgent({
      session: auth.session,
      conversation: conversation as AgentConversation,
      userText: parsed.content,
    });

    return ok({
      conversation: result.conversation,
      assistantMessage: result.assistantMessage,
      proposals: result.proposals,
    });
  } catch (err) {
    if (err instanceof NotConfiguredError) {
      return fail(err.message, 503, {
        code: "not_configured",
        missing: err.missing,
      });
    }
    if (err instanceof AIProviderError) {
      log.error("agent.message_run_provider_error", {
        provider: err.provider,
        status: err.status,
      });
      return fail(err.message, 502, { code: "provider_error" });
    }

    log.error("agent.message_run_failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return fail(safeErrorMessage(err), 500);
  }
}
