import "server-only";
import { randomUUID } from "node:crypto";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/upload-limits";

/**
 * Regras de upload do bucket `client-files`.
 *
 * Política atual: **qualquer tipo de arquivo** é aceito (o bucket não impõe
 * lista de MIME). Mantemos apenas validações de sanidade — nome, tamanho e
 * segurança do caminho — porque o envio acontece direto do navegador para o
 * Supabase via URL assinada (contorna o limite de corpo da Vercel).
 *
 * O download ao cliente é sempre emitido como anexo (Content-Disposition),
 * então arquivos executáveis/scripts não são renderizados no navegador.
 */

export { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL };

export type UploadCheck =
  | { ok: true }
  | { ok: false; status: 400 | 413; message: string };

export function checkUpload(file: { name: string; size: number; type?: string }): UploadCheck {
  if (!file.name.trim()) {
    return { ok: false, status: 400, message: "Nenhum arquivo selecionado." };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, status: 400, message: "O arquivo está vazio." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      message: `Arquivo acima de ${MAX_UPLOAD_LABEL}. Ajuste NEXT_PUBLIC_MAX_UPLOAD_MB ou envie um arquivo menor.`,
    };
  }
  return { ok: true };
}

export function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "";
  return base.slice(dot + 1).toLowerCase();
}

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "avif", "gif", "svg"]);

/**
 * A galeria do portfólio aceita apenas imagens. O MIME pode vir vazio em
 * alguns navegadores, então a extensão serve como segunda checagem.
 */
export function isImageUpload(file: { name: string; type?: string | null }): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  return IMAGE_EXTENSIONS.has(extensionOf(file.name));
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
 * Nome único dentro do caminho: mantém a extensão e adiciona um sufixo curto
 * aleatório. Evita colisão (o bucket não sobrescreve) e impede que alguém
 * adivinhe o caminho de outro arquivo.
 */
export function uniqueStorageName(raw: string): string {
  const original = safeFileName(raw);
  const dot = original.lastIndexOf(".");
  const stem = dot > 0 ? original.slice(0, dot) : original;
  const extension = dot > 0 ? original.slice(dot) : "";
  const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
  return `${stem}-${suffix}${extension}`.slice(0, 120);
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

/** Prefixo esperado para um projeto/pasta — usado para validar o caminho. */
export function storagePrefix(options: {
  clientId: string | null;
  projectId: string;
  folderId: string | null;
}): string {
  const client = options.clientId ?? "sem-cliente";
  const folder = options.folderId ?? "raiz";
  return `${client}/${options.projectId}/${folder}/`;
}

/** Verifica se o caminho pertence mesmo ao projeto/pasta (sem traversal). */
export function isPathInsideProject(
  path: string,
  options: { clientId: string | null; projectId: string; folderId: string | null },
): boolean {
  if (!path.startsWith(storagePrefix(options))) return false;
  if (path.includes("..") || path.includes("//")) return false;
  if (path.length > 400) return false;
  return true;
}
