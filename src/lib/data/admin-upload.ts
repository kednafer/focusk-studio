import "server-only";

/**
 * Regras de upload do bucket `client-files`.
 *
 * Espelham as políticas de `supabase/migrations/0003_storage.sql` e acrescentam
 * uma lista de extensões bloqueadas (executáveis e scripts), que o bucket
 * aceitaria por `application/octet-stream`.
 *
 * Limites honestos:
 *   - acima de 100 MB  → 413 Payload Too Large
 *   - tipo não permitido → 415 Unsupported Media Type
 */

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = "100 MB";

const ALLOWED_MIME_PREFIXES = ["image/", "video/", "text/", "font/", "audio/"];

const ALLOWED_MIME_EXACT = new Set([
  "application/pdf",
  "application/zip",
  "application/x-zip-compressed",
  "application/json",
  "application/vnd.adobe.photoshop",
  "application/postscript",
]);

const ALLOWED_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "avif", "svg", "ico", "bmp", "tif", "tiff",
  "mp4", "mov", "m4v", "webm", "mkv",
  "pdf", "zip", "rar", "7z",
  "txt", "csv", "md", "json", "rtf",
  "otf", "ttf", "woff", "woff2",
  "psd", "ai", "eps",
  "mp3", "wav", "ogg", "m4a",
]);

const BLOCKED_EXTENSIONS = new Set([
  "exe", "msi", "bat", "cmd", "com", "scr", "ps1", "psm1", "sh", "bash", "zsh",
  "js", "mjs", "cjs", "jar", "dll", "vbs", "wsf", "lnk", "app", "deb", "rpm",
]);

export type UploadCheck =
  | { ok: true }
  | { ok: false; status: 400 | 413 | 415; message: string };

export function checkUpload(file: { name: string; type: string; size: number }): UploadCheck {
  if (!file.name.trim()) {
    return { ok: false, status: 400, message: "Nenhum arquivo selecionado." };
  }
  if (file.size <= 0) {
    return { ok: false, status: 400, message: "O arquivo está vazio." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      message: `Arquivo acima de ${MAX_UPLOAD_LABEL}. Envie um arquivo menor.`,
    };
  }

  const ext = extensionOf(file.name);
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, status: 415, message: `Arquivos .${ext} não são permitidos.` };
  }

  const mime = file.type.trim().toLowerCase();
  const extOk = ALLOWED_EXTENSIONS.has(ext);

  // O bucket aceita application/octet-stream; nesse caso a extensão decide.
  if (mime === "application/octet-stream") {
    return extOk
      ? { ok: true }
      : { ok: false, status: 415, message: `Tipo .${ext || "desconhecido"} não é permitido.` };
  }

  const mimeOk =
    mime === "" ||
    ALLOWED_MIME_EXACT.has(mime) ||
    ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));

  if (!mimeOk && !extOk) {
    return {
      ok: false,
      status: 415,
      message: `Tipo de arquivo não permitido${mime ? ` (${mime})` : ""}.`,
    };
  }
  if (mimeOk && ext && !extOk && !ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p))) {
    return { ok: false, status: 415, message: `Extensão .${ext} não é permitida.` };
  }

  return { ok: true };
}

export function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "";
  return base.slice(dot + 1).toLowerCase();
}

/** Remove caminhos e caracteres inseguros do nome usado no storage. */
export function safeFileName(raw: string): string {
  const base = (raw.split(/[\\/]/).pop() ?? "arquivo").trim();
  const cleaned = base
    .replace(/[^\w.\- ]+/g, "_")
    .replace(/\s+/g, "-")
    .replace(/^[.\-]+/, "")
    .slice(0, 80)
    .replace(/[.\-]+$/, "");
  return cleaned || "arquivo";
}

/**
 * Convenção de caminho do bucket:
 * `{client_id}/{project_id}/{folder_id}/{filename}`
 */
export function buildStoragePath(options: {
  clientId: string | null;
  projectId: string;
  folderId: string | null;
  fileName: string;
  prefix?: string;
}): string {
  const client = options.clientId ?? "sem-cliente";
  const folder = options.folderId ?? "raiz";
  const name = options.prefix ? `${options.prefix}-${options.fileName}` : options.fileName;
  return `${client}/${options.projectId}/${folder}/${name}`;
}
