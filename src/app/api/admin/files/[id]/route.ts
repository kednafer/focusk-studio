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
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-files";

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    category: z.string().trim().max(60).nullable().optional(),
    status: z.enum(["internal", "pending", "approved", "released"]).optional(),
    is_visible_to_client: z.boolean().optional(),
    /** Atalho da UI: libera ao cliente (visível + liberado). */
    release: z.boolean().optional(),
  })
  .partial();

type Ctx = { params: Promise<{ id: string }> };

/**
 * Atualiza um arquivo.
 *
 * Regras de estado:
 *   - `status: "pending"` cria um pedido de aprovação (se ainda não houver);
 *   - `release: true` marca visível ao cliente e define status "released";
 *   - alterações refletem na área do cliente assim que a página recarrega.
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = validate(patchSchema, body.body);
  if (!parsed.ok) return parsed.response;

  const data = parsed.data;
  const db = dbResult.db;

  const updates: Record<string, unknown> = {};
  if (data.name !== undefined) updates.name = data.name;
  if (data.description !== undefined) updates.description = data.description;
  if (data.category !== undefined) updates.category = data.category;
  if (data.is_visible_to_client !== undefined) {
    updates.is_visible_to_client = data.is_visible_to_client;
  }

  let nextStatus = data.status;
  if (data.release === true) {
    updates.is_visible_to_client = true;
    nextStatus = "released";
  }
  if (nextStatus !== undefined) updates.status = nextStatus;

  if (Object.keys(updates).length === 0) {
    return fail("Nenhuma alteração enviada.", 422);
  }

  try {
    const current = await db
      .from("files")
      .select("id, name, project_id, client_id, is_visible_to_client, status")
      .eq("id", idResult.id)
      .maybeSingle();
    if (current.error) return crash(current.error, "files.update");
    if (!current.data) return notFound("Arquivo");

    const { data: row, error } = await db
      .from("files")
      .update(updates)
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "files.update");
    if (!row) return notFound("Arquivo");

    // Status "pending" sempre gera um pedido de aprovação (um por vez).
    if (nextStatus === "pending") {
      const existing = await db
        .from("approvals")
        .select("id")
        .eq("file_id", idResult.id)
        .eq("status", "pending")
        .maybeSingle();
      if (existing.error) {
        log.error("files.update.approval_lookup", { error: existing.error.message });
      } else if (!existing.data) {
        const { error: approvalError } = await db.from("approvals").insert({
          file_id: idResult.id,
          project_id: current.data.project_id as string,
          client_id: (current.data.client_id as string | null) ?? null,
          status: "pending",
          requested_by: guard.session.id,
        });
        if (approvalError) {
          log.error("files.update.approval", { error: approvalError.message });
        }
      }
    }

    const summary = data.release
      ? `Arquivo “${row.name as string}” liberado ao cliente.`
      : nextStatus === "pending"
        ? `Arquivo “${row.name as string}” enviado para aprovação.`
        : `Arquivo “${row.name as string}” atualizado.`;

    await audit({
      actor: guard.session,
      action: data.release ? "release" : "update",
      entityType: "file",
      entityId: idResult.id,
      summary,
      metadata: { fields: Object.keys(updates) },
    });

    return ok({ file: row });
  } catch (err) {
    return crash(err, "files.update");
  }
}

/** Exclui o registro e apaga todos os objetos do storage. */
export async function DELETE(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const db = dbResult.db;

  try {
    const file = await db
      .from("files")
      .select("id, name, storage_path, project_id")
      .eq("id", idResult.id)
      .maybeSingle();
    if (file.error) return crash(file.error, "files.delete");
    if (!file.data) return notFound("Arquivo");

    const versions = await db
      .from("file_versions")
      .select("storage_path")
      .eq("file_id", idResult.id);
    if (versions.error) return crash(versions.error, "files.delete");

    const paths = Array.from(
      new Set([
        file.data.storage_path as string,
        ...(versions.data ?? []).map((row) => row.storage_path as string),
      ]),
    );

    let storageCleanup = true;
    try {
      const storage = supabaseAdmin();
      const removed = await storage.storage.from(BUCKET).remove(paths);
      if (removed.error) {
        storageCleanup = false;
        log.warn("files.delete.storage", { error: removed.error.message });
      }
    } catch {
      storageCleanup = false;
      log.warn("files.delete.storage", { error: "storage indisponível" });
    }

    const { error } = await db.from("files").delete().eq("id", idResult.id);
    if (error) return crash(error, "files.delete");

    await audit({
      actor: guard.session,
      action: "delete",
      entityType: "file",
      entityId: idResult.id,
      summary: `Arquivo “${file.data.name as string}” excluído.`,
      metadata: {
        project_id: file.data.project_id as string,
        storage_paths: paths.length,
        storage_cleanup: storageCleanup,
      },
    });

    return ok({ deleted: true, storage_cleanup: storageCleanup });
  } catch (err) {
    return crash(err, "files.delete");
  }
}
