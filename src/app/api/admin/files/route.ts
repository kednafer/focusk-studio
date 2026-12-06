import { z } from "zod";
import { audit, fail, log, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  failUnconfigured,
} from "@/lib/data/admin-api";
import { listFiles } from "@/lib/data/admin-queries";
import {
  buildStoragePath,
  checkUpload,
  safeFileName,
} from "@/lib/data/admin-upload";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-files";
const STATUS_VALUES = ["internal", "pending", "approved", "released"] as const;

function field(form: FormData, key: string): string | null {
  const value = form.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Cliente de storage: exige a chave de serviço (nunca exposta ao cliente). */
function storageClient() {
  try {
    return { ok: true as const, client: supabaseAdmin() };
  } catch {
    return {
      ok: false as const,
      response: fail(
        "Upload indisponível: SUPABASE_SERVICE_ROLE_KEY não está configurada no servidor.",
        503,
      ),
    };
  }
}

/** Lista arquivos com filtros (busca, projeto, situação, cliente). */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const result = await listFiles({
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    projectId: url.searchParams.get("project") ?? undefined,
    clientId: url.searchParams.get("client") ?? undefined,
    folderId: url.searchParams.get("folder") ?? undefined,
  });

  switch (result.state) {
    case "unconfigured":
      return failUnconfigured();
    case "error":
      return fail(result.message, 500);
    case "missing":
      return fail("Arquivo não encontrado.", 404);
    case "ok":
      return ok({ files: result.data });
  }
}

/**
 * Envio de um novo arquivo (multipart/form-data).
 *
 * Regras: até 100 MB (413), tipo permitido (415), caminho
 * `{client_id}/{project_id}/{folder_id}/{filename}` e gravação em `files` +
 * `file_versions` — sempre juntas, para o histórico não ficar órfão.
 */
export async function POST(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const storage = storageClient();
  if (!storage.ok) return storage.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Formulário inválido. Envie os dados como multipart/form-data.", 400);
  }

  const projectRaw = field(form, "project_id");
  const folderRaw = field(form, "folder_id");
  const uploaded = form.get("file");

  if (!projectRaw || !z.uuid().safeParse(projectRaw).success) {
    return fail("Selecione um projeto.", 422);
  }
  if (!(uploaded instanceof File)) {
    return fail("Selecione um arquivo.", 422);
  }

  const check = checkUpload({
    name: uploaded.name,
    type: uploaded.type,
    size: uploaded.size,
  });
  if (!check.ok) return fail(check.message, check.status);

  const folderId =
    folderRaw && z.uuid().safeParse(folderRaw).success ? folderRaw : null;
  const projectId = projectRaw;

  const db = dbResult.db;

  try {
    const project = await db
      .from("projects")
      .select("id, client_id")
      .eq("id", projectId)
      .maybeSingle();
    if (project.error) return crash(project.error, "files.create.project");
    if (!project.data) return fail("Projeto não encontrado.", 404);

    if (folderId) {
      const folder = await db
        .from("folders")
        .select("id")
        .eq("id", folderId)
        .eq("project_id", projectId)
        .maybeSingle();
      if (folder.error) return crash(folder.error, "files.create.folder");
      if (!folder.data) {
        return fail("A pasta informada não pertence a este projeto.", 422);
      }
    }

    const clientId = (project.data.client_id as string | null) ?? null;
    const displayName = field(form, "name") ?? safeFileName(uploaded.name);
    const description = field(form, "description");
    const category = field(form, "category");
    const statusRaw = field(form, "status");
    const status =
      statusRaw && (STATUS_VALUES as readonly string[]).includes(statusRaw)
        ? (statusRaw as (typeof STATUS_VALUES)[number])
        : "internal";
    const visible = form.get("visible") !== null;

    // Caminho único dentro do projeto (evita colisão de nome repetido).
    const original = safeFileName(uploaded.name);
    const dot = original.lastIndexOf(".");
    const stem = dot > 0 ? original.slice(0, dot) : original;
    const extension = dot > 0 ? original.slice(dot) : "";

    let fileName = original;
    let path = buildStoragePath({
      clientId,
      projectId,
      folderId,
      fileName,
    });

    for (let attempt = 2; attempt <= 50; attempt += 1) {
      const clash = await db
        .from("files")
        .select("id")
        .eq("project_id", projectId)
        .eq("storage_path", path)
        .maybeSingle();
      if (clash.error) return crash(clash.error, "files.create.path");
      if (!clash.data) break;
      fileName = `${stem}-${attempt}${extension}`;
      path = buildStoragePath({ clientId, projectId, folderId, fileName });
    }

    const upload = await storage.client.storage.from(BUCKET).upload(path, uploaded, {
      contentType: uploaded.type || "application/octet-stream",
      upsert: false,
      cacheControl: "3600",
    });
    if (upload.error) {
      log.error("files.create.storage", { error: upload.error.message });
      return fail("Não foi possível enviar o arquivo ao armazenamento.", 502);
    }

    const { data: row, error } = await db
      .from("files")
      .insert({
        project_id: projectId,
        folder_id: folderId,
        client_id: clientId,
        name: displayName,
        description,
        category,
        storage_bucket: BUCKET,
        storage_path: path,
        mime_type: uploaded.type || null,
        size_bytes: uploaded.size,
        current_version: 1,
        status,
        is_visible_to_client: visible,
        uploaded_by: guard.session.id,
      })
      .select()
      .single();

    if (error) {
      // A linha não nasceu: remove o objeto recém-enviado para não deixar lixo.
      await storage.client.storage.from(BUCKET).remove([path]).catch(() => undefined);
      if (error.code === "23505") {
        return fail("Já existe um arquivo com este nome neste projeto.", 409);
      }
      return crash(error, "files.create");
    }

    const fileId = row.id as string;

    const { error: versionError } = await db.from("file_versions").insert({
      file_id: fileId,
      version: 1,
      storage_path: path,
      mime_type: uploaded.type || null,
      size_bytes: uploaded.size,
      note: null,
      created_by: guard.session.id,
    });
    if (versionError) {
      log.error("files.create.version", { error: versionError.message, file_id: fileId });
    }

    if (status === "pending") {
      const { error: approvalError } = await db.from("approvals").insert({
        file_id: fileId,
        project_id: projectId,
        client_id: clientId,
        status: "pending",
        requested_by: guard.session.id,
      });
      if (approvalError) {
        log.error("files.create.approval", {
          error: approvalError.message,
          file_id: fileId,
        });
      }
    }

    await audit({
      actor: guard.session,
      action: "upload",
      entityType: "file",
      entityId: fileId,
      summary: `Arquivo “${displayName}” enviado ao projeto.`,
      metadata: {
        project_id: projectId,
        folder_id: folderId,
        size_bytes: uploaded.size,
        status,
        visible,
      },
    });

    return ok({ file: row }, { status: 201 });
  } catch (err) {
    return crash(err, "files.create");
  }
}
