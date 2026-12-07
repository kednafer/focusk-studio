import { z } from "zod";
import { fail, log, ok } from "@/lib/api";
import { adminGuard, crash, dbGuard, readId, readJson, validate } from "@/lib/data/admin-api";
import { checkUpload, isImageUpload, uniqueStorageName } from "@/lib/data/admin-upload";
import { PORTFOLIO_BUCKET } from "@/lib/storage-url";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  type: z.string().trim().max(200).nullable().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/projects/[id]/images/upload-url
 *
 * Prepara o envio direto de uma imagem da galeria para o bucket PÚBLICO
 * `portfolio`:
 *   - valida que é imagem e respeita o teto de tamanho;
 *   - garante que o projeto existe;
 *   - devolve URL assinada e o caminho `projects/{projectId}/...`.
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
  if (!isImageUpload({ name: data.name, type: data.type })) {
    return fail("A galeria aceita apenas imagens (JPG, PNG, WEBP, AVIF, GIF ou SVG).", 415);
  }

  const check = checkUpload({ name: data.name, size: data.size, type: data.type ?? undefined });
  if (!check.ok) return fail(check.message, check.status);

  let storage;
  try {
    storage = supabaseAdmin();
  } catch {
    return fail(
      "Upload indisponível: SUPABASE_SERVICE_ROLE_KEY não está configurada no servidor.",
      503,
    );
  }

  try {
    const project = await dbResult.db
      .from("projects")
      .select("id")
      .eq("id", idResult.id)
      .maybeSingle();
    if (project.error) return crash(project.error, "project_images.upload_url.project");
    if (!project.data) return fail("Projeto não encontrado.", 404);

    const path = `projects/${idResult.id}/${uniqueStorageName(data.name)}`;

    const signed = await storage.storage
      .from(PORTFOLIO_BUCKET)
      .createSignedUploadUrl(path, { upsert: false });

    if (signed.error || !signed.data) {
      log.error("project_images.upload_url.sign", {
        error: signed.error?.message ?? "sem url",
      });
      return fail("Não foi possível preparar o envio da imagem. Tente novamente.", 502);
    }

    return ok({
      bucket: PORTFOLIO_BUCKET,
      path: signed.data.path ?? path,
      token: signed.data.token,
      signedUrl: signed.data.signedUrl,
      expiresInSeconds: 7200,
    });
  } catch (err) {
    return crash(err, "project_images.upload_url");
  }
}
