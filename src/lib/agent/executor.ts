/**
 * Executor das ações do agente.
 *
 * Fluxo obrigatório:
 *   proposed → (confirmação EXPLÍCITA da administradora) → confirmed
 *             → execução pelo backend autenticado → executed | failed
 *   proposed → cancelled
 *
 * A confirmação é transição atômica (update condicional em `status='proposed'`),
 * para que duas confirmações simultâneas não executem duas vezes. Cada
 * transição é registrada em `audit_logs` com data e responsável.
 */

import "server-only";
import { audit, log } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { SessionUser } from "@/lib/auth";
import type { AgentActionStatus } from "@/lib/types";
import {
  findFile,
  findFolder,
  findProject,
  folderPath,
  safeFolderName,
  type Admin,
} from "@/lib/agent/db";
import { getAction } from "@/lib/agent/proposal";
import type { AgentActionRow } from "@/lib/agent/types";

export type ExecutorResult =
  | { ok: true; action: AgentActionRow }
  | { ok: false; action: AgentActionRow | null; message: string; status: number };

type PerformResult =
  | { ok: true; result: Record<string, unknown> }
  | { ok: false; error: string };

const STATUS_LABEL: Record<AgentActionStatus, string> = {
  proposed: "proposta",
  confirmed: "confirmada",
  executed: "executada",
  failed: "falhou",
  cancelled: "cancelada",
};

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/**
 * Confirma (transição condicional) e executa a operação.
 * Em falha de execução grava `status='failed'` com o erro em `result`.
 */
export async function confirmAndExecute(
  actionId: string,
  session: SessionUser,
): Promise<ExecutorResult> {
  const action = await getAction(actionId);
  if (!action) {
    return { ok: false, action: null, message: "Ação não encontrada.", status: 404 };
  }
  if (action.status !== "proposed") {
    return {
      ok: false,
      action,
      message: `Esta ação já está ${STATUS_LABEL[action.status]} e não pode ser confirmada novamente.`,
      status: 409,
    };
  }

  const admin = supabaseAdmin();
  const confirmedAt = new Date().toISOString();

  const { data: confirmed, error: confirmError } = await admin
    .from("agent_actions")
    .update({ status: "confirmed", confirmed_at: confirmedAt })
    .eq("id", actionId)
    .eq("status", "proposed")
    .select("*")
    .single();

  if (confirmError || !confirmed) {
    log.warn("agent.action_confirm_conflict", { actionId });
    return {
      ok: false,
      action,
      message:
        "Não foi possível confirmar: o estado desta ação mudou (outra confirmação em andamento). Atualize a lista.",
      status: 409,
    };
  }

  const confirmedAction = confirmed as AgentActionRow;

  await audit({
    actor: session,
    action: "agent_action_confirmed",
    entityType: "agent_actions",
    entityId: actionId,
    summary: `Administradora confirmou a ação ${actionId} (${confirmedAction.proposal.operacao}).`,
    metadata: { operation: confirmedAction.proposal.operacao },
  });

  let outcome: PerformResult;
  try {
    outcome = await perform(confirmedAction, session);
  } catch (err) {
    outcome = {
      ok: false,
      error: err instanceof Error ? err.message : "Erro desconhecido ao executar.",
    };
  }

  const finishedAt = new Date().toISOString();
  const status: AgentActionStatus = outcome.ok ? "executed" : "failed";
  const result: Record<string, unknown> = outcome.ok
    ? { ...outcome.result, actor: session.id, at: finishedAt }
    : {
        error: truncate(outcome.error, 500),
        actor: session.id,
        at: finishedAt,
      };

  const { data: finished, error: finishError } = await admin
    .from("agent_actions")
    .update({
      status,
      result,
      ...(outcome.ok ? { executed_at: finishedAt } : {}),
    })
    .eq("id", actionId)
    .select("*")
    .single();

  if (finishError || !finished) {
    log.error("agent.action_result_persist_failed", { actionId, status });
    return {
      ok: false,
      action: confirmedAction,
      message: `A operação foi ${STATUS_LABEL[status]}, mas não consegui registrar o resultado. Consulte a auditoria.`,
      status: 500,
    };
  }

  const finalAction = finished as AgentActionRow;

  await audit({
    actor: session,
    action: outcome.ok ? "agent_action_executed" : "agent_action_failed",
    entityType: "agent_actions",
    entityId: actionId,
    summary: outcome.ok
      ? `Agente executou: ${finalAction.proposal.operacao} — ${
          finalAction.proposal.arquivo ?? finalAction.proposal.pasta ?? finalAction.proposal.projeto ?? ""
        }`
      : `Agente falhou ao executar ${finalAction.proposal.operacao}: ${truncate(outcome.error, 200)}`,
    metadata: {
      operation: finalAction.proposal.operacao,
      status,
      clientId: finalAction.client_id,
      projectId: finalAction.project_id,
    },
  });

  return { ok: true, action: finalAction };
}

/** Cancela uma proposta que ainda não foi confirmada. */
export async function cancelAction(
  actionId: string,
  session: SessionUser,
): Promise<ExecutorResult> {
  const action = await getAction(actionId);
  if (!action) {
    return { ok: false, action: null, message: "Ação não encontrada.", status: 404 };
  }
  if (action.status !== "proposed") {
    return {
      ok: false,
      action,
      message: `Só é possível cancelar ações propostas. Esta está ${STATUS_LABEL[action.status]}.`,
      status: 409,
    };
  }

  const admin = supabaseAdmin();
  const { data: cancelled, error } = await admin
    .from("agent_actions")
    .update({ status: "cancelled" })
    .eq("id", actionId)
    .eq("status", "proposed")
    .select("*")
    .single();

  if (error || !cancelled) {
    return {
      ok: false,
      action,
      message: "Não foi possível cancelar: o estado desta ação mudou. Atualize a lista.",
      status: 409,
    };
  }

  await audit({
    actor: session,
    action: "agent_action_cancelled",
    entityType: "agent_actions",
    entityId: actionId,
    summary: `Administradora cancelou a ação ${actionId} (${action.proposal.operacao}).`,
    metadata: { operation: action.proposal.operacao },
  });

  return { ok: true, action: cancelled as AgentActionRow };
}

/* ---------------------------------------------------------------------------
   Operações — sempre revalidam existência e pertencimento na hora da execução
   ------------------------------------------------------------------------- */

async function perform(
  action: AgentActionRow,
  _session: SessionUser,
): Promise<PerformResult> {
  const admin = supabaseAdmin();

  switch (action.proposal.operacao) {
    case "criar_pasta":
      return performCreateFolder(admin, action, _session);
    case "enviar":
      return performSend(admin, action, _session);
    case "substituir":
      return performReplace(admin, action, _session);
    case "excluir":
      return performDelete(admin, action);
    case "liberar":
      return performRelease(admin, action);
    case "mover":
      return performMove(admin, action);
    case "consulta":
      return {
        ok: true,
        result: { summary: "Consulta — nenhuma alteração foi realizada." },
      };
    default:
      return { ok: false, error: "Operação não suportada." };
  }
}

async function performCreateFolder(
  admin: Admin,
  action: AgentActionRow,
  session: SessionUser,
): Promise<PerformResult> {
  const refs = action.proposal.refs;
  const projectId = refs.projectId;
  if (!projectId) return { ok: false, error: "Proposta sem projeto associado." };

  const project = await findProject(admin, projectId);
  if (!project) return { ok: false, error: "O projeto não existe mais." };

  let parentPath: string | null = null;
  if (refs.parentFolderId) {
    const parent = await findFolder(admin, refs.parentFolderId);
    if (!parent || parent.project_id !== project.id) {
      return { ok: false, error: "A pasta pai não pertence mais a este projeto." };
    }
    parentPath = parent.path;
  }

  const rawName = action.proposal.nome ?? action.proposal.pasta ?? "";
  const name = safeFolderName(rawName);
  if (!name) return { ok: false, error: "Nome da pasta ausente na proposta." };

  const path = folderPath(parentPath, name);
  const { data: duplicate, error: dupError } = await admin
    .from("folders")
    .select("id")
    .eq("project_id", project.id)
    .eq("path", path)
    .maybeSingle();
  if (dupError) return { ok: false, error: `Falha ao verificar pastas: ${dupError.message}` };
  if (duplicate) return { ok: false, error: `Já existe uma pasta em ${path}.` };

  const { data: created, error } = await admin
    .from("folders")
    .insert({
      project_id: project.id,
      parent_id: refs.parentFolderId ?? null,
      name,
      path,
      created_by: session.id,
    })
    .select("id, path")
    .single();

  if (error || !created) {
    return { ok: false, error: `Falha ao criar a pasta: ${error?.message ?? "sem dados."}` };
  }

  return {
    ok: true,
    result: {
      summary: `Pasta “${name}” criada em ${path}.`,
      folderId: created.id,
      path: created.path,
    },
  };
}

async function performSend(
  admin: Admin,
  action: AgentActionRow,
  session: SessionUser,
): Promise<PerformResult> {
  const refs = action.proposal.refs;
  const projectId = refs.projectId;
  if (!projectId) return { ok: false, error: "Proposta sem projeto associado." };

  const project = await findProject(admin, projectId);
  if (!project) return { ok: false, error: "O projeto não existe mais." };

  const targetFolderId = refs.targetFolderId ?? refs.folderId ?? null;
  if (targetFolderId) {
    const folder = await findFolder(admin, targetFolderId);
    if (!folder || folder.project_id !== project.id) {
      return { ok: false, error: "A pasta de destino não pertence mais a este projeto." };
    }
  }

  // Arquivo existente: anexar/atualizar metadados.
  if (refs.fileId) {
    const file = await findFile(admin, refs.fileId);
    if (!file) return { ok: false, error: "O arquivo não existe mais." };
    if (file.project_id !== project.id) {
      return { ok: false, error: "O arquivo pertence a outro projeto." };
    }

    const patch: Record<string, unknown> = {};
    if (targetFolderId) patch.folder_id = targetFolderId;
    if (action.proposal.categoria) patch.category = action.proposal.categoria;
    if (action.proposal.descricao) patch.description = action.proposal.descricao;

    if (Object.keys(patch).length > 0) {
      const { error } = await admin.from("files").update(patch).eq("id", file.id);
      if (error) return { ok: false, error: `Falha ao anexar o arquivo: ${error.message}` };
    }

    return {
      ok: true,
      result: {
        summary: `Arquivo “${file.name}” anexado${
          refs.targetFolderId ? " na pasta indicada" : " ao projeto"
        }.`,
        fileId: file.id,
      },
    };
  }

  // Novo registro de arquivo: exige caminho e nome explícitos.
  if (refs.storagePath && action.proposal.nome) {
    const { error } = await admin.from("files").insert({
      project_id: project.id,
      folder_id: targetFolderId,
      client_id: refs.clientId ?? project.client_id ?? null,
      name: action.proposal.nome,
      description: action.proposal.descricao ?? null,
      category: action.proposal.categoria ?? null,
      storage_bucket: "client-files",
      storage_path: refs.storagePath,
      mime_type: refs.mimeType ?? null,
      size_bytes: refs.sizeBytes ?? 0,
      status: "internal",
      is_visible_to_client: action.proposal.visivelAoCliente,
      uploaded_by: session.id,
      current_version: 1,
    });

    if (error) return { ok: false, error: `Falha ao registrar o arquivo: ${error.message}` };

    return {
      ok: true,
      result: {
        summary: `Arquivo “${action.proposal.nome}” registrado no projeto ${project.name}.`,
        storagePath: refs.storagePath,
      },
    };
  }

  return {
    ok: false,
    error: "A proposta não tem arquivo associado (nem fileId nem storagePath).",
  };
}

async function performReplace(
  admin: Admin,
  action: AgentActionRow,
  session: SessionUser,
): Promise<PerformResult> {
  const refs = action.proposal.refs;
  if (!refs.fileId || !refs.storagePath) {
    return { ok: false, error: "Proposta incompleta: arquivo ou novo conteúdo ausente." };
  }

  const file = await findFile(admin, refs.fileId);
  if (!file) return { ok: false, error: "O arquivo não existe mais." };

  const nextVersion = file.current_version + 1;

  const { error: insertError } = await admin.from("file_versions").insert({
    file_id: file.id,
    version: nextVersion,
    storage_path: refs.storagePath,
    mime_type: refs.mimeType ?? null,
    size_bytes: refs.sizeBytes ?? 0,
    note: refs.note ?? null,
    created_by: session.id,
  });
  if (insertError) {
    return { ok: false, error: `Falha ao registrar a nova versão: ${insertError.message}` };
  }

  const { data: updated, error: updateError } = await admin
    .from("files")
    .update({ current_version: nextVersion })
    .eq("id", file.id)
    .eq("current_version", file.current_version)
    .select("id, current_version");

  if (updateError || !updated || updated.length === 0) {
    // Compensa: remove a versão recém-criada para não deixar registro órfão.
    await admin
      .from("file_versions")
      .delete()
      .eq("file_id", file.id)
      .eq("version", nextVersion);
    return {
      ok: false,
      error:
        "Não foi possível atualizar a versão do arquivo (outra alteração em andamento). Nada foi substituído.",
    };
  }

  return {
    ok: true,
    result: {
      summary: `Versão v${nextVersion} de “${file.name}” registrada e agora é a atual.`,
      fileId: file.id,
      version: nextVersion,
    },
  };
}

async function performDelete(
  admin: Admin,
  action: AgentActionRow,
): Promise<PerformResult> {
  const fileId = action.proposal.refs.fileId;
  if (!fileId) return { ok: false, error: "Proposta sem arquivo associado." };

  const file = await findFile(admin, fileId);
  if (!file) return { ok: false, error: "O arquivo não existe mais." };

  const { error } = await admin.from("files").delete().eq("id", file.id);
  if (error) return { ok: false, error: `Falha ao excluir o arquivo: ${error.message}` };

  return {
    ok: true,
    result: {
      summary: `Arquivo “${file.name}” excluído do projeto (registro e versões). O objeto no storage não é removido automaticamente.`,
      fileId: file.id,
    },
  };
}

async function performRelease(
  admin: Admin,
  action: AgentActionRow,
): Promise<PerformResult> {
  const fileId = action.proposal.refs.fileId;
  if (!fileId) return { ok: false, error: "Proposta sem arquivo associado." };

  const file = await findFile(admin, fileId);
  if (!file) return { ok: false, error: "O arquivo não existe mais." };

  const visible = action.proposal.visivelAoCliente;
  const { data: updated, error } = await admin
    .from("files")
    .update({ status: "released", is_visible_to_client: visible })
    .eq("id", file.id)
    .select("id, status");

  if (error || !updated || updated.length === 0) {
    return { ok: false, error: `Falha ao liberar o arquivo: ${error?.message ?? "nada atualizado."}` };
  }

  return {
    ok: true,
    result: {
      summary: `Arquivo “${file.name}” liberado ao cliente${
        visible ? " e visível na área do cliente" : " sem alterar a visibilidade"
      }.`,
      fileId: file.id,
    },
  };
}

async function performMove(
  admin: Admin,
  action: AgentActionRow,
): Promise<PerformResult> {
  const fileId = action.proposal.refs.fileId;
  const categoria = action.proposal.categoria;
  if (!fileId) return { ok: false, error: "Proposta sem arquivo associado." };
  if (!categoria) return { ok: false, error: "Proposta sem categoria definida." };

  const file = await findFile(admin, fileId);
  if (!file) return { ok: false, error: "O arquivo não existe mais." };

  const previous = file.category ?? "sem categoria";
  const { data: updated, error } = await admin
    .from("files")
    .update({ category: categoria })
    .eq("id", file.id)
    .select("id, category");

  if (error || !updated || updated.length === 0) {
    return { ok: false, error: `Falha ao mudar a categoria: ${error?.message ?? "nada atualizado."}` };
  }

  return {
    ok: true,
    result: {
      summary: `Categoria de “${file.name}” alterada de ${previous} para “${categoria}”.`,
      fileId: file.id,
    },
  };
}
