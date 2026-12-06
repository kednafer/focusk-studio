-- ============================================================================
-- FOCUSK STUDIO — Reforço de segurança
--
-- Motivo: as policies de UPDATE de `profiles` e `approvals` garantiam que o
-- usuário só alterasse as PRÓPRIAS linhas, mas não impediam que ele alterasse
-- CAMPOS sensíveis dessas linhas (ex.: elevar o próprio papel para 'admin').
--
-- Este arquivo aplica três camadas:
--   1. Permissão por COLUNA no banco (não depende da interface).
--   2. Trigger de guarda para mudanças de papel/cliente/status.
--   3. Revogação explícita de INSERT/DELETE onde não fazem sentido.
--
-- Papel administrativo é atribuído por service_role (painel/migração), nunca
-- pelo próprio usuário autenticado.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Colunas que o usuário autenticado pode alterar em profiles
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (full_name, avatar_url) on public.profiles to authenticated;

comment on column public.profiles.role is
  'Papel do usuário. ALTERAÇÃO BLOQUEADA para authenticated: só service_role (painel/migração).';

-- ---------------------------------------------------------------------------
-- 2. Colunas que o cliente pode alterar em approvals (apenas sua decisão)
-- ---------------------------------------------------------------------------
revoke insert, delete on public.approvals from authenticated, anon;
grant update (status, comment, decided_by, decided_at) on public.approvals to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Auditoria é append-only para o papel autenticado
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.audit_logs from authenticated, anon;
grant select on public.audit_logs to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Webhooks e notificações: escrita exclusiva do service_role
-- ---------------------------------------------------------------------------
revoke all on public.webhook_events from authenticated, anon;
revoke insert, update, delete on public.notifications from authenticated, anon;
grant select on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Guarda de integridade em profiles
--    Redundante com as grants acima: se uma policy ou grant errar, o trigger
--    ainda impede a elevação de privilégio.
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     or new.client_id is distinct from old.client_id
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email then

    if not public.is_admin() then
      raise exception 'Sem permissão para alterar papel, vinculação de cliente, status ou e-mail.'
        using errcode = '42501';
    end if;

    -- Só o service_role (ou migração) muda esses campos; authenticated é
    -- bloqueado mesmo quando o caller é admin, pois o painel usa service_role.
    if current_setting('request.jwt.claim.role', true) = 'authenticated' then
      raise exception 'Alteração de conta administrada pelo painel (service_role).'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row
  execute function public.guard_profile_changes();

comment on function public.guard_profile_changes() is
  'Impede elevação de privilégio: papel, vínculo de cliente, status e e-mail não mudam pelo usuário autenticado.';
