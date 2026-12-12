-- Activity logging for SCAG user-management operations.
-- Apply this migration before deploying the updated manage-user Edge Function.

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists activity_logs_occurred_at_idx
  on public.activity_logs (occurred_at desc);
create index if not exists activity_logs_actor_id_idx
  on public.activity_logs (actor_id);
create index if not exists activity_logs_entity_idx
  on public.activity_logs (entity_type, entity_id);

alter table public.activity_logs enable row level security;

drop policy if exists "Users with audit permission can read activity logs"
  on public.activity_logs;

create policy "Users with audit permission can read activity logs"
on public.activity_logs
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    where p.id = auth.uid()
      and p.is_active = true
      and (
        ur.role = 'super_admin'
        or coalesce(
          (
            select upo.is_granted
            from public.user_permission_overrides upo
            where upo.user_id = auth.uid()
              and upo.permission_code = 'audit.read'
            limit 1
          ),
          exists (
            select 1
            from public.role_permissions rp
            where rp.role = ur.role
              and rp.permission_code = 'audit.read'
          )
        ) = true
      )
  )
);

-- No INSERT/UPDATE/DELETE policy is granted to normal authenticated users.
-- Trusted Edge Functions using the service role can insert directly.

create or replace function public.capture_activity_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_entity_id text;
  v_action text;
  v_before jsonb := null;
  v_after jsonb := null;
begin
  -- Edge Functions use the service role and write their own logs with the
  -- authenticated caller ID. Avoid duplicate actor-less trigger records.
  if v_actor is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_table_name = 'profiles' then
    v_entity_id := case when tg_op = 'DELETE' then old.id::text else new.id::text end;
    if tg_op = 'INSERT' then
      v_action := 'USER_PROFILE_CREATED';
      v_after := to_jsonb(new) - 'created_at' - 'updated_at';
    elsif tg_op = 'UPDATE' then
      if old.username is not distinct from new.username
        and old.display_name is not distinct from new.display_name
        and old.is_active is not distinct from new.is_active then
        return new;
      end if;
      v_action := case
        when old.is_active is distinct from new.is_active
          and old.username is not distinct from new.username
          and old.display_name is not distinct from new.display_name
        then case when new.is_active then 'USER_ACTIVATED' else 'USER_DEACTIVATED' end
        else 'USER_PROFILE_UPDATED'
      end;
      v_before := jsonb_build_object(
        'username', old.username,
        'display_name', old.display_name,
        'is_active', old.is_active
      );
      v_after := jsonb_build_object(
        'username', new.username,
        'display_name', new.display_name,
        'is_active', new.is_active
      );
    else
      v_action := 'USER_PROFILE_DELETED';
      v_before := to_jsonb(old) - 'created_at' - 'updated_at';
    end if;

  elsif tg_table_name = 'user_roles' then
    v_entity_id := case when tg_op = 'DELETE' then old.user_id::text else new.user_id::text end;
    if tg_op = 'INSERT' then
      v_action := 'ROLE_ASSIGNED';
      v_after := jsonb_build_object('role', new.role);
    elsif tg_op = 'UPDATE' then
      if old.role is not distinct from new.role then return new; end if;
      v_action := 'ROLE_CHANGED';
      v_before := jsonb_build_object('role', old.role);
      v_after := jsonb_build_object('role', new.role);
    else
      v_action := 'ROLE_REMOVED';
      v_before := jsonb_build_object('role', old.role);
    end if;

  elsif tg_table_name = 'user_permission_overrides' then
    v_entity_id := case when tg_op = 'DELETE' then old.user_id::text else new.user_id::text end;
    if tg_op = 'INSERT' then
      v_action := case when new.is_granted then 'PERMISSION_GRANTED' else 'PERMISSION_DENIED' end;
      v_after := jsonb_build_object(
        'permission_code', new.permission_code,
        'is_granted', new.is_granted
      );
    elsif tg_op = 'UPDATE' then
      if old.is_granted is not distinct from new.is_granted then return new; end if;
      v_action := case when new.is_granted then 'PERMISSION_GRANTED' else 'PERMISSION_DENIED' end;
      v_before := jsonb_build_object(
        'permission_code', old.permission_code,
        'is_granted', old.is_granted
      );
      v_after := jsonb_build_object(
        'permission_code', new.permission_code,
        'is_granted', new.is_granted
      );
    else
      v_action := 'PERMISSION_OVERRIDE_REMOVED';
      v_before := jsonb_build_object(
        'permission_code', old.permission_code,
        'is_granted', old.is_granted
      );
    end if;
  else
    return null;
  end if;

  insert into public.activity_logs (
    actor_id, action, entity_type, entity_id, before_data, after_data
  ) values (
    v_actor, v_action, tg_table_name, v_entity_id, v_before, v_after
  );

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists audit_profiles_changes on public.profiles;
create trigger audit_profiles_changes
after insert or update or delete on public.profiles
for each row execute function public.capture_activity_log();

drop trigger if exists audit_user_roles_changes on public.user_roles;
create trigger audit_user_roles_changes
after insert or update or delete on public.user_roles
for each row execute function public.capture_activity_log();

drop trigger if exists audit_user_permission_overrides_changes
  on public.user_permission_overrides;
create trigger audit_user_permission_overrides_changes
after insert or update or delete on public.user_permission_overrides
for each row execute function public.capture_activity_log();

grant select on public.activity_logs to authenticated;
