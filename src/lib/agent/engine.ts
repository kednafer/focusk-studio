/**
 * Motor do agente: interpreta a instrução, conversa com o modelo e registra
 * a troca em `agent_conversations` / `agent_messages`.
 *
 * Ordem:
 *  1. configuração de IA verificada (sem chave → NotConfiguredError, nada simulado);
 *  2. mensagem da administradora persistida;
 *  3. interpretador determinístico (planner) — dúvida/ambiguidade vira UMA
 *     pergunta curta, sem chamar o modelo;
 *  4. loop de conversa com ferramentas (leitura imediata, escrita como proposta);
 *  5. resposta persistida + título automático + auditoria.
 */

import "server-only";
import { audit, log } from "@/lib/api";
import { env } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { SessionUser } from "@/lib/auth";
import type { AgentConversation } from "@/lib/types";
import {
  requireAIConfig,
  runChat,
  type LlmMessage,
  type LlmToolCall,
} from "@/lib/agent/llm";
import { planInstruction, type PlanResolution } from "@/lib/agent/planner";
import { agentTools, getTool, type ToolContext } from "@/lib/agent/tools";
import type {
  AgentActionRow,
  ConversationDto,
  MessageDto,
  ToolCallRecord,
} from "@/lib/agent/types";

export type AgentRunResult = {
  reply: string;
  conversation: ConversationDto;
  assistantMessage: MessageDto;
  proposals: AgentActionRow[];
};

type Admin = ReturnType<typeof supabaseAdmin>;

const HISTORY_LIMIT = 16;
const DEFAULT_TITLE = "Nova conversa";

export async function runAgent(input: {
  session: SessionUser;
  conversation: AgentConversation;
  userText: string;
}): Promise<AgentRunResult> {
  // 1. Sem chave válida → erro tipado; a UI mostra como configurar.
  const config = requireAIConfig();

  const admin = supabaseAdmin();
  const { session, conversation, userText } = input;

  // 2. Persiste a solicitação.
  const { data: userRow, error: userError } = await admin
    .from("agent_messages")
    .insert({
      conversation_id: conversation.id,
      role: "user",
      content: userText,
    })
    .select("*")
    .single();

  if (userError || !userRow) {
    throw new Error(
      `Não consegui salvar sua mensagem no histórico: ${userError?.message ?? "sem dados."}`,
    );
  }

  // 3. Interpretação determinística: dúvida/ambiguidade → uma pergunta curta.
  const plan = await planInstruction(userText);

  if (plan.kind === "question") {
    const assistantMessage = await persistAssistant(
      admin,
      conversation.id,
      plan.question,
      [],
    );
    const updated = await touchConversation(admin, conversation, userText);
    return {
      reply: plan.question,
      conversation: updated,
      assistantMessage,
      proposals: [],
    };
  }

  // 4. Histórico recente + prompt de sistema com o contexto resolvido.
  const history = await loadHistory(admin, conversation.id);
  const resolution = plan.kind === "plan" ? plan.resolution : null;
  const system = buildSystemPrompt(resolution);

  const toolContext: ToolContext = {
    adminId: session.id,
    conversationId: conversation.id,
    plan: resolution,
  };
  const proposalIds: string[] = [];

  const chat = await runChat({
    config,
    system,
    messages: history,
    tools: agentTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    })),
    executeTool: async (call: LlmToolCall) => {
      const tool = getTool(call.name);
      if (!tool) {
        return `Ferramenta desconhecida: ${call.name}. Use apenas as ferramentas disponíveis.`;
      }
      const outcome = await tool.run(call.arguments, toolContext);
      if (outcome.proposalId) proposalIds.push(outcome.proposalId);
      return outcome.content;
    },
  });

  // 5. Persiste a resposta (com as ferramentas usadas) e atualiza a conversa.
  const assistantMessage = await persistAssistant(
    admin,
    conversation.id,
    chat.text,
    chat.toolCalls,
  );
  const updated = await touchConversation(admin, conversation, userText);

  const proposals = await loadActions(admin, proposalIds);

  await audit({
    actor: session,
    action: "agent_message",
    entityType: "agent_conversations",
    entityId: conversation.id,
    summary: `Agente respondeu no chat (${chat.toolCalls.length} chamada(s) de ferramenta, ${proposals.length} proposta(s)).`,
    metadata: {
      tools: chat.toolCalls.map((call) => call.name),
      proposals: proposals.length,
    },
  });

  return { reply: chat.text, conversation: updated, assistantMessage, proposals };
}

/* ---------------------------------------------------------------------------
   Persistência
   ------------------------------------------------------------------------- */

async function persistAssistant(
  admin: Admin,
  conversationId: string,
  content: string,
  toolCalls: ToolCallRecord[],
): Promise<MessageDto> {
  const { data, error } = await admin
    .from("agent_messages")
    .insert({
      conversation_id: conversationId,
      role: "assistant",
      content,
      tool_calls: toolCalls,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      `Não consegui salvar a resposta no histórico: ${error?.message ?? "sem dados."}`,
    );
  }

  return data as MessageDto;
}

/** Título automático a partir da primeira mensagem + `updated_at` fresco. */
async function touchConversation(
  admin: Admin,
  conversation: AgentConversation,
  userText: string,
): Promise<ConversationDto> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (conversation.title === DEFAULT_TITLE) patch.title = buildTitle(userText);

  const { data, error } = await admin
    .from("agent_conversations")
    .update(patch)
    .eq("id", conversation.id)
    .select("id, title, created_at, updated_at")
    .single();

  if (error || !data) {
    log.warn("agent.conversation_touch_failed", { conversationId: conversation.id });
    return {
      id: conversation.id,
      title: conversation.title,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
    };
  }

  return data as ConversationDto;
}

function buildTitle(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return DEFAULT_TITLE;
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean;
}

async function loadHistory(admin: Admin, conversationId: string): Promise<LlmMessage[]> {
  const { data, error } = await admin
    .from("agent_messages")
    .select("role, content, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  if (error) {
    throw new Error(`Não consegui ler o histórico da conversa: ${error.message}`);
  }

  const rows = ((data ?? []) as Array<{ role: string; content: string }>)
    .filter((row) => row.role === "user" || row.role === "assistant")
    .reverse();

  const messages: LlmMessage[] = rows.map((row) =>
    row.role === "user"
      ? { role: "user", content: row.content }
      : { role: "assistant", content: row.content, toolCalls: [] },
  );

  // O provedor exige que a conversa comece com mensagem do usuário.
  while (messages.length > 0 && messages[0].role !== "user") messages.shift();

  return messages;
}

async function loadActions(
  admin: Admin,
  ids: string[],
): Promise<AgentActionRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await admin
    .from("agent_actions")
    .select("*")
    .in("id", ids);
  if (error || !data) {
    log.warn("agent.actions_load_failed", { count: ids.length });
    return [];
  }
  return data as AgentActionRow[];
}

/* ---------------------------------------------------------------------------
   Prompt de sistema
   ------------------------------------------------------------------------- */

function buildSystemPrompt(resolution: PlanResolution | null): string {
  const lines = [
    "Você é o agente de IA privado do painel administrativo do FOCUSK STUDIO. Quem conversa com você é somente a administradora do estúdio.",
    "",
    "Regras obrigatórias:",
    "- Responda em português do Brasil, curto e direto, sem enrolação.",
    "- Use as ferramentas de leitura (list_clients, list_projects, list_folders, list_files, find_file, query_pending, query_delivered) antes de responder sobre dados do banco. Nunca invente clientes, projetos, arquivos, IDs ou números.",
    "- Você NUNCA executa alterações. Para criar pasta, anexar/enviar arquivo, substituir versão, mudar categoria, liberar ao cliente ou excluir, chame a ferramenta correspondente: ela registra uma PROPOSTA de ação.",
    "- Após registrar uma proposta, diga claramente que NADA foi executado e que a operação só roda depois da confirmação dela em “Ações propostas”.",
    "- Se uma ferramenta disser que nenhum arquivo foi localizado, responda com uma única pergunta: qual arquivo usar. Nunca sugira arquivos que não existem.",
    "- Não prometa envio, substituição, liberação ou exclusão antes de o sistema confirmar a execução.",
    "- Jamais exponha chaves, senhas, tokens ou credenciais.",
  ];

  if (resolution) {
    lines.push("", "Contexto já resolvido pelo interpretador (use os IDs exatos):");
    lines.push(`- operação pretendida: ${resolution.operation}`);
    if (resolution.client) {
      lines.push(`- cliente: ${resolution.client.name} (id ${resolution.client.id})`);
    }
    if (resolution.project) {
      lines.push(`- projeto: ${resolution.project.name} (id ${resolution.project.id})`);
    }
    if (resolution.folder) {
      lines.push(`- pasta citada: ${resolution.folder.name} (id ${resolution.folder.id})`);
    }
    if (resolution.file) {
      lines.push(`- arquivo citado: ${resolution.file.name} (id ${resolution.file.id})`);
    }
    if (resolution.category) {
      lines.push(`- categoria citada: ${resolution.category.name}`);
    }
    if (resolution.folderName) {
      lines.push(`- nome da pasta a criar: ${resolution.folderName}`);
    }
  } else {
    lines.push(
      "",
      "Nenhum cliente, projeto ou arquivo foi identificado no texto. Pergunte o que faltar antes de propor qualquer ação.",
    );
  }

  return lines.join("\n");
}

/* ---------------------------------------------------------------------------
   Erros seguros para a API (nunca vaza segredo configurado)
   ------------------------------------------------------------------------- */

export function safeErrorMessage(err: unknown): string {
  let message =
    err instanceof Error ? err.message : "Erro interno ao executar o agente.";

  for (const secret of [env.aiApiKey, env.serviceRoleKey]) {
    if (secret) message = message.split(secret).join("[ocultado]");
  }

  return message.slice(0, 300);
}
