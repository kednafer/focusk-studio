/**
 * Limites de upload compartilhados entre servidor e navegador.
 *
 * O envio de bytes acontece DIRETO do navegador para o Supabase Storage
 * (URL assinada), então o limite real de tamanho é o do projeto Supabase.
 * Aqui fica apenas a validação amigável antes de começar o envio.
 *
 * Configure `NEXT_PUBLIC_MAX_UPLOAD_MB` para mudar o teto (padrão: 500 MB).
 * Observação: planos do Supabase impõem um máximo por arquivo (o Free, por
 * exemplo, costuma limitar a 50 MB). Ajuste também em
 * Supabase → Project Settings → Storage.
 */
function readLimitMb(): number {
  const raw = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? "");
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 500;
}

export const MAX_UPLOAD_MB = readLimitMb();
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const MAX_UPLOAD_LABEL = `${MAX_UPLOAD_MB} MB`;

/** Traduz erros de tamanho/tipo do Supabase Storage para linguagem clara. */
export function friendlyUploadError(message: string): string {
  if (/maximum allowed size|payload too large|too large|exceeded|413/i.test(message)) {
    return (
      "O arquivo passa do limite de tamanho do Supabase para este projeto. " +
      "Confira Supabase → Project Settings → Storage (o plano Free limita cada arquivo " +
      "a cerca de 50 MB) e, se precisar, aumente o limite do projeto."
    );
  }
  if (/mime|content.?type|not allowed|unsupported/i.test(message)) {
    return (
      "O armazenamento recusou este tipo de arquivo. Rode a migração " +
      "`0008_any_file_upload.sql` para liberar todos os tipos no bucket 'client-files'."
    );
  }
  return message || "Falha ao enviar o arquivo ao armazenamento.";
}
