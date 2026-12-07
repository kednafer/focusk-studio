"use client";

import { supabaseBrowser } from "@/lib/supabase/browser";
import { friendlyUploadError } from "@/lib/upload-limits";
import { apiJson, type ApiResult } from "./api-client";

type PresignData = {
  bucket?: string;
  path: string;
  token: string;
  signedUrl: string;
  expiresInSeconds: number;
  version: number | null;
};

type UploadMetadata = {
  /** Nome exibido. Sem isso, o servidor usa o nome do caminho. */
  name?: string;
  description?: string | null;
  category?: string | null;
  status?: "internal" | "pending" | "approved" | "released";
  visible?: boolean;
  note?: string | null;
};

type DirectUploadInput = {
  file: File;
  /** Projeto do arquivo novo (omitido quando é nova versão). */
  projectId?: string;
  folderId?: string | null;
  /** Arquivo existente, quando o envio é uma nova versão. */
  fileId?: string;
  metadata?: UploadMetadata;
};

/**
 * Envio em 3 passos, sem passar os bytes pela Vercel:
 *   1. presign  → servidor valida e devolve URL assinada;
 *   2. upload   → navegador envia direto ao Supabase Storage;
 *   3. complete → servidor confere o objeto e grava o registro.
 *
 * Isso permite qualquer tipo e arquivos grandes (teto do projeto Supabase),
 * em vez do limite de ~4,5 MB de corpo das funções serverless.
 */
export async function uploadDirect(
  input: DirectUploadInput,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const presign: ApiResult = await apiJson("/api/admin/files/upload-url", "POST", {
    project_id: input.projectId,
    folder_id: input.folderId ?? null,
    file_id: input.fileId,
    name: input.file.name,
    size: input.file.size,
    type: input.file.type || null,
  });

  if (!presign.ok) return presign;

  const data = presign.data as PresignData | undefined;
  if (!data?.path || !data.token) {
    return { ok: false, message: "Resposta inválida ao preparar o envio." };
  }

  const supabase = supabaseBrowser();
  const { error } = await supabase.storage
    .from(data.bucket || "client-files")
    .uploadToSignedUrl(data.path, data.token, input.file, {
      contentType: input.file.type || "application/octet-stream",
      cacheControl: "3600",
    });

  if (error) {
    return { ok: false, message: friendlyUploadError(error.message) };
  }

  const metadata = input.metadata ?? {};
  const complete: ApiResult = await apiJson("/api/admin/files/complete", "POST", {
    project_id: input.projectId,
    folder_id: input.folderId ?? null,
    file_id: input.fileId,
    path: data.path,
    name: metadata.name,
    size: input.file.size,
    type: input.file.type || null,
    description: metadata.description ?? null,
    category: metadata.category ?? null,
    status: metadata.status,
    visible: metadata.visible,
    note: metadata.note ?? null,
  });

  return complete.ok ? { ok: true } : complete;
}
