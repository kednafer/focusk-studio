import { z } from "zod";
import { audit, fail, log, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  notFound,
  readId,
  readJson,
  validate,
} from "@/lib/data/admin-api";

export const dynamic = "force-dynamic";

const decisionSchema = z.object({
  decision: z.enum(["approved", "changes_requested"]),
  comment: z.string().trim().max(1200).nullable().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

/**
 * Registra a decisão sobre um pedido de aprovação.
 *
 * Uma decisão só vale para pedidos ainda pendentes: repetir a ação devolve
 * 409 e preserva o histórico original.
 */
export async function POST(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = validate(decisionSchema, body.body);
  if (!parsed.ok) return parsed.response;

  const db = dbResult.db;
  const { decision, comment } = parsed.data;

  try {
    const approval = await db
      .from("approvals")
      .select("id, file_id, project_id, client_id, status")
      .eq("id", idResult.id)
      .maybeSingle();
    if (approval.error) return crash(approval.error, "approvals.decision");
    if (!approval.data) return notFound("Pedido de aprovação");

    if (approval.data.status !== "pending") {
      return fail(
        "Este pedido já foi decidido. Recarregue a página para ver o resultado atual.",
        409,
      );
    }

    const now = new Date().toISOString();
    const { data: row, error } = await db
      .from("approvals")
      .update({
        status: decision,
        comment: comment ?? null,
        decided_by: guard.session.id,
        decided_at: now,
      })
      .eq("id", idResult.id)
      .eq("status", "pending")
      .select()
      .maybeSingle();

    if (error) return crash(error, "approvals.decision");
    if (!row) {
      return fail("Este pedido já foi decidido por outra operação.", 409);
    }

    // Aprovação concluída reflete na situação do arquivo.
    if (decision === "approved") {
      const { error: fileError } = await db
        .from("files")
        .update({ status: "approved" })
        .eq("id", approval.data.file_id as string)
        .eq("status", "pending");
      if (fileError) {
        log.warn("approvals.decision.file_status", { error: fileError.message });
      }
    }

    await audit({
      actor: guard.session,
      action: decision === "approved" ? "approve" : "reject",
      entityType: "approval",
      entityId: idResult.id,
      summary:
        decision === "approved"
          ? "Aprovação registrada."
          : "Pedido de ajustes registrado.",
      metadata: {
        file_id: approval.data.file_id as string,
        project_id: approval.data.project_id as string,
      },
    });

    return ok({ approval: row });
  } catch (err) {
    return crash(err, "approvals.decision");
  }
}
