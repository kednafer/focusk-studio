"use client";

import { supabaseBrowser } from "@/lib/supabase/browser";
import { friendlyUploadError } from "@/lib/upload-limits";
import { apiJson } from "./api-client";

export type ProjectImage = {
  id: string;
  path: string;
  url: string | null;
  alt: string | null;
  sort_order: number;
  created_at?: string;
};

type PresignData = {
  bucket?: string;
  path: string;
  token: string;
};

export type ProjectImageUploadResult =
  | { ok: true; image: ProjectImage; coverUrl: string | null }
  | { ok: false; message: string };

/**
 * Envia uma imagem da galeria em 3 passos (presign → Storage → complete).
 *
 * O bucket `portfolio` é público, então a URL final já pode ser exibida no
 * site. A autorização continua no servidor: só admin recebe a URL assinada.
 */
export async function uploadProjectImage(
  projectId: string,
  file: File,
): Promise<ProjectImageUploadResult> {
  const presign = await apiJson(
    `/api/admin/projects/${projectId}/images/upload-url`,
    "POST",
    {
      name: file.name,
      size: file.size,
      type: file.type || null,
    },
  );

  if (!presign.ok) return presign;

  const data = presign.data as PresignData | undefined;
  if (!data?.path || !data.token) {
    return { ok: false, message: "Resposta inválida ao preparar o envio da imagem." };
  }

  let supabase;
  try {
    supabase = supabaseBrowser();
  } catch {
    return { ok: false, message: "Supabase não configurado no navegador." };
  }

  const upload = await supabase.storage
    .from(data.bucket || "portfolio")
    .uploadToSignedUrl(data.path, data.token, file, {
      contentType: file.type || "application/octet-stream",
      cacheControl: "3600",
    });

  if (upload.error) {
    return { ok: false, message: friendlyUploadError(upload.error.message) };
  }

  const complete = await apiJson(
    `/api/admin/projects/${projectId}/images`,
    "POST",
    { path: data.path },
  );

  if (!complete.ok) return complete;

  const payload = complete.data as
    | { image: ProjectImage; cover_url: string | null }
    | undefined;

  if (!payload?.image) {
    return { ok: false, message: "A imagem foi enviada, mas o servidor não confirmou o registro." };
  }

  return { ok: true, image: payload.image, coverUrl: payload.cover_url ?? null };
}
