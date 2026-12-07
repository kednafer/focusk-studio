-- ---------------------------------------------------------------------------
-- 0007 — Correção da guarda de profiles
--
-- Problema: a função `guard_profile_changes()` (0005) exigia `is_admin()` para
-- qualquer alteração de papel/vínculo/status/e-mail. Em sessões de migração
-- (SQL Editor, role `postgres`) e em chamadas com `service_role` não existe
-- JWT de usuário, então `is_admin()` é falso e a promoção era impossível.
--
-- Correção: permitir explicitamente:
--   - `service_role` (painel/API confiável);
--   - sessões de migração (`postgres` / `supabase_admin`);
-- mantendo bloqueado o usuário `authenticated` comum — mesmo que seja admin,
-- pois o painel opera com service_role.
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

    -- Painel/API (service_role) e migrações (SQL Editor) são confiáveis.
    if current_setting('request.jwt.claim.role', true) = 'service_role'
       or session_user in ('postgres', 'supabase_admin') then
      return new;
    end if;

    if not public.is_admin() then
      raise exception 'Sem permissão para alterar papel, vinculação de cliente, status ou e-mail.'
        using errcode = '42501';
    end if;

    -- Usuário autenticado (mesmo admin) não altera esses campos diretamente.
    if current_setting('request.jwt.claim.role', true) = 'authenticated' then
      raise exception 'Alteração de conta administrada pelo painel (service_role).'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.guard_profile_changes() is
  'Impede elevação de privilégio por usuário autenticado; permite service_role e migrações.';
