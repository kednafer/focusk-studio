import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, fail, log, ok, parseBody } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { FileStatus } from "@/lib/types";
import { forbiddenResource, guardClientApi, scopeOrForbidden } from "../../../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  id: z.uuid("Identificador de aprovação inválido."),
});

const decisionSchema = z
  .object({
    decision: z.enum(["approved", "changes_requested"]),
    comment: z.string().trim().max(2000, "Comentário muito longo.").optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "changes_requested" && (value.comment?.length ?? 0) < 5) {
      ctx.addIssue({
        code: "custom",
        path: ["comment"],
        message: "Descreva o ajuste que você precisa.",
      });
    }
  });

type ApprovalRow = {
  id: string;
  file_id: string;
  project_id: string;
  client_id: string | null;
  status: string;
  comment: string | null;
};

/**
 * POST /api/client/approvals/[id]/decision
 * Body: { decision: 'approved' | 'changes_requested', comment? }
 *
 * Grava `decided_by`/`decided_at`, atualiza o status do arquivo para
 * `approved` ou `internal` e registra auditoria. Tudo filtrado por `client_id`.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardClientApi(request, {
    scope: "approval-decision",
    limit: 10,
    windowMs: 60_000,
  });
  if (!guard.ok) return guard.response;

  const scope = scopeOrForbidden(guard.session);
  if (scope instanceof NextResponse) return scope;

  const { id } = await params;
  const parsedId = paramsSchema.safeParse({ id });
  if (!parsedId.success) return forbiddenResource();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Corpo da requisição inválido.", 400);
  }

  const decision = parseBody(decisionSchema, body);
  if (!decision) return fail("Revise os campos e envie novamente.", 422);

  try {
    const admin = supabaseAdmin();

    const { data: existing, error: lookupError } = await admin
      .from("approvals")
      .select("id, file_id, project_id, client_id, status, comment")
      .eq("id", parsedId.data.id)
      .eq("client_id", scope.clientId)
      .maybeSingle();

    if (lookupError) {
      log.error("client.decision.lookup_failed", { error: lookupError.message });
      return fail("Não foi possível consultar a aprovação agora.", 500);
    }

    // Mesma resposta para "não existe" e "não é seu": 403 sem vazamento.
    if (!existing) return forbiddenResource();

    const approval = existing as ApprovalRow;
    if (approval.status !== "pending") {
      return fail("Esta aprovação já foi decidida.", 409);
    }

    const decidedAt = new Date().toISOString();

    const { data: updated, error: updateError } = await admin
      .from("approvals")
      .update({
        status: decision.decision,
        comment: decision.comment ?? approval.comment,
        decided_by: guard.session.id,
        decided_at: decidedAt,
      })
      .eq("id", approval.id)
      .eq("client_id", scope.clientId)
      .eq("status", "pending")
      .select("id, status");

    if (updateError) {
      log.error("client.decision.update_failed", { error: updateError.message });
      return fail("Não foi possível registrar sua decisão agora. Tente novamente.", 500);
    }

    if (!updated || updated.length === 0) {
      return fail("Esta aprovação já foi decidida.", 409);
    }

    const nextFileStatus: FileStatus =
      decision.decision === "approved" ? "approved" : "internal";

    const { error: fileError } = await admin
      .from("files")
      .update({ status: nextFileStatus })
      .eq("id", approval.file_id)
      .eq("client_id", scope.clientId);

    const fileStatusUpdated = !fileError;
    if (fileError) {
      // A decisão já está gravada; não se falha a operação inteira por isso.
      log.warn("client.decision.file_status_failed", { error: fileError.message });
    }

    await audit({
      actor: guard.session,
      action: "client_approval_decision",
      entityType: "approvals",
      entityId: approval.id,
      summary:
        decision.decision === "approved"
          ? "Cliente aprovou o arquivo"
          : "Cliente pediu ajustes no arquivo",
      metadata: {
        decision: decision.decision,
        fileId: approval.file_id,
        projectId: approval.project_id,
        fileStatus: nextFileStatus,
        fileStatusUpdated,
      },
    });

    log.info("client.decision.recorded", {
      approvalId: approval.id,
      decision: decision.decision,
      fileStatusUpdated,
    });

    return ok({
      approval: {
        id: approval.id,
        status: decision.decision,
        decidedAt,
      },
      fileStatus: nextFileStatus,
      fileStatusUpdated,
      message:
        decision.decision === "approved"
          ? "Aprovação registrada. Obrigado!"
          : "Pedido de ajustes registrado. A estúdio vai retomar com você.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    log.error("client.decision.exception", { error: message || "unknown" });
    return fail(
      /SERVICE_ROLE/i.test(message)
        ? "Decisão indisponível: o servidor está sem SUPABASE_SERVICE_ROLE_KEY."
        : "Erro interno ao registrar sua decisão.",
      /SERVICE_ROLE/i.test(message) ? 503 : 500,
    );
  }
}
