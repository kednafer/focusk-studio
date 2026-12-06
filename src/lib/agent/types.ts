/**
 * Tipos compartilhados do agente de IA.
 *
 * Este arquivo é INTENCIONALMENTE puro (sem `server-only`) para poder ser
 * importado pelos Client Components da interface de chat. Nenhum segredo,
 * nenhuma chave e nenhum cliente Supabase podem ser criados aqui.
 */

import type {
  AgentAction,
  AgentActionProposal,
  AgentMessage,
  AgentConversation,
} from "@/lib/types";

/**
 * IDs e parâmetros reais usados pelo executor.
 *
 * `AgentActionProposal` é o RESUMO exibido à administradora; `refs` guarda os
 * identificadores explícitos necessários para executar a operação depois da
 * confirmação. Nada aqui é presumido: se um ref faltar, o executor recusa.
 */
export interface ActionRefs {
  clientId?: string | null;
  projectId?: string | null;
  folderId?: string | null;
  fileId?: string | null;
  parentFolderId?: string | null;
  targetFolderId?: string | null;
  storagePath?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  note?: string | null;
}

/** Proposta gravada em `agent_actions.proposal` (resumo + referências). */
export interface StoredProposal extends AgentActionProposal {
  refs: ActionRefs;
}

/** Linha de `agent_actions` com a proposta no formato armazenado. */
export type AgentActionRow = Omit<AgentAction, "proposal"> & {
  proposal: StoredProposal;
};

/** Ferramenta executada pela IA durante uma resposta, para exibição. */
export interface ToolCallRecord {
  name: string;
  args: string;
}

export type ConversationDto = Pick<
  AgentConversation,
  "id" | "title" | "created_at" | "updated_at"
>;

export type MessageDto = Omit<AgentMessage, "tool_calls"> & {
  tool_calls: ToolCallRecord[];
};

export type ActionDto = AgentAction;
