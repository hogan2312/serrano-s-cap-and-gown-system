-- SCAG Section 3 refinement: year-only academic years and reliable setup loading.
-- Safe whether the earlier date-based Section 3 migration was already applied or not.

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  year integer,
  name text not null,
  is_current boolean not null default false,
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.academic_years add column if not exists year integer;
alter table public.academic_years add column if not exists name text;
alter table public.academic_years add column if not exists start_date date;
alter table public.academic_years add column if not exists end_date date;
alter table public.academic_years add column if not exists is_current boolean not null default false;
alter table public.academic_years add column if not exists archived_at timestamptz;
alter table public.academic_years add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.academic_years add column if not exists created_at timestamptz not null default now();
alter table public.academic_years add column if not exists created_by uuid references auth.users(id) on delete set null;

-- Migrate old date-range rows to a single year number without deleting legacy data.
update public.academic_years
set year = coalesce(
  year,
  extract(year from start_date)::integer,
  nullif(substring(name from '([0-9]{4})'), '')::integer,
  extract(year from created_at)::integer,
  extract(year from current_date)::integer
)
where year is null;

update public.academic_years set name = year::text where name is null or btrim(name) = '';
alter table public.academic_years alter column year set not null;
alter table public.academic_years alter column name set not null;
alter table public.academic_years alter column start_date drop not null;
alter table public.academic_years alter column end_date drop not null;

create unique index if not exists academic_years_year_unique on public.academic_years(year);
create unique index if not exists academic_years_single_current
  on public.academic_years(is_current) where is_current = true and archived_at is null;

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

create table if not exists public.school_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  gown_classification text not null default 'NEW' check (gown_classification in ('OLD','NEW')),
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint school_years_school_year_unique unique (school_id, academic_year_id)
);

create table if not exists public.school_sections (
  id uuid primary key default gen_random_uuid(),
  school_year_id uuid not null references public.school_years(id) on delete restrict,
  name text not null,
  archived_at timestamptz,
  archived_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists school_years_academic_year_idx on public.school_years(academic_year_id);
create index if not exists school_years_school_idx on public.school_years(school_id);
create index if not exists school_sections_school_year_idx on public.school_sections(school_year_id);
create unique index if not exists school_sections_active_name_unique
  on public.school_sections(school_year_id, lower(name)) where archived_at is null;

-- Make sure the current-year constraint and policies are consistent after upgrading.
alter table public.academic_years enable row level security;
alter table public.schools enable row level security;
alter table public.school_years enable row level security;
alter table public.school_sections enable row level security;

drop policy if exists "academic_years_read" on public.academic_years;
create policy "academic_years_read" on public.academic_years for select to authenticated
using (public.current_user_has_permission('operations.read') or public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "academic_years_insert" on public.academic_years;
create policy "academic_years_insert" on public.academic_years for insert to authenticated
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "academic_years_update" on public.academic_years;
create policy "academic_years_update" on public.academic_years for update to authenticated
using (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'))
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));

drop policy if exists "schools_read" on public.schools;
create policy "schools_read" on public.schools for select to authenticated
using (public.current_user_has_permission('operations.read') or public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "schools_insert" on public.schools;
create policy "schools_insert" on public.schools for insert to authenticated
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "schools_update" on public.schools;
create policy "schools_update" on public.schools for update to authenticated
using (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'))
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));

drop policy if exists "school_years_read" on public.school_years;
create policy "school_years_read" on public.school_years for select to authenticated
using (public.current_user_has_permission('operations.read') or public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "school_years_insert" on public.school_years;
create policy "school_years_insert" on public.school_years for insert to authenticated
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "school_years_update" on public.school_years;
create policy "school_years_update" on public.school_years for update to authenticated
using (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'))
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));

drop policy if exists "school_sections_read" on public.school_sections;
create policy "school_sections_read" on public.school_sections for select to authenticated
using (public.current_user_has_permission('operations.read') or public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "school_sections_insert" on public.school_sections;
create policy "school_sections_insert" on public.school_sections for insert to authenticated
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));
drop policy if exists "school_sections_update" on public.school_sections;
create policy "school_sections_update" on public.school_sections for update to authenticated
using (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'))
with check (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration'));

grant select, insert, update on public.academic_years to authenticated;
grant select, insert, update on public.schools to authenticated;
grant select, insert, update on public.school_years to authenticated;
grant select, insert, update on public.school_sections to authenticated;

-- Year-only creation. School assignments, classifications and sections are copied atomically.
create or replace function public.create_academic_year_with_copy(
  p_year integer,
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
  if not (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration')) then
    raise exception 'You do not have permission to manage academic years.';
  end if;
  if p_year < 2000 or p_year > 2200 then
    raise exception 'Enter a valid year between 2000 and 2200.';
  end if;
  if exists (select 1 from public.academic_years where year = p_year) then
    raise exception 'Year % already exists.', p_year;
  end if;
  if p_copy_from_year_id is not null and not exists (
    select 1 from public.academic_years where id = p_copy_from_year_id and archived_at is null
  ) then
    raise exception 'The source year does not exist or is archived.';
  end if;

  insert into public.academic_years (year, name, is_current)
  values (
    p_year,
    p_year::text,
    not exists (select 1 from public.academic_years where is_current = true and archived_at is null)
  )
  returning id into v_new_year_id;

  if p_copy_from_year_id is not null then
    with copied_links as (
      insert into public.school_years (school_id, academic_year_id, gown_classification)
      select sy.school_id, v_new_year_id, sy.gown_classification
      from public.school_years sy
      join public.schools s on s.id = sy.school_id and s.archived_at is null
      where sy.academic_year_id = p_copy_from_year_id and sy.archived_at is null
      returning id, school_id
    )
    insert into public.school_sections (school_year_id, name)
    select copied_links.id, old_sections.name
    from copied_links
    join public.school_years old_links
      on old_links.school_id = copied_links.school_id
     and old_links.academic_year_id = p_copy_from_year_id
     and old_links.archived_at is null
    join public.school_sections old_sections
      on old_sections.school_year_id = old_links.id and old_sections.archived_at is null;
  end if;
  return v_new_year_id;
end;
$$;

grant execute on function public.create_academic_year_with_copy(integer, uuid) to authenticated;

create or replace function public.set_current_academic_year(p_year_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration')) then
    raise exception 'You do not have permission to change the current year.';
  end if;
  if not exists (select 1 from public.academic_years where id = p_year_id and archived_at is null) then
    raise exception 'The selected year does not exist or is archived.';
  end if;
  update public.academic_years set is_current = false where is_current = true;
  update public.academic_years set is_current = true where id = p_year_id;
end;
$$;

grant execute on function public.set_current_academic_year(uuid) to authenticated;
