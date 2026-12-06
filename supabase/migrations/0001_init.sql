-- ============================================================================
-- FOCUSK STUDIO — Esquema inicial
-- PostgreSQL 15+ / Supabase
--
-- Este arquivo cria a estrutura completa de clientes, projetos, pastas,
-- arquivos, versões, aprovações, cobranças e auditoria.
--
-- Regras de segurança:
--   * Toda tabela relevante tem RLS habilitado.
--   * O papel (role) é lido de `profiles.role`, nunca do cliente.
--   * Contas administrativas NÃO são criadas por cadastro público.
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('admin', 'client');
create type public.client_status as enum ('active', 'invited', 'archived');
create type public.project_status as enum ('planning', 'in_progress', 'review', 'delivered', 'archived');
create type public.file_status as enum ('internal', 'pending', 'approved', 'released');
create type public.approval_status as enum ('pending', 'approved', 'changes_requested');
create type public.agent_action_status as enum ('proposed', 'confirmed', 'executed', 'failed', 'cancelled');
create type public.order_status as enum ('pending', 'paid', 'failed', 'refunded', 'cancelled');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'cancelled', 'paused');

-- ---------------------------------------------------------------------------
-- Clients (organização do cliente)
-- ---------------------------------------------------------------------------
create table public.clients (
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

comment on table public.clients is 'Organização/conta de cliente. Um cliente acessa somente os próprios dados.';
-- ---------------------------------------------------------------------------
-- Profiles (usuários vinculados ao auth.users do Supabase)
-- ---------------------------------------------------------------------------
create table public.profiles (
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

create index profiles_client_id_idx on public.profiles (client_id);
create index profiles_role_idx on public.profiles (role);

comment on column public.profiles.role is
  'NUNCA lido de metadados de cadastro. Conta administrativa só é criada/atribuída por outra administradora ou por migração.';

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null,
  kind        text not null default 'project' check (kind in ('project', 'file')),
  client_id   uuid references public.clients (id) on delete cascade,
  color       text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- Categorias globais (client_id nulo) são únicas por slug+kind;
-- categorias de cliente são únicas por slug+kind dentro do cliente.
create unique index categories_global_uidx on public.categories (slug, kind)
  where client_id is null;
create unique index categories_client_uidx on public.categories (slug, kind, client_id)
  where client_id is not null;

create index categories_kind_idx on public.categories (kind, client_id);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table public.projects (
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

create index projects_client_idx on public.projects (client_id);
create index projects_published_idx on public.projects (published, sort_order desc);
create index projects_status_idx on public.projects (status);
create index projects_search_idx on public.projects using gin (to_tsvector('portuguese', coalesce(name, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(description, '')));

-- ---------------------------------------------------------------------------
-- Folders (pastas de arquivos, hierárquicas por projeto)
-- ---------------------------------------------------------------------------
create table public.folders (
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

create index folders_project_idx on public.folders (project_id, path);
create index folders_parent_idx on public.folders (parent_id);

-- ---------------------------------------------------------------------------
-- Files + versions
-- ---------------------------------------------------------------------------
create table public.files (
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

create index files_project_idx on public.files (project_id, folder_id);
create index files_client_idx on public.files (client_id);
create index files_visible_idx on public.files (client_id, is_visible_to_client, status);
create index files_search_idx on public.files using gin (to_tsvector('portuguese', coalesce(name, '') || ' ' || coalesce(description, '')));

create table public.file_versions (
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

create index file_versions_file_idx on public.file_versions (file_id, version desc);

-- ---------------------------------------------------------------------------
-- Approvals
-- ---------------------------------------------------------------------------
create table public.approvals (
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

create index approvals_file_idx on public.approvals (file_id, status);
create index approvals_client_idx on public.approvals (client_id, status);

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
create table public.audit_logs (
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

create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

comment on table public.audit_logs is 'Histórico de ações: data, responsável e resultado. NUNCA gravar senhas, tokens ou chaves.';

-- ---------------------------------------------------------------------------
-- AI agent
-- ---------------------------------------------------------------------------
create table public.agent_conversations (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.profiles (id) on delete cascade,
  title       text not null default 'Nova conversa',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index agent_conversations_admin_idx on public.agent_conversations (admin_id, updated_at desc);

create table public.agent_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.agent_conversations (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'tool', 'system')),
  content         text not null default '',
  tool_calls      jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now()
);

create index agent_messages_conversation_idx on public.agent_messages (conversation_id, created_at);

create table public.agent_actions (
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

create index agent_actions_status_idx on public.agent_actions (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Payments (módulo integrado, cobrança desativada)
-- ---------------------------------------------------------------------------
create table public.orders (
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

create index orders_client_idx on public.orders (client_id, status);
create unique index orders_provider_ref_uidx on public.orders (provider, provider_ref)
  where provider_ref is not null;

create table public.subscriptions (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.clients (id) on delete cascade,
  plan_code         text not null,
  status            public.subscription_status not null default 'trialing',
  provider          text,
  provider_ref      text,
  current_period_start timestamptz,
  current_period_end   timestamptz,
  trial_ends_at     timestamptz,
  -- Regra de acesso configurável: falha de cobrança NÃO bloqueia nem apaga
  -- automaticamente a área de arquivos. Apenas sinaliza 'past_due'.
  access_on_past_due boolean not null default true,
  cancel_at_period_end boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index subscriptions_client_idx on public.subscriptions (client_id, status);
create unique index subscriptions_provider_uidx on public.subscriptions (provider, provider_ref)
  where provider_ref is not null;

create table public.webhook_events (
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

comment on table public.webhook_events is
  'event_id é único => idempotência. Evento só altera estado após assinatura válida.';

-- ---------------------------------------------------------------------------
-- Notifications / e-mails transacionais
-- ---------------------------------------------------------------------------
create table public.notifications (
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

create index notifications_status_idx on public.notifications (status, created_at);

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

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
