-- ============================================================================
-- FOCUSK STUDIO — Setup completo e idempotente
-- Cole este bloco INTEIRO no SQL Editor do Supabase e clique em Run.
-- Pode executar quantas vezes quiser: não gera erro se já existir.
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Extensões
-- ------------------------------------------------------------
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ------------------------------------------------------------
-- 2. Tipos (enums) — criados apenas se não existirem
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('admin', 'client');
  end if;
  if not exists (select 1 from pg_type where typname = 'client_status') then
    create type public.client_status as enum ('active', 'invited', 'archived');
  end if;
  if not exists (select 1 from pg_type where typname = 'project_status') then
    create type public.project_status as enum ('planning', 'in_progress', 'review', 'delivered', 'archived');
  end if;
  if not exists (select 1 from pg_type where typname = 'file_status') then
    create type public.file_status as enum ('internal', 'pending', 'approved', 'released');
  end if;
  if not exists (select 1 from pg_type where typname = 'approval_status') then
    create type public.approval_status as enum ('pending', 'approved', 'changes_requested');
  end if;
  if not exists (select 1 from pg_type where typname = 'agent_action_status') then
    create type public.agent_action_status as enum ('proposed', 'confirmed', 'executed', 'failed', 'cancelled');
  end if;
  if not exists (select 1 from pg_type where typname = 'order_status') then
    create type public.order_status as enum ('pending', 'paid', 'failed', 'refunded', 'cancelled');
  end if;
  if not exists (select 1 from pg_type where typname = 'subscription_status') then
    create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'cancelled', 'paused');
  end if;
end $$;

-- ------------------------------------------------------------
-- 3. Tabelas — criadas apenas se não existirem
-- ------------------------------------------------------------
create table if not exists public.clients (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  slug          text not null unique,
  email         text,
  phone         text,
  status        public.client_status not null default 'invited',
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  full_name     text,
  avatar_url    text,
  role          public.user_role not null default 'client',
  client_id     uuid references public.clients (id) on delete set null,
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null,
  kind        text not null default 'project' check (kind in ('project', 'file')),
  client_id   uuid references public.clients (id) on delete cascade,
  color       text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.projects (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid references public.clients (id) on delete cascade,
  name          text not null,
  slug          text not null unique,
  summary       text,
  description   text,
  category      text,
  tags          text[] not null default '{}',
  status        public.project_status not null default 'planning',
  cover_url     text,
  accent_color  text default '#F94B20',
  published     boolean not null default false,
  sort_order    int not null default 0,
  started_at    date,
  delivered_at  date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.folders (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  parent_id   uuid references public.folders (id) on delete cascade,
  name        text not null,
  path        text not null,
  sort_order  int not null default 0,
  created_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, path)
);

create table if not exists public.files (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.projects (id) on delete cascade,
  folder_id           uuid references public.folders (id) on delete set null,
  client_id           uuid references public.clients (id) on delete cascade,
  name                text not null,
  description         text,
  category            text,
  storage_bucket      text not null default 'client-files',
  storage_path        text not null,
  mime_type           text,
  size_bytes          bigint not null default 0,
  checksum            text,
  current_version     int not null default 1,
  status              public.file_status not null default 'internal',
  is_visible_to_client boolean not null default false,
  uploaded_by         uuid references public.profiles (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (project_id, storage_path)
);

create table if not exists public.file_versions (
  id            uuid primary key default gen_random_uuid(),
  file_id       uuid not null references public.files (id) on delete cascade,
  version       int not null,
  storage_path  text not null,
  mime_type     text,
  size_bytes    bigint not null default 0,
  note          text,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  unique (file_id, version)
);

create table if not exists public.approvals (
  id            uuid primary key default gen_random_uuid(),
  file_id       uuid not null references public.files (id) on delete cascade,
  project_id    uuid not null references public.projects (id) on delete cascade,
  client_id     uuid references public.clients (id) on delete cascade,
  status        public.approval_status not null default 'pending',
  comment       text,
  requested_by  uuid references public.profiles (id),
  decided_by    uuid references public.profiles (id),
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id            bigint generated always as identity primary key,
  actor_id      uuid references public.profiles (id),
  actor_role    public.user_role,
  action        text not null,
  entity_type   text not null,
  entity_id     text,
  summary       text,
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create table if not exists public.agent_conversations (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.profiles (id) on delete cascade,
  title       text not null default 'Nova conversa',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.agent_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.agent_conversations (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'tool', 'system')),
  content         text not null default '',
  tool_calls      jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now()
);

create table if not exists public.agent_actions (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.agent_conversations (id) on delete set null,
  message_id      uuid references public.agent_messages (id) on delete set null,
  admin_id        uuid references public.profiles (id),
  action_type     text not null,
  status          public.agent_action_status not null default 'proposed',
  proposal        jsonb not null default '{}'::jsonb,
  result          jsonb,
  client_id       uuid references public.clients (id) on delete set null,
  project_id      uuid references public.projects (id) on delete set null,
  created_at      timestamptz not null default now(),
  confirmed_at    timestamptz,
  executed_at     timestamptz
);

create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid references public.clients (id) on delete set null,
  project_id    uuid references public.projects (id) on delete set null,
  description   text not null,
  amount_cents  int not null check (amount_cents >= 0),
  currency      text not null default 'BRL',
  status        public.order_status not null default 'pending',
  provider      text,
  provider_ref  text,
  checkout_enabled boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.clients (id) on delete cascade,
  plan_code         text not null,
  status            public.subscription_status not null default 'trialing',
  provider          text,
  provider_ref      text,
  current_period_start timestamptz,
  current_period_end   timestamptz,
  trial_ends_at     timestamptz,
  access_on_past_due boolean not null default true,
  cancel_at_period_end boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id            uuid primary key default gen_random_uuid(),
  provider      text not null,
  event_id      text not null,
  type          text not null,
  payload       jsonb not null,
  signature_ok  boolean not null default false,
  processed_at  timestamptz,
  error         text,
  received_at   timestamptz not null default now(),
  unique (provider, event_id)
);

create table if not exists public.notifications (
  id            uuid primary key default gen_random_uuid(),
  type          text not null,
  recipient     text not null,
  subject       text not null,
  body          text not null,
  metadata      jsonb not null default '{}'::jsonb,
  status        text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  provider_ref  text,
  error         text,
  created_at    timestamptz not null default now(),
  sent_at       timestamptz
);

-- ------------------------------------------------------------
-- 4. Índices — criados apenas se não existirem
-- ------------------------------------------------------------
create index if not exists profiles_client_id_idx on public.profiles (client_id);
create index if not exists profiles_role_idx on public.profiles (role);

create index if not exists categories_global_uidx on public.categories (slug, kind) where client_id is null;
create index if not exists categories_client_uidx on public.categories (slug, kind, client_id) where client_id is not null;
create index if not exists categories_kind_idx on public.categories (kind, client_id);

create index if not exists projects_client_idx on public.projects (client_id);
create index if not exists projects_published_idx on public.projects (published, sort_order desc);
create index if not exists projects_status_idx on public.projects (status);
create index if not exists projects_search_idx on public.projects using gin (to_tsvector('portuguese', coalesce(name, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(description, '')));

create index if not exists folders_project_idx on public.folders (project_id, path);
create index if not exists folders_parent_idx on public.folders (parent_id);

create index if not exists files_project_idx on public.files (project_id, folder_id);
create index if not exists files_client_idx on public.files (client_id);
create index if not exists files_visible_idx on public.files (client_id, is_visible_to_client, status);
create index if not exists files_search_idx on public.files using gin (to_tsvector('portuguese', coalesce(name, '') || ' ' || coalesce(description, '')));

create index if not exists file_versions_file_idx on public.file_versions (file_id, version desc);

create index if not exists approvals_file_idx on public.approvals (file_id, status);
create index if not exists approvals_client_idx on public.approvals (client_id, status);

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

create index if not exists agent_conversations_admin_idx on public.agent_conversations (admin_id, updated_at desc);
create index if not exists agent_messages_conversation_idx on public.agent_messages (conversation_id, created_at);
create index if not exists agent_actions_status_idx on public.agent_actions (status, created_at desc);

create index if not exists orders_client_idx on public.orders (client_id, status);
create unique index if not exists orders_provider_ref_uidx on public.orders (provider, provider_ref) where provider_ref is not null;

create index if not exists subscriptions_client_idx on public.subscriptions (client_id, status);
create unique index if not exists subscriptions_provider_uidx on public.subscriptions (provider, provider_ref) where provider_ref is not null;

create index if not exists notifications_status_idx on public.notifications (status, created_at);

-- ------------------------------------------------------------
-- 5. Row Level Security — habilitar em todas as tabelas
-- ------------------------------------------------------------
alter table public.clients          enable row level security;
alter table public.profiles         enable row level security;
alter table public.categories       enable row level security;
alter table public.projects         enable row level security;
alter table public.folders          enable row level security;
alter table public.files            enable row level security;
alter table public.file_versions    enable row level security;
alter table public.approvals        enable row level security;
alter table public.audit_logs       enable row level security;
alter table public.agent_conversations enable row level security;
alter table public.agent_messages   enable row level security;
alter table public.agent_actions    enable row level security;
alter table public.orders           enable row level security;
alter table public.subscriptions    enable row level security;
alter table public.webhook_events   enable row level security;
alter table public.notifications    enable row level security;

-- ------------------------------------------------------------
-- 6. Funções auxiliares
-- ------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create or replace function public.current_client_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select client_id from public.profiles where id = auth.uid();
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.current_client_id() from public;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.current_client_id() to authenticated, service_role;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.log_audit()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = v_actor;
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, summary, metadata)
  values (
    v_actor, v_role, tg_argv[0], tg_table_name,
    coalesce(new.id::text, old.id::text),
    tg_argv[1],
    case when tg_nargs > 2 then jsonb_build_object('row', to_jsonb(new)) else '{}'::jsonb end
  );
  return coalesce(new, old);
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, client_id)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(coalesce(new.email,''), '@', 1)),
    'client',
    nullif(new.raw_user_meta_data->>'client_id', '')::uuid
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.guard_profile_changes()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     or new.client_id is distinct from old.client_id
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email then
    if not public.is_admin() then
      raise exception 'Sem permissão para alterar papel, vínculo de cliente, status ou e-mail.' using errcode = '42501';
    end if;
    if current_setting('request.jwt.claim.role', true) = 'authenticated' then
      raise exception 'Alteração de conta administrada pelo painel (service_role).' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 7. Políticas RLS — criadas apenas se não existirem
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'profiles' and policyname = 'profiles: le o proprio registro') then
    create policy "profiles: le o proprio registro" on public.profiles for select to authenticated using (id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'profiles' and policyname = 'profiles: admin le tudo') then
    create policy "profiles: admin le tudo" on public.profiles for select to authenticated using (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'profiles' and policyname = 'profiles: atualiza o proprio registro') then
    create policy "profiles: atualiza o proprio registro" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'profiles' and policyname = 'profiles: admin atualiza qualquer um') then
    create policy "profiles: admin atualiza qualquer um" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'clients' and policyname = 'clients: admin gerencia') then
    create policy "clients: admin gerencia" on public.clients for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'clients' and policyname = 'clients: cliente le a propria conta') then
    create policy "clients: cliente le a propria conta" on public.clients for select to authenticated using (id = public.current_client_id());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'categories' and policyname = 'categories: admin gerencia') then
    create policy "categories: admin gerencia" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'categories' and policyname = 'categories: cliente le as proprias e globais') then
    create policy "categories: cliente le as proprias e globais" on public.categories for select to authenticated using (client_id is null or client_id = public.current_client_id());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'projects' and policyname = 'projects: admin gerencia') then
    create policy "projects: admin gerencia" on public.projects for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'projects' and policyname = 'projects: cliente le os proprios') then
    create policy "projects: cliente le os proprios" on public.projects for select to authenticated using (client_id = public.current_client_id());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'folders' and policyname = 'folders: admin gerencia') then
    create policy "folders: admin gerencia" on public.folders for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'folders' and policyname = 'folders: cliente le pastas dos proprios projetos') then
    create policy "folders: cliente le pastas dos proprios projetos" on public.folders for select to authenticated using (
      exists (select 1 from public.projects p where p.id = folders.project_id and p.client_id = public.current_client_id())
    );
  end if;

  if not exists (select 1 from pg_policies where tablename = 'files' and policyname = 'files: admin gerencia') then
    create policy "files: admin gerencia" on public.files for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'files' and policyname = 'files: cliente ve apenas liberados') then
    create policy "files: cliente ve apenas liberados" on public.files for select to authenticated using (
      client_id = public.current_client_id() and is_visible_to_client and status in ('approved', 'released')
    );
  end if;

  if not exists (select 1 from pg_policies where tablename = 'file_versions' and policyname = 'file_versions: admin gerencia') then
    create policy "file_versions: admin gerencia" on public.file_versions for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'file_versions' and policyname = 'file_versions: cliente le versoes de arquivos liberados') then
    create policy "file_versions: cliente le versoes de arquivos liberados" on public.file_versions for select to authenticated using (
      exists (select 1 from public.files f where f.id = file_versions.file_id and f.client_id = public.current_client_id() and f.is_visible_to_client and f.status in ('approved', 'released'))
    );
  end if;

  if not exists (select 1 from pg_policies where tablename = 'approvals' and policyname = 'approvals: admin gerencia') then
    create policy "approvals: admin gerencia" on public.approvals for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'approvals' and policyname = 'approvals: cliente ve e decide os proprios') then
    create policy "approvals: cliente ve e decide os proprios" on public.approvals for select to authenticated using (client_id = public.current_client_id());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'approvals' and policyname = 'approvals: cliente responde') then
    create policy "approvals: cliente responde" on public.approvals for update to authenticated using (client_id = public.current_client_id() and status = 'pending') with check (client_id = public.current_client_id());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'audit_logs' and policyname = 'audit: admin le') then
    create policy "audit: admin le" on public.audit_logs for select to authenticated using (public.is_admin());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'agent_conversations' and policyname = 'agent: somente admin') then
    create policy "agent: somente admin" on public.agent_conversations for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'agent_messages' and policyname = 'agent messages: somente admin') then
    create policy "agent messages: somente admin" on public.agent_messages for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'agent_actions' and policyname = 'agent actions: somente admin') then
    create policy "agent actions: somente admin" on public.agent_actions for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'orders' and policyname = 'orders: admin gerencia') then
    create policy "orders: admin gerencia" on public.orders for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'orders' and policyname = 'orders: cliente le os proprios') then
    create policy "orders: cliente le os proprios" on public.orders for select to authenticated using (client_id = public.current_client_id());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'subscriptions' and policyname = 'subscriptions: admin gerencia') then
    create policy "subscriptions: admin gerencia" on public.subscriptions for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'subscriptions' and policyname = 'subscriptions: cliente le a propria') then
    create policy "subscriptions: cliente le a propria" on public.subscriptions for select to authenticated using (client_id = public.current_client_id());
  end if;

  if not exists (select 1 from pg_policies where tablename = 'notifications' and policyname = 'notifications: admin le') then
    create policy "notifications: admin le" on public.notifications for select to authenticated using (public.is_admin());
  end if;
end $$;

-- ------------------------------------------------------------
-- 8. Triggers — atual_at, auditoria, novo usuário
-- ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['clients','profiles','projects','folders','files','orders','subscriptions','agent_conversations']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end $$;

create trigger if not exists files_audit
  after insert or update or delete on public.files
  for each row execute function public.log_audit('file_change', 'Alteracao de arquivo', 2);

create trigger if not exists projects_audit
  after insert or update or delete on public.projects
  for each row execute function public.log_audit('project_change', 'Alteracao de projeto');

create trigger if not exists approvals_audit
  after update on public.approvals
  for each row execute function public.log_audit('approval_decision', 'Decisao de aprovacao');

create trigger if not exists agent_actions_audit
  after update on public.agent_actions
  for each row execute function public.log_audit('agent_action', 'Acao do agente de IA', 2);

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- ------------------------------------------------------------
-- 9. Permissões por coluna (reforço de segurança)
-- ------------------------------------------------------------
revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (full_name, avatar_url) on public.profiles to authenticated;

revoke insert, delete on public.approvals from authenticated, anon;
grant update (status, comment, decided_by, decided_at) on public.approvals to authenticated;

revoke insert, update, delete on public.audit_logs from authenticated, anon;
grant select on public.audit_logs to authenticated;

revoke all on public.webhook_events from authenticated, anon;
revoke insert, update, delete on public.notifications from authenticated, anon;
grant select on public.notifications to authenticated;

-- ------------------------------------------------------------
-- 10. Storage — buckets
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('portfolio',  'portfolio',  true,  26214400, array['image/*', 'video/*']),
  ('brand',      'brand',      true,  10485760, array['image/*', 'font/*', 'application/pdf']),
  ('client-files', 'client-files', false, 104857600, array['image/*', 'video/*', 'application/pdf', 'application/zip', 'application/x-zip-compressed', 'text/*', 'font/*', 'application/octet-stream'])
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- 11. Storage — políticas (criadas apenas se não existirem)
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: portfolio publico') then
    create policy "storage: portfolio publico" on storage.objects for select to public using (bucket_id in ('portfolio', 'brand'));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin faz upload em portfolio e brand') then
    create policy "storage: admin faz upload em portfolio e brand" on storage.objects for insert to authenticated with check (public.is_admin() and bucket_id in ('portfolio', 'brand'));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin altera portfolio e brand') then
    create policy "storage: admin altera portfolio e brand" on storage.objects for update to authenticated using (public.is_admin() and bucket_id in ('portfolio', 'brand'));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin remove de portfolio e brand') then
    create policy "storage: admin remove de portfolio e brand" on storage.objects for delete to authenticated using (public.is_admin() and bucket_id = 'portfolio');
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin le client-files') then
    create policy "storage: admin le client-files" on storage.objects for select to authenticated using (public.is_admin() and bucket_id = 'client-files');
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin grava client-files') then
    create policy "storage: admin grava client-files" on storage.objects for insert to authenticated with check (public.is_admin() and bucket_id = 'client-files' and (storage.foldername(name))[1] is not null);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin altera client-files') then
    create policy "storage: admin altera client-files" on storage.objects for update to authenticated using (public.is_admin() and bucket_id = 'client-files');
  end if;
  if not exists (select 1 from pg_policies where tablename = 'objects' and schemaname = 'storage' and policyname = 'storage: admin remove client-files') then
    create policy "storage: admin remove client-files" on storage.objects for delete to authenticated using (public.is_admin() and bucket_id = 'client-files');
  end if;
end $$;

-- ------------------------------------------------------------
-- 11. Dados fictícios de demonstração (seed)
-- ------------------------------------------------------------
insert into public.categories (name, slug, kind, sort_order) values
  ('Identidade Visual', 'identidade-visual', 'project', 1),
  ('Embalagens',        'embalagens',        'project', 2),
  ('Motion',            'motion',            'project', 3),
  ('Social Media',      'social-media',      'project', 4),
  ('Web',               'web',               'project', 5)
on conflict do nothing;

insert into public.categories (name, slug, kind, sort_order) values
  ('Logo principal',    'logo-principal',    'file', 1),
  ('Aplicações',        'aplicacoes',        'file', 2),
  ('Arquivos finais',   'arquivos-finais',   'file', 3)
on conflict do nothing;

insert into public.clients (name, slug, email, status, notes) values
  ('Brokados Burguer', 'brokados-burguer', 'contato@exemplo.com', 'active',  'Cliente fictício de demonstração.'),
  ('Casa Nuvem',       'casa-nuvem',       'contato@exemplo.com', 'active',  'Cliente fictício de demonstração.'),
  ('Ateliê Vert',      'atelie-vert',      'contato@exemplo.com', 'invited', 'Cliente fictício de demonstração.')
on conflict (slug) do nothing;

insert into public.projects
  (client_id, name, slug, summary, description, category, tags, status, published, sort_order, accent_color)
select c.id, v.name, v.slug, v.summary, v.description, v.category, v.tags, v.status::public.project_status, v.published, v.sort_order, v.accent
from (values
  ('brokados-burguer', 'Brokados — Identidade Visual',
   'brokados-identidade-visual',
   'Sistema de marca completo para hamburgueria: logotipo, paleta, tipografia e aplicações.',
   'Projeto fictício de demonstração.',
   'Identidade Visual', array['logo','branding','food'], 'delivered', true, 1, '#F94B20'),
  ('brokados-burguer', 'Brokados — Embalagens',
   'brokados-embalagens',
   'Linha de embalagens primárias e secundárias com sistema de selos e avisos.',
   'Projeto fictício de demonstração.',
   'Embalagens', array['packaging','print'], 'in_progress', true, 2, '#F94B20'),
  ('casa-nuvem', 'Casa Nuvem — Marca e Motion',
   'casa-nuvem-marca-motion',
   'Identidade visual assinada por movimento: aberturas, vinhetes e selos animados.',
   'Projeto fictício de demonstração.',
   'Motion', array['motion','branding'], 'review', true, 3, '#F94B20'),
  ('atelie-vert', 'Ateliê Vert — Social Media',
   'atelie-vert-social',
   'Grade editorial para feed e stories, com templates autorais.',
   'Projeto fictício de demonstração.',
   'Social Media', array['social','editorial'], 'planning', false, 4, '#F94B20')
) as v(client_slug, name, slug, summary, description, category, tags, status, published, sort_order, accent)
join public.clients c on c.slug = v.client_slug
on conflict (slug) do nothing;

insert into public.folders (project_id, name, path, sort_order)
select p.id, f.name, f.path, f.sort_order
from (values
  ('brokados-identidade-visual', 'Logo principal', 'logo-principal', 1),
  ('brokados-identidade-visual', 'Aplicações',     'aplicacoes',     2),
  ('brokados-identidade-visual', 'Arquivos finais','arquivos-finais',3),
  ('brokados-embalagens',        'Embalagens',     'embalagens',     1),
  ('casa-nuvem-marca-motion',    'Motion',         'motion',         1)
) as v(project_slug, name, path, sort_order)
join public.projects p on p.slug = v.project_slug
on conflict (project_id, path) do nothing;

insert into public.files
  (project_id, folder_id, client_id, name, description, category, storage_path,
   mime_type, size_bytes, status, is_visible_to_client)
select
  p.id,
  f.id,
  p.client_id,
  a.name,
  a.description,
  a.category,
  'demo/' || p.slug || '/' || a.path,
  'image/png',
  a.size,
  a.status::public.file_status,
  a.visible
from (values
  ('brokados-identidade-visual', 'logo-principal', 'brokados-logo-principal.png',
   'Logotipo principal em PNG com fundo transparente.', 'Logo principal', 1, 'released', true),
  ('brokados-identidade-visual', 'logo-principal', 'brokados-logo-vertical.png',
   'Versão vertical para uso em perfil e carimbo.', 'Logo principal', 1, 'released', true),
  ('brokados-identidade-visual', 'aplicacoes', 'brokados-aplicacao-uniforme.png',
   'Aplicação da marca em uniforme (fictício).', 'Aplicações', 1, 'approved', true),
  ('brokados-embalagens', 'embalagens', 'brokados-saco-xadrez.png',
   'Saco xadrez americano com selo da marca (fictício).', 'Aplicações', 2, 'pending', true),
  ('casa-nuvem-marca-motion', 'motion', 'casa-nuvem-vinheta-v1.mp4',
   'Vinheta de abertura — versão 1 (fictícia).', 'Arquivos finais', 1, 'internal', false)
) as a(project_slug, folder_path, name, description, category, version, status, visible)
join public.projects p on p.slug = a.project_slug
join public.folders f on f.project_id = p.id and f.path = a.folder_path
on conflict (project_id, storage_path) do nothing;

insert into public.file_versions (file_id, version, storage_path, mime_type, size_bytes, note)
select f.id, v.version, f.storage_path || '?v=' || v.version, f.mime_type, f.size_bytes, v.note
from public.files f
join (values
  ('brokados-logo-principal.png', 1, 'Versão inicial.'),
  ('brokados-saco-xadrez.png',    1, 'Versão inicial.'),
  ('casa-nuvem-vinheta-v1.mp4',   1, 'Versão inicial.')
) as v(name, version, note) on f.name = v.name
on conflict (file_id, version) do nothing;

insert into public.approvals (file_id, project_id, client_id, status, comment)
select f.id, f.project_id, f.client_id, 'pending', 'Aguardando aprovação do cliente (demonstração).'
from public.files f
where f.name = 'brokados-saco-xadrez.png'
on conflict do nothing;

insert into public.notifications (type, recipient, subject, body, status, sent_at)
values
  ('demo', 'contato@exemplo.com', 'Novo arquivo disponível',
   'Um novo arquivo foi liberado na sua área do cliente (demonstração).', 'sent', now())
on conflict do nothing;

-- ============================================================================
-- Fim do setup completo
-- ============================================================================
