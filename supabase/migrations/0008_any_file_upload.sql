-- ============================================================================
-- FOCUSK STUDIO — 0008: permitir qualquer arquivo no bucket `client-files`
--
-- Objetivo: o painel deve aceitar QUALQUER tipo de arquivo (PSD, AI, ZIP,
-- RAR, 7z, executáveis, etc.) e arquivos grandes. O envio passou a ser feito
-- direto do navegador para o Storage (URL assinada), então o limite de corpo
-- das funções da Vercel (~4,5 MB) não se aplica.
--
-- Aqui removemos as restrições do BUCKET:
--   - allowed_mime_types = null  → aceita qualquer MIME;
--   - file_size_limit    = null  → sem teto próprio do bucket.
--
-- O limite real passa a ser o do PROJETO Supabase
-- (Project Settings → Storage). No plano Free, o máximo por arquivo é
-- tipicamente 50 MB; em planos pagos pode ser aumentado.
--
-- Segurança: o bucket continua PRIVADO. O cliente só baixa via URL assinada
-- emitida após checagem no banco, e sempre como anexo (Content-Disposition),
-- então arquivos ativos não são executados no navegador.
-- ============================================================================

update storage.buckets
set allowed_mime_types = null,
    file_size_limit = null
where id = 'client-files';

-- Confirmação (deve mostrar allowed_mime_types = null e file_size_limit = null)
-- select id, name, public, file_size_limit, allowed_mime_types
-- from storage.buckets
-- where id = 'client-files';
