-- SCAG: System Settings and Backup Management
-- Run once in Supabase (SQL Editor or `supabase db push`). Safe to run again.

begin;

-- 1. Tables ------------------------------------------------------------------
create table if not exists public.system_settings (
  key text primary key check (key in ('general','business','backup')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  backup_type text not null check (backup_type in ('automatic','manual','pre_update','safety')),
  status text not null default 'in_progress' check (status in ('in_progress','completed','failed','deleted')),
  storage_path text,
  size_bytes bigint,
  sha256 text,
  schema_fingerprint text,
  row_counts jsonb,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','passed','failed')),
  verification_detail text,
  verified_at timestamptz,
  downloaded_at timestamptz,
  error_message text,
  created_by uuid,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  deleted_at timestamptz
);
create index if not exists backup_runs_created_idx on public.backup_runs (created_at desc);

create table if not exists public.backup_operations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('backup','verify','restore')),
  backup_id uuid references public.backup_runs(id) on delete set null,
  safety_backup_id uuid references public.backup_runs(id) on delete set null,
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed')),
  step text not null default 'Waiting for the backup runner',
  progress integer not null default 0 check (progress between 0 and 100),
  message text,
  requested_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Only one backup / verification / restore may run at a time.
create unique index if not exists backup_operations_one_active_idx
  on public.backup_operations ((true)) where status in ('queued','running');

alter table public.system_settings enable row level security;
alter table public.backup_runs enable row level security;
alter table public.backup_operations enable row level security;

revoke all on public.system_settings, public.backup_runs, public.backup_operations from anon, authenticated;
grant select on public.backup_runs, public.backup_operations to authenticated;
grant all on public.system_settings, public.backup_runs, public.backup_operations to service_role;

drop policy if exists backup_runs_read on public.backup_runs;
create policy backup_runs_read on public.backup_runs for select to authenticated
  using (public.current_user_has_permission('recovery.manage'));
drop policy if exists backup_operations_read on public.backup_operations;
create policy backup_operations_read on public.backup_operations for select to authenticated
  using (public.current_user_has_permission('recovery.manage'));

-- 2. Private storage bucket (no user policies: only the server can touch it) --
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('scag-backups','scag-backups', false)
    on conflict (id) do update set public = false;
  end if;
end $$;

-- 3. Allow the new activity-log actions --------------------------------------
alter table public.activity_logs drop constraint if exists activity_logs_action_check;
alter table public.activity_logs add constraint activity_logs_action_check check (action in (
  'insert','update','archive','restore','payment','inventory_movement','login',
  'USER_CREATED','USER_ACTIVATED','USER_DEACTIVATED','USER_PROFILE_CREATED','USER_PROFILE_UPDATED',
  'USER_PROFILE_DELETED','ROLE_ASSIGNED','ROLE_CHANGED','ROLE_REMOVED','PERMISSION_GRANTED',
  'PERMISSION_DENIED','PERMISSION_OVERRIDE_REMOVED','USER_PASSWORD_CHANGED',
  'ACADEMIC_YEAR_CREATED','ACADEMIC_YEAR_UPDATED','ACADEMIC_YEAR_ARCHIVED','ACADEMIC_YEAR_RESTORED',
  'ACADEMIC_YEAR_DELETED','SCHOOL_CREATED','SCHOOL_UPDATED','SCHOOL_ARCHIVED','SCHOOL_RESTORED',
  'SCHOOL_DELETED','SCHOOL_YEAR_LINKED','SCHOOL_YEAR_UPDATED','SCHOOL_YEAR_ARCHIVED',
  'SCHOOL_YEAR_RESTORED','SCHOOL_YEAR_DELETED','SCHOOL_SECTION_CREATED','SCHOOL_SECTION_UPDATED',
  'SCHOOL_SECTION_ARCHIVED','SCHOOL_SECTION_RESTORED','SCHOOL_SECTION_DELETED',
  'SETTINGS_UPDATED','ADMIN_PERMISSION_UPDATED','PAYMENT_METHOD_UPDATED',
  'EXPENSE_CATEGORY_CREATED','EXPENSE_CATEGORY_UPDATED',
  'BACKUP_REQUESTED','BACKUP_COMPLETED','BACKUP_FAILED','BACKUP_DOWNLOADED','BACKUP_DELETED',
  'BACKUP_VERIFY_REQUESTED','BACKUP_VERIFIED','BACKUP_VERIFY_FAILED',
  'RESTORE_REQUESTED','RESTORE_COMPLETED','RESTORE_FAILED'
)) not valid;

-- 4. Defaults ----------------------------------------------------------------
insert into public.system_settings (key, value) values
 ('general', jsonb_build_object(
    'app_name','Serrano''s Cap and Gown','tagline','Cap & Gown Management','logo','',
    'date_format','MDY','time_format','12h','currency_display','symbol','currency_decimals',2,
    'copy_previous_year', true)),
 ('business', jsonb_build_object(
    'default_classification','ANY','gown_colors', jsonb_build_array('BLACK','WHITE'),
    'default_gown_color','BLACK','default_graduation_level','GRADE_12')),
 ('backup', jsonb_build_object('retention_days', 30))
on conflict (key) do nothing;

-- Access matrix: Super Admin and Admin configure the system; Staff/Finance Staff do not.
insert into public.role_permissions (role, permission_code) values
  ('super_admin','system.manage_configuration'),
  ('admin','system.manage_configuration'),
  ('super_admin','recovery.manage')
on conflict do nothing;
delete from public.role_permissions
  where permission_code = 'system.manage_configuration' and role in ('staff','finance_staff');

-- 5. Functions ---------------------------------------------------------------
create or replace function public.scag_log(
  p_action text, p_entity_type text, p_entity_id uuid, p_before jsonb, p_after jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.activity_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_before, p_after);
$$;
revoke all on function public.scag_log(text,text,uuid,jsonb,jsonb) from public, anon, authenticated;

create or replace function public.scag_require_config() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.current_user_has_permission('system.manage_configuration'), false) then
    raise exception 'You do not have permission to manage system configuration.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.scag_require_config() from public, anon, authenticated;

-- Branding only: safe to show on the sign-in screen.
create or replace function public.get_public_branding() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('app_name', value->>'app_name', 'tagline', value->>'tagline', 'logo', value->>'logo')
  from public.system_settings where key = 'general';
$$;

create or replace function public.get_app_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, jsonb_build_object('value', value, 'updated_at', updated_at)), '{}'::jsonb)
  from public.system_settings where auth.uid() is not null;
$$;

create or replace function public.save_system_settings(p_key text, p_value jsonb, p_expected_updated_at timestamptz)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb; v_old_at timestamptz; v_new jsonb; v_before jsonb; v_after jsonb; v_now timestamptz := clock_timestamp();
begin
  if p_key = 'backup' then
    if not coalesce(public.current_user_has_permission('recovery.manage'), false) then
      raise exception 'You do not have permission to change backup rules.' using errcode = '42501';
    end if;
  else
    perform public.scag_require_config();
  end if;

  select value, updated_at into v_old, v_old_at from public.system_settings where key = p_key for update;
  if v_old is null then raise exception 'Unknown settings section.'; end if;
  if p_expected_updated_at is distinct from v_old_at then
    raise exception 'These settings were changed by someone else. Reload the page and try again.';
  end if;
  -- Only known keys are accepted.
  select jsonb_object_agg(o.key, coalesce(p_value->o.key, o.value)) into v_new from jsonb_each(v_old) o;

  if p_key = 'general' then
    if char_length(btrim(v_new->>'app_name')) not between 1 and 80 then raise exception 'Application name must be 1 to 80 characters.'; end if;
    if char_length(v_new->>'tagline') > 120 then raise exception 'Tagline is too long.'; end if;
    if v_new->>'logo' <> '' and (v_new->>'logo' !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' or length(v_new->>'logo') > 300000) then
      raise exception 'Logo must be a PNG, JPG or WebP image under 200 KB.';
    end if;
    if v_new->>'date_format' not in ('MDY','DMY','YMD','LONG') or v_new->>'time_format' not in ('12h','24h')
       or v_new->>'currency_display' not in ('symbol','code') or v_new->>'currency_decimals' not in ('0','2')
       or jsonb_typeof(v_new->'copy_previous_year') <> 'boolean' then
      raise exception 'Invalid display preference.';
    end if;
  elsif p_key = 'business' then
    if v_new->>'default_classification' not in ('OLD','NEW','ANY') then raise exception 'Invalid gown classification.'; end if;
    if jsonb_typeof(v_new->'gown_colors') <> 'array' or jsonb_array_length(v_new->'gown_colors') = 0
       or exists (select 1 from jsonb_array_elements_text(v_new->'gown_colors') c where c not in ('BLACK','WHITE')) then
      raise exception 'Choose at least one gown color.';
    end if;
    if not (v_new->'gown_colors') ? (v_new->>'default_gown_color') then raise exception 'The default color must be one of the available colors.'; end if;
    if v_new->>'default_graduation_level' not in ('KINDER','GRADE_6','GRADE_12') then raise exception 'Invalid graduation level.'; end if;
  else
    if (v_new->>'retention_days')::int not between 7 and 365 then raise exception 'Retention must be 7 to 365 days.'; end if;
  end if;

  select jsonb_object_agg(n.key, v_old->n.key), jsonb_object_agg(n.key, n.value) into v_before, v_after
  from jsonb_each(v_new) n where n.value is distinct from v_old->n.key;
  if v_after is null then return v_old_at; end if;
  if v_after ? 'logo' then
    v_before := v_before || jsonb_build_object('logo', case when v_old->>'logo' = '' then 'Default' else 'Custom image' end);
    v_after := v_after || jsonb_build_object('logo', case when v_new->>'logo' = '' then 'Default' else 'New custom image' end);
  end if;

  update public.system_settings set value = v_new, updated_at = v_now, updated_by = auth.uid() where key = p_key;
  perform public.scag_log('SETTINGS_UPDATED', 'system_settings', null,
    v_before || jsonb_build_object('section', p_key), v_after || jsonb_build_object('section', p_key));
  return v_now;
end $$;

create or replace function public.get_config_lists() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.scag_require_config();
  return jsonb_build_object(
    'payment_methods', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'is_active', is_active) order by name), '[]')
                        from public.payment_methods where lower(btrim(name)) in ('cash','gcash')),
    'expense_categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'is_active', is_active) order by name), '[]')
                        from public.expense_categories));
end $$;

create or replace function public.set_payment_method_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.payment_methods%rowtype;
begin
  perform public.scag_require_config();
  lock table public.payment_methods in share row exclusive mode;
  select * into v_row from public.payment_methods where id = p_id and lower(btrim(name)) in ('cash','gcash');
  if not found then raise exception 'Only Cash and GCash can be configured.'; end if;
  if v_row.is_active = p_active then return; end if;
  if not p_active and not exists (select 1 from public.payment_methods
      where id <> p_id and is_active and lower(btrim(name)) in ('cash','gcash')) then
    raise exception 'At least one payment method must stay enabled.';
  end if;
  update public.payment_methods set is_active = p_active where id = p_id;
  perform public.scag_log('PAYMENT_METHOD_UPDATED', 'payment_methods', p_id,
    jsonb_build_object('name', v_row.name, 'is_active', v_row.is_active),
    jsonb_build_object('name', v_row.name, 'is_active', p_active));
end $$;

create or replace function public.save_expense_category(p_id uuid, p_name text, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_row public.expense_categories%rowtype; v_id uuid; v_name text := btrim(p_name);
begin
  perform public.scag_require_config();
  if v_name is null or char_length(v_name) not between 1 and 60 then raise exception 'Category name must be 1 to 60 characters.'; end if;
  if exists (select 1 from public.expense_categories where lower(btrim(name)) = lower(v_name) and id is distinct from p_id) then
    raise exception 'A category with that name already exists.';
  end if;
  if p_id is null then
    insert into public.expense_categories (name, is_active) values (v_name, p_active) returning id into v_id;
    perform public.scag_log('EXPENSE_CATEGORY_CREATED', 'expense_categories', v_id, null,
      jsonb_build_object('name', v_name, 'is_active', p_active));
  else
    select * into v_row from public.expense_categories where id = p_id for update;
    if not found then raise exception 'Category not found.'; end if;
    update public.expense_categories set name = v_name, is_active = p_active where id = p_id;
    v_id := p_id;
    perform public.scag_log('EXPENSE_CATEGORY_UPDATED', 'expense_categories', p_id,
      jsonb_build_object('name', v_row.name, 'is_active', v_row.is_active),
      jsonb_build_object('name', v_name, 'is_active', p_active));
  end if;
  return v_id;
end $$;

create or replace function public.scag_is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
                 where r.user_id = auth.uid() and r.role = 'super_admin' and p.is_active);
$$;

create or replace function public.get_admin_access() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.scag_require_config();
  return jsonb_build_object(
    'can_edit', public.scag_is_super_admin(),
    'grants', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'code', permission_code)), '[]')
               from public.role_permissions where role <> 'super_admin'));
end $$;

-- Changing who holds administrative powers is reserved for Super Admin.
create or replace function public.set_admin_permission(p_code text, p_granted boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_had boolean;
begin
  if not public.scag_is_super_admin() then raise exception 'Only a Super Admin can change administrative permissions.' using errcode = '42501'; end if;
  if p_code not in ('system.manage_users','system.manage_configuration','recovery.manage','audit.read') then
    raise exception 'Unsupported permission.';
  end if;
  select exists (select 1 from public.role_permissions where role = 'admin' and permission_code = p_code) into v_had;
  if v_had = p_granted then return; end if;
  if p_granted then
    insert into public.role_permissions (role, permission_code) values ('admin', p_code);
  else
    delete from public.role_permissions where role = 'admin' and permission_code = p_code;
  end if;
  perform public.scag_log('ADMIN_PERMISSION_UPDATED', 'role_permissions', null,
    jsonb_build_object('role','admin','permission', p_code, 'granted', v_had),
    jsonb_build_object('role','admin','permission', p_code, 'granted', p_granted));
end $$;

create or replace function public.get_settings_history() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.scag_require_config();
  return (select coalesce(jsonb_agg(to_jsonb(h) order by h.occurred_at desc), '[]') from (
    select l.id, l.action, l.before_data, l.after_data, l.occurred_at, coalesce(p.display_name, 'System') as actor
    from public.activity_logs l left join public.profiles p on p.id = l.actor_id
    where l.action in ('SETTINGS_UPDATED','ADMIN_PERMISSION_UPDATED','PAYMENT_METHOD_UPDATED',
                       'EXPENSE_CATEGORY_CREATED','EXPENSE_CATEGORY_UPDATED')
    order by l.occurred_at desc limit 50) h);
end $$;

create or replace function public.get_system_health() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.current_user_has_permission('system.manage_configuration'), false) then
    raise exception 'You do not have permission to view system information.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'postgres_version', current_setting('server_version'),
    'database_bytes', pg_database_size(current_database()),
    'server_time', now(),
    'last_successful_backup', (select max(completed_at) from public.backup_runs where status = 'completed'),
    'failed_backups_7d', (select count(*) from public.backup_runs where status = 'failed' and created_at > now() - interval '7 days'));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'get_app_settings()', 'save_system_settings(text,jsonb,timestamptz)', 'get_config_lists()',
    'set_payment_method_active(uuid,boolean)', 'save_expense_category(uuid,text,boolean)',
    'scag_is_super_admin()', 'get_admin_access()', 'set_admin_permission(text,boolean)',
    'get_settings_history()', 'get_system_health()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.get_public_branding() from public;
grant execute on function public.get_public_branding() to anon, authenticated;

commit;

notify pgrst, 'reload schema';
