import { z } from "zod";
import { audit, fail, log, ok } from "@/lib/api";
import { adminGuard, crash, dbGuard, readId, readJson, validate } from "@/lib/data/admin-api";
import { PORTFOLIO_BUCKET, isProjectGalleryPath, portfolioPublicUrl } from "@/lib/storage-url";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  path: z.string().trim().min(1).max(400),
  alt: z.string().trim().max(200).nullable().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

type ProjectRef = {
  id: string;
  name: string;
  cover_url: string | null;
};

/**
 * POST /api/admin/projects/[id]/images
 *
 * Chamado depois do envio direto ao bucket `portfolio`. Confere que o objeto
 * existe, registra em `project_images` e, se o projeto ainda não tem capa,
 * usa esta imagem como capa.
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

  const parsed = validate(bodySchema, body.body);
  if (!parsed.ok) return parsed.response;

  const data = parsed.data;
  if (!isProjectGalleryPath(data.path, idResult.id)) {
    return fail("Caminho de imagem inválido para este projeto.", 422);
  }

  let storage;
  try {
    storage = supabaseAdmin();
  } catch {
    return fail(
      "Upload indisponível: SUPABASE_SERVICE_ROLE_KEY não está configurada no servidor.",
      503,
    );
  }

  const db = dbResult.db;

  try {
    const projectResult = await db
      .from("projects")
      .select("id, name, cover_url")
      .eq("id", idResult.id)
      .maybeSingle();
    if (projectResult.error) return crash(projectResult.error, "project_images.project");
    if (!projectResult.data) return fail("Projeto não encontrado.", 404);

    const project = projectResult.data as ProjectRef;

    const info = await storage.storage.from(PORTFOLIO_BUCKET).info(data.path);
    if (info.error || !info.data) {
      log.warn("project_images.info", { error: info.error?.message ?? "sem metadados" });
      return fail(
        "A imagem não foi encontrada no armazenamento. Refaça o envio e tente novamente.",
        422,
      );
    }

    const contentType =
      info.data.contentType ?? info.data.metadata?.mimetype ?? null;
    if (contentType && !contentType.startsWith("image/")) {
      await storage.storage.from(PORTFOLIO_BUCKET).remove([data.path]).catch(() => undefined);
      return fail("O arquivo enviado não é uma imagem válida.", 415);
    }

    const lastResult = await db
      .from("project_images")
      .select("sort_order")
      .eq("project_id", project.id)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lastResult.error && lastResult.error.code === "42P01") {
      await storage.storage.from(PORTFOLIO_BUCKET).remove([data.path]).catch(() => undefined);
      return fail(
        "Galeria ainda não está ativa no banco. Rode a migration 0009_project_gallery.sql no SQL Editor do Supabase.",
        503,
      );
    }

    const nextOrder = ((lastResult.data?.sort_order as number | undefined) ?? -1) + 1;
    const alt = data.alt ?? `Projeto ${project.name}`;

    const { data: row, error } = await db
      .from("project_images")
      .insert({
        project_id: project.id,
        storage_path: data.path,
        alt,
        sort_order: nextOrder,
        created_by: guard.session.id,
      })
      .select("id, project_id, storage_path, alt, sort_order, created_at")
      .single();

    if (error) {
      await storage.storage.from(PORTFOLIO_BUCKET).remove([data.path]).catch(() => undefined);
      if (error.code === "42P01") {
        return fail(
          "Galeria ainda não está ativa no banco. Rode a migration 0009_project_gallery.sql no SQL Editor do Supabase.",
          503,
        );
      }
      if (error.code === "23505") {
        return fail("Esta imagem já foi registrada neste projeto.", 409);
      }
      return crash(error, "project_images.insert");
    }

    const url = portfolioPublicUrl(data.path);

    // Primeira imagem do projeto vira capa automaticamente.
    let coverUrl = project.cover_url;
    if (!coverUrl && url) {
      const update = await db
        .from("projects")
        .update({ cover_url: url })
        .eq("id", project.id)
        .select("cover_url")
        .maybeSingle();
      if (update.error) {
        log.error("project_images.cover", { error: update.error.message });
      } else {
        coverUrl = (update.data?.cover_url as string | null) ?? url;
      }
    }

    await audit({
      actor: guard.session,
      action: "upload",
      entityType: "project",
      entityId: project.id,
      summary: `Imagem adicionada à galeria de “${project.name}”.`,
      metadata: { path: data.path, alt, sort_order: nextOrder },
    });

    return ok(
      {
        image: {
          id: row.id as string,
          path: row.storage_path as string,
          url,
          alt: row.alt as string | null,
          sort_order: row.sort_order as number,
          created_at: row.created_at as string,
        },
        cover_url: coverUrl,
      },
      { status: 201 },
    );
  } catch (err) {
    return crash(err, "project_images.complete");
  }
}
