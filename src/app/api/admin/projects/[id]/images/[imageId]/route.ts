import { z } from "zod";
import { audit, fail, log, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  readId,
  readJson,
  validate,
  type AdminRouteDb,
} from "@/lib/data/admin-api";
import { PORTFOLIO_BUCKET, portfolioPublicUrl } from "@/lib/storage-url";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    /** Define esta imagem como capa do projeto. */
    cover: z.boolean().optional(),
    alt: z.string().trim().max(200).nullable().optional(),
    sort_order: z.number().int().min(0).max(999).optional(),
  })
  .partial();

type Ctx = { params: Promise<{ id: string; imageId: string }> };

type ImageRow = {
  id: string;
  project_id: string;
  storage_path: string;
  alt: string | null;
  sort_order: number;
};

async function loadImage(
  db: AdminRouteDb,
  projectId: string,
  imageId: string,
): Promise<ImageRow | null> {
  const result = await db
    .from("project_images")
    .select("id, project_id, storage_path, alt, sort_order")
    .eq("id", imageId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (result.error || !result.data) return null;
  return result.data as ImageRow;
}

/**
 * PATCH /api/admin/projects/[id]/images/[imageId]
 *
 * Ações: definir como capa, alterar texto alternativo e ordenar.
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const { imageId } = await ctx.params;
  if (!z.uuid().safeParse(imageId).success) {
    return fail("Identificador da imagem inválido.", 400);
  }

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = validate(patchSchema, body.body);
  if (!parsed.ok) return parsed.response;

  const data = parsed.data;
  const db = dbResult.db;

  try {
    const image = await loadImage(db, idResult.id, imageId);
    if (!image) return fail("Imagem não encontrada neste projeto.", 404);

    const url = portfolioPublicUrl(image.storage_path);

    let coverUrl: string | null = null;
    if (data.cover && url) {
      const update = await db
        .from("projects")
        .update({ cover_url: url })
        .eq("id", idResult.id)
        .select("cover_url")
        .maybeSingle();
      if (update.error) return crash(update.error, "project_images.cover");
      coverUrl = (update.data?.cover_url as string | null) ?? url;

      await audit({
        actor: guard.session,
        action: "update",
        entityType: "project",
        entityId: idResult.id,
        summary: "Capa do projeto atualizada.",
        metadata: { image_id: image.id },
      });
    }

    const updates: Record<string, unknown> = {};
    if (data.alt !== undefined) updates.alt = data.alt;
    if (data.sort_order !== undefined) updates.sort_order = data.sort_order;

    if (Object.keys(updates).length > 0) {
      const result = await db
        .from("project_images")
        .update(updates)
        .eq("id", image.id)
        .eq("project_id", idResult.id)
        .select("id, project_id, storage_path, alt, sort_order, created_at")
        .maybeSingle();
      if (result.error) return crash(result.error, "project_images.patch");
      if (!result.data) return fail("Imagem não encontrada neste projeto.", 404);

      return ok({
        image: { ...result.data, url },
        cover_url: coverUrl,
      });
    }

    return ok({
      image: { ...image, url },
      cover_url: coverUrl,
    });
  } catch (err) {
    return crash(err, "project_images.patch");
  }
}

/**
 * DELETE /api/admin/projects/[id]/images/[imageId]
 *
 * Remove o registro e o objeto do Storage. Se a imagem era a capa, promove
 * a próxima imagem (ou limpa a capa quando a galeria fica vazia).
 */
export async function DELETE(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const { imageId } = await ctx.params;
  if (!z.uuid().safeParse(imageId).success) {
    return fail("Identificador da imagem inválido.", 400);
  }

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  let storage;
  try {
    storage = supabaseAdmin();
  } catch {
    return fail(
      "Exclusão indisponível: SUPABASE_SERVICE_ROLE_KEY não está configurada no servidor.",
      503,
    );
  }

  const db = dbResult.db;

  try {
    const image = await loadImage(db, idResult.id, imageId);
    if (!image) return fail("Imagem não encontrada neste projeto.", 404);

    const url = portfolioPublicUrl(image.storage_path);

    const remove = await storage.storage
      .from(PORTFOLIO_BUCKET)
      .remove([image.storage_path]);
    if (remove.error) {
      log.warn("project_images.remove_storage", { error: remove.error.message });
    }

    const deletion = await db
      .from("project_images")
      .delete()
      .eq("id", image.id)
      .eq("project_id", idResult.id);
    if (deletion.error) return crash(deletion.error, "project_images.delete");

    const projectResult = await db
      .from("projects")
      .select("id, name, cover_url")
      .eq("id", idResult.id)
      .maybeSingle();
    if (projectResult.error) return crash(projectResult.error, "project_images.delete.project");

    let coverUrl = (projectResult.data?.cover_url as string | null) ?? null;

    if (url && coverUrl === url) {
      const next = await db
        .from("project_images")
        .select("storage_path")
        .eq("project_id", idResult.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      coverUrl = next.data ? portfolioPublicUrl(next.data.storage_path as string) : null;

      const update = await db
        .from("projects")
        .update({ cover_url: coverUrl })
        .eq("id", idResult.id);
      if (update.error) return crash(update.error, "project_images.delete.cover");
    }

    await audit({
      actor: guard.session,
      action: "delete",
      entityType: "project",
      entityId: idResult.id,
      summary: "Imagem removida da galeria do projeto.",
      metadata: { image_id: image.id, path: image.storage_path },
    });

    return ok({ removed: true, cover_url: coverUrl });
  } catch (err) {
    return crash(err, "project_images.delete");
  }
}
