-- ============================================================================
-- FOCUSK STUDIO — Storage (buckets e políticas)
--
-- Convenção de caminho em `client-files`:
--   {client_id}/{project_id}/{folder_id}/{nome_do_arquivo}
--
-- O cliente NÃO lê o storage diretamente: ele recebe URLs assinadas emitidas
-- pela API, que revalida no banco (arquivo liberado + dono do cliente).
-- Isso mantém o isolamento mesmo se o bucket fosse acessado por engano.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('portfolio',  'portfolio',  true,  26214400, array['image/*', 'video/*']),
  ('brand',      'brand',      true,  10485760, array['image/*', 'font/*', 'application/pdf']),
  ('client-files', 'client-files', false, 104857600, array['image/*', 'video/*', 'application/pdf', 'application/zip', 'application/x-zip-compressed', 'text/*', 'font/*', 'application/octet-stream'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Portfolio e marca: leitura pública
-- ---------------------------------------------------------------------------
create policy "storage: portfolio publico"
  on storage.objects for select
  to public
  using (bucket_id in ('portfolio', 'brand'));

create policy "storage: admin faz upload em portfolio e brand"
  on storage.objects for insert
  to authenticated
  with check (public.is_admin() and bucket_id in ('portfolio', 'brand'));

create policy "storage: admin altera portfolio e brand"
  on storage.objects for update
  to authenticated
  using (public.is_admin() and bucket_id in ('portfolio', 'brand'));

create policy "storage: admin remove de portfolio e brand"
  on storage.objects for delete
  to authenticated
  using (public.is_admin() and bucket_id = 'portfolio');

-- ---------------------------------------------------------------------------
-- client-files: somente admin (leitura/escrita). Cliente usa URL assinada.
-- ---------------------------------------------------------------------------
create policy "storage: admin le client-files"
  on storage.objects for select
  to authenticated
  using (public.is_admin() and bucket_id = 'client-files');

create policy "storage: admin grava client-files"
  on storage.objects for insert
  to authenticated
  with check (
    public.is_admin()
    and bucket_id = 'client-files'
    and (storage.foldername(name))[1] is not null
  );

create policy "storage: admin altera client-files"
  on storage.objects for update
  to authenticated
  using (public.is_admin() and bucket_id = 'client-files');

create policy "storage: admin remove client-files"
  on storage.objects for delete
  to authenticated
  using (public.is_admin() and bucket_id = 'client-files');
