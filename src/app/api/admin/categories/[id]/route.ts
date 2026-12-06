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

const patchSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    kind: z.enum(["project", "file"]).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.")
      .nullable()
      .optional(),
    sort_order: z.number().int().min(0).max(999).optional(),
    client_id: z.uuid().nullable().optional(),
  })
  .partial();

type Ctx = { params: Promise<{ id: string }> };

/** Atualiza uma categoria. */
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

  try {
    const { data: row, error } = await db
      .from("categories")
      .update(updates)
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return fail("Já existe uma categoria com esse nome neste escopo.", 409);
      }
      return crash(error, "categories.update");
    }
    if (!row) return notFound("Categoria");

    await audit({
      actor: guard.session,
      action: "update",
      entityType: "category",
      entityId: idResult.id,
      summary: `Categoria “${row.name as string}” atualizada.`,
      metadata: { fields: Object.keys(updates) },
    });

    return ok({ category: row });
  } catch (err) {
    return crash(err, "categories.update");
  }
}

/** Exclusão definitiva (após confirmação no painel). */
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
      .from("categories")
      .delete()
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "categories.delete");
    if (!row) return notFound("Categoria");

    await audit({
      actor: guard.session,
      action: "delete",
      entityType: "category",
      entityId: idResult.id,
      summary: `Categoria “${row.name as string}” excluída.`,
    });

    return ok({ deleted: true });
  } catch (err) {
    return crash(err, "categories.delete");
  }
}
