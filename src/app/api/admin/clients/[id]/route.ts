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

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.union([z.email(), z.literal(""), z.null()]).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["active", "invited", "archived"]).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

/** Atualiza dados do cliente. */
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
  if (data.name !== undefined) updates.name = data.name;
  if (data.email !== undefined) updates.email = data.email === "" ? null : data.email;
  if (data.phone !== undefined) updates.phone = data.phone;
  if (data.status !== undefined) updates.status = data.status;
  if (data.notes !== undefined) updates.notes = data.notes;

  if (Object.keys(updates).length === 0) {
    return fail("Nenhuma alteração enviada.", 422);
  }

  const db = dbResult.db;

  try {
    const { data: row, error } = await db
      .from("clients")
      .update(updates)
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "clients.update");
    if (!row) return notFound("Cliente");

    await audit({
      actor: guard.session,
      action: "update",
      entityType: "client",
      entityId: idResult.id,
      summary: `Cliente “${row.name as string}” atualizado.`,
      metadata: { fields: Object.keys(updates) },
    });

    return ok({ client: row });
  } catch (err) {
    return crash(err, "clients.update");
  }
}

/**
 * Arquivamento (nunca exclusão física): o histórico de projetos e arquivos
 * permanece íntegro e o acesso do cliente é encerrado.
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
      .from("clients")
      .update({ status: "archived" })
      .eq("id", idResult.id)
      .neq("status", "archived")
      .select()
      .maybeSingle();

    if (error) return crash(error, "clients.archive");

    if (!row) {
      // Já arquivado ou inexistente: distingue para uma mensagem honesta.
      const existing = await db
        .from("clients")
        .select("id")
        .eq("id", idResult.id)
        .maybeSingle();
      if (existing.error) return crash(existing.error, "clients.archive");
      if (!existing.data) return notFound("Cliente");
      return fail("Este cliente já está arquivado.", 409);
    }

    await audit({
      actor: guard.session,
      action: "archive",
      entityType: "client",
      entityId: idResult.id,
      summary: `Cliente “${row.name as string}” arquivado.`,
    });

    return ok({ client: row });
  } catch (err) {
    return crash(err, "clients.archive");
  }
}
