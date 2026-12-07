/**
 * URLs públicas do bucket `portfolio`.
 *
 * O portfólio é público por design (capas e galerias precisam aparecer para
 * qualquer visitante). Arquivos privados de cliente continuam no bucket
 * `client-files`, acessíveis apenas por URL assinada emitida pela API.
 */

export const PORTFOLIO_BUCKET = "portfolio";

/** URL pública de um objeto no bucket `portfolio` (ou null se não configurado). */
export function portfolioPublicUrl(path: string): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clean = path.replace(/^\/+/, "").trim();
  if (!base || !clean) return null;

  const encoded = clean
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${PORTFOLIO_BUCKET}/${encoded}`;
}

/** Verifica se o caminho pertence ao projeto e não tenta sair da pasta. */
export function isProjectGalleryPath(path: string, projectId: string): boolean {
  if (!path.startsWith(`projects/${projectId}/`)) return false;
  if (path.includes("..") || path.includes("//") || path.includes("\\")) return false;
  return path.length > 0 && path.length <= 400;
}
