import { z } from "zod";
import { audit, fail, log, ok } from "@/lib/api";
import { adminGuard, crash, dbGuard, readJson, validate } from "@/lib/data/admin-api";
import { isPathInsideProject } from "@/lib/data/admin-upload";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-files";
const STATUS_VALUES = ["internal", "pending", "approved", "released"] as const;

const bodySchema = z.object({
  project_id: z.uuid().optional(),
  folder_id: z.uuid().nullable().optional(),
  /** Quando presente, registra uma NOVA VERSÃO de um arquivo existente. */
  file_id: z.uuid().optional(),
  path: z.string().trim().min(1).max(400),
  /** Nome exibido no painel/área do cliente. */
  name: z.string().trim().min(1).max(160).optional(),
  size: z.number().int().positive(),
  type: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  status: z.enum(STATUS_VALUES).optional(),
  visible: z.boolean().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

type FileRef = {
  id: string;
  project_id: string;
  folder_id: string | null;
  client_id: string | null;
  current_version: number;
  is_visible_to_client: boolean;
  name: string;
};

function baseName(path: string): string {
  const name = path.split("/").pop() ?? "arquivo";
  return name || "arquivo";
}

/**
 * POST /api/admin/files/complete
 *
 * Chamado pelo navegador DEPOIS de enviar os bytes direto ao Supabase.
 * Confere que o objeto realmente existe no caminho esperado, grava
 * `files` + `file_versions` (+ pedido de aprovação) e audita.
 *
 * Se o registro no banco falhar, o objeto recém-enviado é removido para não
 * deixar lixo no storage.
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
    let fileRef: FileRef | null = null;

    if (data.file_id) {
      const file = await db
        .from("files")
        .select(
          "id, project_id, folder_id, client_id, current_version, is_visible_to_client, name",
        )
        .eq("id", data.file_id)
        .maybeSingle();
      if (file.error) return crash(file.error, "files_complete.file");
      if (!file.data) return fail("Arquivo não encontrado.", 404);

      if (data.project_id && data.project_id !== file.data.project_id) {
        return fail("O arquivo não pertence ao projeto informado.", 422);
      }

      fileRef = file.data as FileRef;
      projectId = fileRef.project_id;
      folderId = fileRef.folder_id;
      clientId = fileRef.client_id;
    } else {
      projectId = data.project_id as string;
      folderId = data.folder_id ?? null;

      const project = await db
        .from("projects")
        .select("id, client_id")
        .eq("id", projectId)
        .maybeSingle();
      if (project.error) return crash(project.error, "files_complete.project");
      if (!project.data) return fail("Projeto não encontrado.", 404);

      clientId = (project.data.client_id as string | null) ?? null;

      if (folderId) {
        const folder = await db
          .from("folders")
          .select("id")
          .eq("id", folderId)
          .eq("project_id", projectId)
          .maybeSingle();
        if (folder.error) return crash(folder.error, "files_complete.folder");
        if (!folder.data) {
          return fail("A pasta informada não pertence a este projeto.", 422);
        }
      }
    }

    // O caminho precisa estar dentro do projeto/pasta (impede path traversal).
    if (!isPathInsideProject(data.path, { clientId, projectId, folderId })) {
      return fail("Caminho de armazenamento inválido para este projeto.", 422);
    }

    // Confirma que o objeto existe de fato (o envio direto pode ter falhado).
    const info = await storage.storage.from(BUCKET).info(data.path);
    if (info.error || !info.data) {
      log.warn("files_complete.info", { error: info.error?.message ?? "sem metadados" });
      return fail(
        "O arquivo não foi encontrado no armazenamento. Refaça o envio e tente novamente.",
        422,
      );
    }

    const actualSize =
      typeof info.data.size === "number"
        ? info.data.size
        : (info.data.metadata?.size ?? data.size);
    const mimeType =
      info.data.contentType ?? data.type ?? info.data.metadata?.mimetype ?? null;

    const cleanup = async () => {
      try {
        await storage.storage.from(BUCKET).remove([data.path]);
      } catch {
        // já registrado no log da falha principal
      }
    };

    /* ---------------------------------------------------------------------
       Nova versão de um arquivo existente
       ------------------------------------------------------------------- */
    if (fileRef) {
      const nextVersion = fileRef.current_version + 1;

      const { error: versionError } = await db.from("file_versions").insert({
        file_id: fileRef.id,
        version: nextVersion,
        storage_path: data.path,
        mime_type: mimeType,
        size_bytes: actualSize,
        note: data.note ?? null,
        created_by: guard.session.id,
      });
      if (versionError) {
        await cleanup();
        if (versionError.code === "23505") {
          return fail(
            "Esta versão já foi registrada. Atualize a página e tente novamente.",
            409,
          );
        }
        return crash(versionError, "files_complete.version");
      }

      const { data: row, error } = await db
        .from("files")
        .update({
          current_version: nextVersion,
          storage_path: data.path,
          mime_type: mimeType,
          size_bytes: actualSize,
          status: "pending",
        })
        .eq("id", fileRef.id)
        .select()
        .maybeSingle();

      if (error) {
        await cleanup();
        return crash(error, "files_complete.update");
      }
      if (!row) {
        await cleanup();
        return fail("Arquivo não encontrado.", 404);
      }

      if (fileRef.is_visible_to_client) {
        const { error: approvalError } = await db.from("approvals").insert({
          file_id: fileRef.id,
          project_id: projectId,
          client_id: clientId,
          status: "pending",
          comment: data.note ?? null,
          requested_by: guard.session.id,
        });
        if (approvalError) {
          log.error("files_complete.approval", { error: approvalError.message });
        }
      }

      await audit({
        actor: guard.session,
        action: "update",
        entityType: "file",
        entityId: fileRef.id,
        summary: `Nova versão (v${nextVersion}) de “${fileRef.name}” enviada.`,
        metadata: {
          version: nextVersion,
          size_bytes: actualSize,
          mime_type: mimeType,
          status: "pending",
        },
      });

      return ok({ file: row, version: nextVersion });
    }

    /* ---------------------------------------------------------------------
       Arquivo novo
       ------------------------------------------------------------------- */
    const displayName = data.name ?? baseName(data.path);
    const status = data.status ?? "internal";
    const visible = data.visible ?? false;

    const { data: row, error } = await db
      .from("files")
      .insert({
        project_id: projectId,
        folder_id: folderId,
        client_id: clientId,
        name: displayName,
        description: data.description ?? null,
        category: data.category ?? null,
        storage_bucket: BUCKET,
        storage_path: data.path,
        mime_type: mimeType,
        size_bytes: actualSize,
        current_version: 1,
        status,
        is_visible_to_client: visible,
        uploaded_by: guard.session.id,
      })
      .select()
      .single();

    if (error) {
      await cleanup();
      if (error.code === "23505") {
        return fail("Já existe um arquivo neste caminho. Tente novamente.", 409);
      }
      return crash(error, "files_complete.insert");
    }

    const fileId = row.id as string;

    const { error: versionError } = await db.from("file_versions").insert({
      file_id: fileId,
      version: 1,
      storage_path: data.path,
      mime_type: mimeType,
      size_bytes: actualSize,
      note: null,
      created_by: guard.session.id,
    });
    if (versionError) {
      log.error("files_complete.version", { error: versionError.message, file_id: fileId });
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
        log.error("files_complete.approval", {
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
        size_bytes: actualSize,
        mime_type: mimeType,
        status,
        visible,
      },
    });

    return ok({ file: row }, { status: 201 });
  } catch (err) {
    return crash(err, "files_complete");
  }
}
