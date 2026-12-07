-- ============================================================================
-- FOCUSK STUDIO — 0009: galeria visual dos projetos
--
-- Cada projeto pode ter várias imagens (capas, mockups, detalhes, bastidores)
-- armazenadas no bucket PÚBLICO `portfolio` e exibidas no site.
--
-- Convenção de caminho no bucket `portfolio`:
--   projects/{project_id}/{nome-unico}
--
-- A capa exibida no portfólio é `projects.cover_url` (uma destas imagens).
-- A leitura pública do site acontece no servidor com service_role, então a
-- tabela não precisa de policy para `anon`; o RLS abaixo protege a escrita.
-- ============================================================================

create table if not exists public.project_images (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  storage_path  text not null,
  alt           text,
  sort_order    int not null default 0,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  unique (project_id, storage_path)
);

create index if not exists project_images_project_idx
  on public.project_images (project_id, sort_order, created_at);

alter table public.project_images enable row level security;

-- O bucket `portfolio` passa a usar o limite global do projeto (Free: 50 MB)
-- em vez de um teto próprio de 25 MB, para aceitar imagens em alta resolução.
update storage.buckets
set file_size_limit = null
where id = 'portfolio';

drop policy if exists "project_images: admin gerencia" on public.project_images;
create policy "project_images: admin gerencia"
  on public.project_images for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Confirmação (opcional):
-- select project_id, count(*) from public.project_images group by project_id;
