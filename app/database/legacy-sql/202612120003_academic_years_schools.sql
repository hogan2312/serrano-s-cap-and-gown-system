-- SCAG: Academic years, schools, school-year classifications, and sections.
-- Uses the existing current_user_has_permission(permission_code) authorization helper.

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint academic_years_date_order check (end_date >= start_date)
);

create unique index if not exists academic_years_name_lower_unique
  on public.academic_years (lower(name));
create unique index if not exists academic_years_single_current
  on public.academic_years (is_current)
  where is_current = true and archived_at is null;

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  contact_person text,
  contact_number text,
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists schools_name_lower_idx on public.schools (lower(name));
create index if not exists schools_archived_at_idx on public.schools (archived_at);

create table if not exists public.school_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  gown_classification text not null default 'NEW'
    check (gown_classification in ('OLD', 'NEW')),
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint school_years_school_year_unique unique (school_id, academic_year_id)
);

create index if not exists school_years_academic_year_idx
  on public.school_years (academic_year_id);
create index if not exists school_years_school_idx
  on public.school_years (school_id);

create table if not exists public.school_sections (
  id uuid primary key default gen_random_uuid(),
  school_year_id uuid not null references public.school_years(id) on delete restrict,
  name text not null,
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create unique index if not exists school_sections_active_name_unique
  on public.school_sections (school_year_id, lower(name))
  where archived_at is null;
create index if not exists school_sections_school_year_idx
  on public.school_sections (school_year_id);

-- Automatically record creator identity and timestamps.
create or replace function public.set_academic_setup_created_by()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists academic_years_set_created_by on public.academic_years;
create trigger academic_years_set_created_by
before insert on public.academic_years
for each row execute function public.set_academic_setup_created_by();

drop trigger if exists schools_set_created_by on public.schools;
create trigger schools_set_created_by
before insert on public.schools
for each row execute function public.set_academic_setup_created_by();

drop trigger if exists school_years_set_created_by on public.school_years;
create trigger school_years_set_created_by
before insert on public.school_years
for each row execute function public.set_academic_setup_created_by();

drop trigger if exists school_sections_set_created_by on public.school_sections;
create trigger school_sections_set_created_by
before insert on public.school_sections
for each row execute function public.set_academic_setup_created_by();

-- Row-level security. Read access follows operations.read; writes require
-- operations.manage or system.manage_configuration.
alter table public.academic_years enable row level security;
alter table public.schools enable row level security;
alter table public.school_years enable row level security;
alter table public.school_sections enable row level security;

drop policy if exists "academic_years_read" on public.academic_years;
create policy "academic_years_read" on public.academic_years
for select to authenticated
using (
  public.current_user_has_permission('operations.read')
  or public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "academic_years_insert" on public.academic_years;
create policy "academic_years_insert" on public.academic_years
for insert to authenticated
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "academic_years_update" on public.academic_years;
create policy "academic_years_update" on public.academic_years
for update to authenticated
using (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
)
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "schools_read" on public.schools;
create policy "schools_read" on public.schools
for select to authenticated
using (
  public.current_user_has_permission('operations.read')
  or public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "schools_insert" on public.schools;
create policy "schools_insert" on public.schools
for insert to authenticated
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "schools_update" on public.schools;
create policy "schools_update" on public.schools
for update to authenticated
using (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
)
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "school_years_read" on public.school_years;
create policy "school_years_read" on public.school_years
for select to authenticated
using (
  public.current_user_has_permission('operations.read')
  or public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "school_years_insert" on public.school_years;
create policy "school_years_insert" on public.school_years
for insert to authenticated
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "school_years_update" on public.school_years;
create policy "school_years_update" on public.school_years
for update to authenticated
using (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
)
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "school_sections_read" on public.school_sections;
create policy "school_sections_read" on public.school_sections
for select to authenticated
using (
  public.current_user_has_permission('operations.read')
  or public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "school_sections_insert" on public.school_sections;
create policy "school_sections_insert" on public.school_sections
for insert to authenticated
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

drop policy if exists "school_sections_update" on public.school_sections;
create policy "school_sections_update" on public.school_sections
for update to authenticated
using (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
)
with check (
  public.current_user_has_permission('operations.manage')
  or public.current_user_has_permission('system.manage_configuration')
);

grant select, insert, update on public.academic_years to authenticated;
grant select, insert, update on public.schools to authenticated;
grant select, insert, update on public.school_years to authenticated;
grant select, insert, update on public.school_sections to authenticated;

-- Create a year and optionally copy active school-year assignments and sections
-- in one transaction. Existing school master records are reused, not duplicated.
create or replace function public.create_academic_year_with_copy(
  p_name text,
  p_start_date date,
  p_end_date date,
  p_copy_from_year_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_new_year_id uuid;
begin
  if not (
    public.current_user_has_permission('operations.manage')
    or public.current_user_has_permission('system.manage_configuration')
  ) then
    raise exception 'You do not have permission to manage academic years.';
  end if;

  if nullif(trim(p_name), '') is null then
    raise exception 'Academic year name is required.';
  end if;

  if p_end_date < p_start_date then
    raise exception 'The end date must be on or after the start date.';
  end if;

  if p_copy_from_year_id is not null and not exists (
    select 1 from public.academic_years
    where id = p_copy_from_year_id and archived_at is null
  ) then
    raise exception 'The source academic year does not exist or is archived.';
  end if;

  insert into public.academic_years (name, start_date, end_date)
  values (trim(p_name), p_start_date, p_end_date)
  returning id into v_new_year_id;

  if p_copy_from_year_id is not null then
    with copied_links as (
      insert into public.school_years (
        school_id, academic_year_id, gown_classification
      )
      select sy.school_id, v_new_year_id, sy.gown_classification
      from public.school_years sy
      join public.schools s on s.id = sy.school_id and s.archived_at is null
      where sy.academic_year_id = p_copy_from_year_id
        and sy.archived_at is null
      returning id, school_id
    )
    insert into public.school_sections (school_year_id, name)
    select copied_links.id, sections.name
    from copied_links
    join public.school_years old_links
      on old_links.school_id = copied_links.school_id
     and old_links.academic_year_id = p_copy_from_year_id
     and old_links.archived_at is null
    join public.school_sections sections
      on sections.school_year_id = old_links.id
     and sections.archived_at is null;
  end if;

  return v_new_year_id;
end;
$$;

-- Maintain the single-current-year rule atomically.
create or replace function public.set_current_academic_year(p_year_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not (
    public.current_user_has_permission('operations.manage')
    or public.current_user_has_permission('system.manage_configuration')
  ) then
    raise exception 'You do not have permission to change the current academic year.';
  end if;

  if not exists (
    select 1 from public.academic_years
    where id = p_year_id and archived_at is null
  ) then
    raise exception 'The selected academic year does not exist or is archived.';
  end if;

  update public.academic_years set is_current = false where is_current = true;
  update public.academic_years set is_current = true where id = p_year_id;
end;
$$;

grant execute on function public.create_academic_year_with_copy(text, date, date, uuid) to authenticated;
grant execute on function public.set_current_academic_year(uuid) to authenticated;

-- Dedicated audit trigger for this module. entity_id is UUID to match the
-- current activity_logs schema and avoid the earlier text/uuid mismatch.
create or replace function public.capture_academic_setup_activity_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_entity_id uuid;
  v_action text;
  v_before jsonb := null;
  v_after jsonb := null;
begin
  if v_actor is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op = 'DELETE' then
    v_entity_id := old.id;
  else
    v_entity_id := new.id;
  end if;

  if tg_table_name = 'academic_years' then
    if tg_op = 'INSERT' then
      v_action := 'ACADEMIC_YEAR_CREATED';
      v_after := to_jsonb(new);
    elsif tg_op = 'UPDATE' then
      v_action := case
        when old.archived_at is null and new.archived_at is not null then 'ACADEMIC_YEAR_ARCHIVED'
        when old.archived_at is not null and new.archived_at is null then 'ACADEMIC_YEAR_RESTORED'
        else 'ACADEMIC_YEAR_UPDATED'
      end;
      v_before := jsonb_build_object('name', old.name, 'is_current', old.is_current, 'archived_at', old.archived_at);
      v_after := jsonb_build_object('name', new.name, 'is_current', new.is_current, 'archived_at', new.archived_at);
    else
      v_action := 'ACADEMIC_YEAR_DELETED';
      v_before := to_jsonb(old);
    end if;
  elsif tg_table_name = 'schools' then
    if tg_op = 'INSERT' then
      v_action := 'SCHOOL_CREATED';
      v_after := to_jsonb(new);
    elsif tg_op = 'UPDATE' then
      v_action := case
        when old.archived_at is null and new.archived_at is not null then 'SCHOOL_ARCHIVED'
        when old.archived_at is not null and new.archived_at is null then 'SCHOOL_RESTORED'
        else 'SCHOOL_UPDATED'
      end;
      v_before := jsonb_build_object('name', old.name, 'address', old.address, 'contact_person', old.contact_person, 'contact_number', old.contact_number, 'archived_at', old.archived_at);
      v_after := jsonb_build_object('name', new.name, 'address', new.address, 'contact_person', new.contact_person, 'contact_number', new.contact_number, 'archived_at', new.archived_at);
    else
      v_action := 'SCHOOL_DELETED';
      v_before := to_jsonb(old);
    end if;
  elsif tg_table_name = 'school_years' then
    if tg_op = 'INSERT' then
      v_action := 'SCHOOL_YEAR_LINKED';
      v_after := jsonb_build_object('school_id', new.school_id, 'academic_year_id', new.academic_year_id, 'gown_classification', new.gown_classification);
    elsif tg_op = 'UPDATE' then
      v_action := case
        when old.archived_at is null and new.archived_at is not null then 'SCHOOL_YEAR_ARCHIVED'
        when old.archived_at is not null and new.archived_at is null then 'SCHOOL_YEAR_RESTORED'
        else 'SCHOOL_YEAR_UPDATED'
      end;
      v_before := jsonb_build_object('gown_classification', old.gown_classification, 'archived_at', old.archived_at);
      v_after := jsonb_build_object('gown_classification', new.gown_classification, 'archived_at', new.archived_at);
    else
      v_action := 'SCHOOL_YEAR_DELETED';
      v_before := to_jsonb(old);
    end if;
  elsif tg_table_name = 'school_sections' then
    if tg_op = 'INSERT' then
      v_action := 'SCHOOL_SECTION_CREATED';
      v_after := jsonb_build_object('school_year_id', new.school_year_id, 'name', new.name);
    elsif tg_op = 'UPDATE' then
      v_action := case
        when old.archived_at is null and new.archived_at is not null then 'SCHOOL_SECTION_ARCHIVED'
        when old.archived_at is not null and new.archived_at is null then 'SCHOOL_SECTION_RESTORED'
        else 'SCHOOL_SECTION_UPDATED'
      end;
      v_before := jsonb_build_object('name', old.name, 'archived_at', old.archived_at);
      v_after := jsonb_build_object('name', new.name, 'archived_at', new.archived_at);
    else
      v_action := 'SCHOOL_SECTION_DELETED';
      v_before := to_jsonb(old);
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

drop trigger if exists audit_academic_years_changes on public.academic_years;
create trigger audit_academic_years_changes
after insert or update or delete on public.academic_years
for each row execute function public.capture_academic_setup_activity_log();

drop trigger if exists audit_schools_changes on public.schools;
create trigger audit_schools_changes
after insert or update or delete on public.schools
for each row execute function public.capture_academic_setup_activity_log();

drop trigger if exists audit_school_years_changes on public.school_years;
create trigger audit_school_years_changes
after insert or update or delete on public.school_years
for each row execute function public.capture_academic_setup_activity_log();

drop trigger if exists audit_school_sections_changes on public.school_sections;
create trigger audit_school_sections_changes
after insert or update or delete on public.school_sections
for each row execute function public.capture_academic_setup_activity_log();

-- Extend the existing action constraint without removing previous action values.
alter table public.activity_logs drop constraint if exists activity_logs_action_check;
alter table public.activity_logs add constraint activity_logs_action_check
check (action in (
  'insert', 'update', 'archive', 'restore', 'payment', 'inventory_movement', 'login',
  'USER_CREATED', 'USER_ACTIVATED', 'USER_DEACTIVATED',
  'USER_PROFILE_CREATED', 'USER_PROFILE_UPDATED', 'USER_PROFILE_DELETED',
  'ROLE_ASSIGNED', 'ROLE_CHANGED', 'ROLE_REMOVED',
  'PERMISSION_GRANTED', 'PERMISSION_DENIED', 'PERMISSION_OVERRIDE_REMOVED',
  'USER_PASSWORD_CHANGED',
  'ACADEMIC_YEAR_CREATED', 'ACADEMIC_YEAR_UPDATED', 'ACADEMIC_YEAR_ARCHIVED',
  'ACADEMIC_YEAR_RESTORED', 'ACADEMIC_YEAR_DELETED',
  'SCHOOL_CREATED', 'SCHOOL_UPDATED', 'SCHOOL_ARCHIVED', 'SCHOOL_RESTORED', 'SCHOOL_DELETED',
  'SCHOOL_YEAR_LINKED', 'SCHOOL_YEAR_UPDATED', 'SCHOOL_YEAR_ARCHIVED', 'SCHOOL_YEAR_RESTORED', 'SCHOOL_YEAR_DELETED',
  'SCHOOL_SECTION_CREATED', 'SCHOOL_SECTION_UPDATED', 'SCHOOL_SECTION_ARCHIVED',
  'SCHOOL_SECTION_RESTORED', 'SCHOOL_SECTION_DELETED'
));
