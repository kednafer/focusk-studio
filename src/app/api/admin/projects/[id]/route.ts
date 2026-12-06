import { z } from "zod";
import { audit, fail, ok } from "@/lib/api";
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

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const patchSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    client_id: z.uuid().nullable().optional(),
    summary: z.string().trim().max(200).nullable().optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    category: z.string().trim().max(60).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    status: z
      .enum(["planning", "in_progress", "review", "delivered", "archived"])
      .optional(),
    accent_color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.")
      .nullable()
      .optional(),
    sort_order: z.number().int().min(0).max(999).optional(),
    started_at: z.string().regex(DATE, "Data inválida.").nullable().optional(),
    delivered_at: z.string().regex(DATE, "Data inválida.").nullable().optional(),
  })
  .partial();

type Ctx = { params: Promise<{ id: string }> };

/** Atualiza dados do projeto (publicação fica no endpoint próprio). */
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
  const updates: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) updates[key] = value;
  }

  if (Object.keys(updates).length === 0) {
    return fail("Nenhuma alteração enviada.", 422);
  }

  const db = dbResult.db;

  if ("client_id" in updates && updates.client_id) {
    const client = await db
      .from("clients")
      .select("id")
      .eq("id", updates.client_id as string)
      .maybeSingle();
    if (client.error) return crash(client.error, "projects.update");
    if (!client.data) return fail("Cliente informado não existe.", 422);
  }

  try {
    const { data: row, error } = await db
      .from("projects")
      .update(updates)
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "projects.update");
    if (!row) return notFound("Projeto");

    await audit({
      actor: guard.session,
      action: "update",
      entityType: "project",
      entityId: idResult.id,
      summary: `Projeto “${row.name as string}” atualizado.`,
      metadata: { fields: Object.keys(updates) },
    });

    return ok({ project: row });
  } catch (err) {
    return crash(err, "projects.update");
  }
}

/**
 * Arquivamento (nunca exclusão física): o projeto sai da esteira ativa, fica
 * oculto do portfólio e todo o histórico permanece disponível.
 */
export async function DELETE(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const db = dbResult.db;

  try {
    const { data: row, error } = await db
      .from("projects")
      .update({ status: "archived", published: false })
      .eq("id", idResult.id)
      .neq("status", "archived")
      .select()
      .maybeSingle();

    if (error) return crash(error, "projects.archive");

    if (!row) {
      const existing = await db
        .from("projects")
        .select("id")
        .eq("id", idResult.id)
        .maybeSingle();
      if (existing.error) return crash(existing.error, "projects.archive");
      if (!existing.data) return notFound("Projeto");
      return fail("Este projeto já está arquivado.", 409);
    }

    await audit({
      actor: guard.session,
      action: "archive",
      entityType: "project",
      entityId: idResult.id,
      summary: `Projeto “${row.name as string}” arquivado.`,
    });

    return ok({ project: row });
  } catch (err) {
    return crash(err, "projects.archive");
  }
}
