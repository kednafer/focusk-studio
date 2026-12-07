import { z } from "zod";
import { fail, log, ok } from "@/lib/api";
import { adminGuard, crash, dbGuard, readJson, validate } from "@/lib/data/admin-api";
import { buildStoragePath, checkUpload, uniqueStorageName } from "@/lib/data/admin-upload";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-files";

const bodySchema = z.object({
  project_id: z.uuid().optional(),
  folder_id: z.uuid().nullable().optional(),
  /** Quando presente, o envio é uma nova versão de um arquivo existente. */
  file_id: z.uuid().optional(),
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  type: z.string().trim().max(200).nullable().optional(),
});

/**
 * POST /api/admin/files/upload-url
 *
 * Prepara um envio DIRETO do navegador para o Supabase Storage:
 *   1. valida projeto/pasta (ou o arquivo, no caso de nova versão);
 *   2. calcula um caminho único dentro do bucket privado;
 *   3. devolve uma URL assinada de upload (válida por 2 horas).
 *
 * O arquivo NÃO passa pelo servidor da Vercel — isso remove o limite de
 * ~4,5 MB por requisição e permite arquivos grandes (até o teto do projeto
 * Supabase / NEXT_PUBLIC_MAX_UPLOAD_MB).
 */
export async function POST(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = validate(bodySchema, body.body);
  if (!parsed.ok) return parsed.response;

  const data = parsed.data;
  if (!data.file_id && !data.project_id) {
    return fail("Informe o projeto do arquivo.", 422);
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

  const db = dbResult.db;

  try {
    let projectId: string;
    let folderId: string | null;
    let clientId: string | null;
    let versionPrefix: string | undefined;

    if (data.file_id) {
      const file = await db
        .from("files")
        .select("id, project_id, folder_id, client_id, current_version")
        .eq("id", data.file_id)
        .maybeSingle();
      if (file.error) return crash(file.error, "upload_url.file");
      if (!file.data) return fail("Arquivo não encontrado.", 404);

      if (data.project_id && data.project_id !== file.data.project_id) {
        return fail("O arquivo não pertence ao projeto informado.", 422);
      }

      projectId = file.data.project_id as string;
      folderId = (file.data.folder_id as string | null) ?? null;
      clientId = (file.data.client_id as string | null) ?? null;
      versionPrefix = `v${(file.data.current_version as number) + 1}`;
    } else {
      projectId = data.project_id as string;
      folderId = data.folder_id ?? null;

      const project = await db
        .from("projects")
        .select("id, client_id")
        .eq("id", projectId)
        .maybeSingle();
      if (project.error) return crash(project.error, "upload_url.project");
      if (!project.data) return fail("Projeto não encontrado.", 404);

      clientId = (project.data.client_id as string | null) ?? null;

      if (folderId) {
        const folder = await db
          .from("folders")
          .select("id")
          .eq("id", folderId)
          .eq("project_id", projectId)
          .maybeSingle();
        if (folder.error) return crash(folder.error, "upload_url.folder");
        if (!folder.data) {
          return fail("A pasta informada não pertence a este projeto.", 422);
        }
      }
    }

    const fileName = uniqueStorageName(data.name);
    const path = buildStoragePath({
      clientId,
      projectId,
      folderId,
      fileName,
      prefix: versionPrefix,
    });

    const signed = await storage.storage.from(BUCKET).createSignedUploadUrl(path, {
      upsert: false,
    });
    if (signed.error || !signed.data) {
      log.error("upload_url.sign", { error: signed.error?.message ?? "sem url" });
      return fail("Não foi possível preparar o envio. Tente novamente.", 502);
    }

    return ok({
      bucket: BUCKET,
      path: signed.data.path ?? path,
      token: signed.data.token,
      signedUrl: signed.data.signedUrl,
      /** URL válida por 2 horas (padrão do Supabase). */
      expiresInSeconds: 7200,
      version: versionPrefix ? Number(versionPrefix.slice(1)) : null,
    });
  } catch (err) {
    return crash(err, "upload_url");
  }
}
