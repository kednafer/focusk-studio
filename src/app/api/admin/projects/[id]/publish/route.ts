import { z } from "zod";
import { audit, ok } from "@/lib/api";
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

const publishSchema = z.object({
  published: z.boolean(),
});

type Ctx = { params: Promise<{ id: string }> };

/** Publica ou retira um projeto do portfólio. */
export async function PATCH(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = validate(publishSchema, body.body);
  if (!parsed.ok) return parsed.response;

  const db = dbResult.db;
  const published = parsed.data.published;

  try {
    const { data: row, error } = await db
      .from("projects")
      .update({ published })
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "projects.publish");
    if (!row) return notFound("Projeto");

    await audit({
      actor: guard.session,
      action: "publish",
      entityType: "project",
      entityId: idResult.id,
      summary: published
        ? `Projeto “${row.name as string}” publicado no portfólio.`
        : `Projeto “${row.name as string}” retirado do portfólio.`,
      metadata: { published },
    });

    return ok({ project: row });
  } catch (err) {
    return crash(err, "projects.publish");
  }
}
