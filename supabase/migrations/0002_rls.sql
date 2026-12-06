-- ============================================================================
-- FOCUSK STUDIO — Row Level Security
--
-- Dupla barreira: as regras são aplicadas NO BANCO (RLS) e novamente na API.
-- A interface nunca é fonte de autorização.
-- ============================================================================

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

-- ---------------------------------------------------------------------------
-- Funções auxiliares (security definer: evitam recursão de RLS em profiles)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and role = 'admin'
       and is_active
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

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles: le o proprio registro"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles: admin le tudo"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

create policy "profiles: atualiza o proprio registro"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles: admin atualiza qualquer um"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Sem policy de INSERT para authenticated: perfis nascem do trigger de auth
-- ou da API administrativa. Conta admin não nasce de cadastro público.

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create policy "clients: admin gerencia"
  on public.clients for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "clients: cliente le a propria conta"
  on public.clients for select
  to authenticated
  using (id = public.current_client_id());

-- ---------------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------------
create policy "categories: admin gerencia"
  on public.categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "categories: cliente le as proprias e globais"
  on public.categories for select
  to authenticated
  using (
    client_id is null
    or client_id = public.current_client_id()
  );

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create policy "projects: admin gerencia"
  on public.projects for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "projects: cliente le os proprios"
  on public.projects for select
  to authenticated
  using (client_id = public.current_client_id());

-- Leitura pública do portfólio acontece pela API (service_role) filtrando
-- published = true; não há policy de anon aqui de propósito.

-- ---------------------------------------------------------------------------
-- folders
-- ---------------------------------------------------------------------------
create policy "folders: admin gerencia"
  on public.folders for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "folders: cliente le pastas dos proprios projetos"
  on public.folders for select
  to authenticated
  using (
    exists (
      select 1 from public.projects p
       where p.id = folders.project_id
         and p.client_id = public.current_client_id()
    )
  );

-- ---------------------------------------------------------------------------
-- files  (cliente só vê o que está liberado)
-- ---------------------------------------------------------------------------
create policy "files: admin gerencia"
  on public.files for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "files: cliente ve apenas liberados"
  on public.files for select
  to authenticated
  using (
    client_id = public.current_client_id()
    and is_visible_to_client
    and status in ('approved', 'released')
  );

-- ---------------------------------------------------------------------------
-- file_versions
-- ---------------------------------------------------------------------------
create policy "file_versions: admin gerencia"
  on public.file_versions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "file_versions: cliente le versoes de arquivos liberados"
  on public.file_versions for select
  to authenticated
  using (
    exists (
      select 1 from public.files f
       where f.id = file_versions.file_id
         and f.client_id = public.current_client_id()
         and f.is_visible_to_client
         and f.status in ('approved', 'released')
    )
  );

-- ---------------------------------------------------------------------------
-- approvals
-- ---------------------------------------------------------------------------
create policy "approvals: admin gerencia"
  on public.approvals for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "approvals: cliente ve e decide os proprios"
  on public.approvals for select
  to authenticated
  using (client_id = public.current_client_id());

create policy "approvals: cliente responde"
  on public.approvals for update
  to authenticated
  using (client_id = public.current_client_id() and status = 'pending')
  with check (client_id = public.current_client_id());

-- ---------------------------------------------------------------------------
-- audit_logs  (append-only: só admin lê; escrita é feita por service_role)
-- ---------------------------------------------------------------------------
create policy "audit: admin le"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- agent (privado da administradora)
-- ---------------------------------------------------------------------------
create policy "agent: somente admin"
  on public.agent_conversations for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "agent messages: somente admin"
  on public.agent_messages for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "agent actions: somente admin"
  on public.agent_actions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- billing
-- ---------------------------------------------------------------------------
create policy "orders: admin gerencia"
  on public.orders for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "orders: cliente le os proprios"
  on public.orders for select
  to authenticated
  using (client_id = public.current_client_id());

create policy "subscriptions: admin gerencia"
  on public.subscriptions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "subscriptions: cliente le a propria"
  on public.subscriptions for select
  to authenticated
  using (client_id = public.current_client_id());

-- webhook_events e notifications: somente service_role (não há policy).
create policy "notifications: admin le"
  on public.notifications for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Triggers de auditoria (não gravam segredos)
-- ---------------------------------------------------------------------------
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
    v_actor,
    v_role,
    tg_argv[0],
    tg_table_name,
    coalesce(new.id::text, old.id::text),
    tg_argv[1],
    case when tg_nargs > 2 then jsonb_build_object('row', to_jsonb(new)) else '{}'::jsonb end
  );
  return coalesce(new, old);
end;
$$;

-- Registro de alterações sensíveis em arquivos
create trigger files_audit
  after insert or update or delete on public.files
  for each row execute function public.log_audit('file_change', 'Alteracao de arquivo', 2);

create trigger projects_audit
  after insert or update or delete on public.projects
  for each row execute function public.log_audit('project_change', 'Alteracao de projeto');

create trigger approvals_audit
  after update on public.approvals
  for each row execute function public.log_audit('approval_decision', 'Decisao de aprovacao');

create trigger agent_actions_audit
  after update on public.agent_actions
  for each row execute function public.log_audit('agent_action', 'Acao do agente de IA', 2);

-- ---------------------------------------------------------------------------
-- Recriação do trigger de novo usuário (papel SEMPRE 'client')
-- ---------------------------------------------------------------------------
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nunca confiar em metadados de cadastro para elevar papel.
comment on function public.handle_new_user() is
  'Cria perfil com papel client. Papel admin NUNCA vem de metadado de cadastro público.';
