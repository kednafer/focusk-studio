import { audit, fail, log, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  notFound,
  readId,
} from "@/lib/data/admin-api";
import { buildStoragePath, checkUpload, safeFileName } from "@/lib/data/admin-upload";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-files";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Substitui o arquivo atual por uma nova versão.
 *
 * O registro anterior permanece em `file_versions`; a situação volta para
 * "pending" e, quando o arquivo está visível ao cliente, um novo pedido de
 * aprovação é criado.
 */
export async function POST(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  let storage;
  try {
    storage = supabaseAdmin();
  } catch {
    return fail(
      "Upload indisponível: SUPABASE_SERVICE_ROLE_KEY não está configurada no servidor.",
      503,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Formulário inválido. Envie os dados como multipart/form-data.", 400);
  }

  const uploaded = form.get("file");
  if (!(uploaded instanceof File)) {
    return fail("Selecione o novo arquivo.", 422);
  }

  const check = checkUpload({
    name: uploaded.name,
    type: uploaded.type,
    size: uploaded.size,
  });
  if (!check.ok) return fail(check.message, check.status);

  const noteValue = form.get("note");
  const note =
    typeof noteValue === "string" && noteValue.trim() ? noteValue.trim().slice(0, 300) : null;

  const db = dbResult.db;

  try {
    const file = await db
      .from("files")
      .select("id, name, project_id, folder_id, client_id, current_version, is_visible_to_client")
      .eq("id", idResult.id)
      .maybeSingle();
    if (file.error) return crash(file.error, "files.new_version");
    if (!file.data) return notFound("Arquivo");

    const nextVersion = (file.data.current_version as number) + 1;
    const path = buildStoragePath({
      clientId: (file.data.client_id as string | null) ?? null,
      projectId: file.data.project_id as string,
      folderId: (file.data.folder_id as string | null) ?? null,
      fileName: safeFileName(uploaded.name),
      prefix: `v${nextVersion}`,
    });

    const upload = await storage.storage.from(BUCKET).upload(path, uploaded, {
      contentType: uploaded.type || "application/octet-stream",
      upsert: false,
      cacheControl: "3600",
    });
    if (upload.error) {
      log.error("files.new_version.storage", { error: upload.error.message });
      return fail("Não foi possível enviar o arquivo ao armazenamento.", 502);
    }

    const { error: versionError } = await db.from("file_versions").insert({
      file_id: idResult.id,
      version: nextVersion,
      storage_path: path,
      mime_type: uploaded.type || null,
      size_bytes: uploaded.size,
      note,
      created_by: guard.session.id,
    });
    if (versionError) {
      await storage.storage.from(BUCKET).remove([path]).catch(() => undefined);
      if (versionError.code === "23505") {
        return fail("Esta versão já foi registrada. Atualize a página e tente novamente.", 409);
      }
      return crash(versionError, "files.new_version.insert");
    }

    const { data: row, error } = await db
      .from("files")
      .update({
        current_version: nextVersion,
        storage_path: path,
        mime_type: uploaded.type || null,
        size_bytes: uploaded.size,
        status: "pending",
      })
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "files.new_version");
    if (!row) return notFound("Arquivo");

    // Visível ao cliente → novo pedido de aprovação para a versão atual.
    if (file.data.is_visible_to_client === true) {
      const { error: approvalError } = await db.from("approvals").insert({
        file_id: idResult.id,
        project_id: file.data.project_id as string,
        client_id: (file.data.client_id as string | null) ?? null,
        status: "pending",
        comment: note,
        requested_by: guard.session.id,
      });
      if (approvalError) {
        log.error("files.new_version.approval", { error: approvalError.message });
      }
    }

    await audit({
      actor: guard.session,
      action: "update",
      entityType: "file",
      entityId: idResult.id,
      summary: `Nova versão (v${nextVersion}) de “${row.name as string}” enviada.`,
      metadata: {
        version: nextVersion,
        size_bytes: uploaded.size,
        status: "pending",
      },
    });

    return ok({ file: row });
  } catch (err) {
    return crash(err, "files.new_version");
  }
}
