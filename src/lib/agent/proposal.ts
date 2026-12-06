/**
 * Propostas de ação do agente.
 *
 * Uma proposta é gravada com status `proposed` e SÓ é executada depois que a
 * administradora confirma explicitamente (ver `executor.ts`).
 */

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { AgentActionStatus } from "@/lib/types";
import type { AgentActionRow, StoredProposal } from "@/lib/agent/types";

export type CreateProposalInput = {
  conversationId: string;
  adminId: string;
  actionType: string;
  proposal: StoredProposal;
  clientId?: string | null;
  projectId?: string | null;
};

/** Grava a proposta em `agent_actions` com status `proposed`. Nada executa aqui. */
export async function createProposal(
  input: CreateProposalInput,
): Promise<AgentActionRow> {
  const admin = supabaseAdmin();

  const { data, error } = await admin
    .from("agent_actions")
    .insert({
      conversation_id: input.conversationId,
      admin_id: input.adminId,
      action_type: input.actionType,
      status: "proposed" satisfies AgentActionStatus,
      proposal: input.proposal,
      client_id: input.clientId ?? null,
      project_id: input.projectId ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      `Falha ao registrar a proposta de ação: ${error?.message ?? "sem dados retornados."}`,
    );
  }

  return data as AgentActionRow;
}

export async function getAction(id: string): Promise<AgentActionRow | null> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("agent_actions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Falha ao consultar a ação: ${error.message}`);
  }
  return (data as AgentActionRow | null) ?? null;
}

export async function listActions(limit = 50): Promise<AgentActionRow[]> {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("agent_actions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Falha ao listar as ações: ${error.message}`);
  }
  return (data ?? []) as AgentActionRow[];
}
