-- Phase 3: DHIU identity profiles and manual verification history.
-- Apply after the Phase 2 migration in the same Supabase project.

create table public.hudawi_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  dhiu_id text not null check (length(btrim(dhiu_id)) between 2 and 80),
  programme text not null check (length(btrim(programme)) between 2 and 160),
  graduation_year integer not null check (graduation_year between 1950 and 2100),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  dhiu_id text not null check (length(btrim(dhiu_id)) between 2 and 80),
  student_category text not null check (student_category in ('degree', 'pg')),
  programme text not null check (length(btrim(programme)) between 2 and 160),
  department text not null check (length(btrim(department)) between 2 and 160),
  academic_year text not null check (length(btrim(academic_year)) between 1 and 80),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.verification_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  verification_type text not null check (verification_type in ('hudawi', 'degree_student', 'pg_student')),
  verification_method text not null default 'manual' check (verification_method in ('dhiu_records', 'manual', 'both')),
  evidence_reference text,
  submitted_details jsonb not null check (jsonb_typeof(submitted_details) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete restrict,
  review_notes text check (review_notes is null or length(review_notes) <= 2000),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint review_fields_consistent check (
    (status = 'pending' and reviewed_at is null and reviewed_by is null)
    or (status in ('approved', 'rejected') and reviewed_at is not null and reviewed_by is not null)
  )
);

create unique index verification_one_pending_per_user on public.verification_records(user_id)
  where status = 'pending';
create index verification_user_history on public.verification_records(user_id, submitted_at desc);
create index verification_pending_queue on public.verification_records(submitted_at)
  where status = 'pending';

alter table public.hudawi_profiles enable row level security;
alter table public.student_profiles enable row level security;
alter table public.verification_records enable row level security;
revoke all on public.hudawi_profiles, public.student_profiles, public.verification_records from anon, authenticated;
grant select on public.hudawi_profiles, public.student_profiles, public.verification_records to authenticated;

create function public.is_dhiu_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function public.is_dhiu_admin() from public, anon;
grant execute on function public.is_dhiu_admin() to authenticated;

create policy "admin reads profiles" on public.profiles for select to authenticated
  using ((select public.is_dhiu_admin()));
create policy "read own or admin hudawi" on public.hudawi_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_dhiu_admin()));
create policy "read own or admin student" on public.student_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_dhiu_admin()));
create policy "read own or admin verification" on public.verification_records for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_dhiu_admin()));

-- No client INSERT/UPDATE/DELETE grants on these tables. Every transition is atomic
-- and checks the role from the protected user_roles table, never from user metadata.
create function public.submit_dhiu_verification(
  p_dhiu_id text, p_programme text, p_graduation_year integer default null,
  p_department text default null, p_academic_year text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_request uuid;
begin
  if v_user is null then raise exception 'Sign in is required'; end if;
  select r.role into v_role from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = v_user and p.account_status = 'active';
  if v_role not in ('hudawi', 'degree_student', 'pg_student') or v_role is null then
    raise exception 'This account cannot request DHIU verification';
  end if;
  if p_dhiu_id is null or length(btrim(p_dhiu_id)) not between 2 and 80
     or p_programme is null or length(btrim(p_programme)) not between 2 and 160 then
    raise exception 'Provide a valid DHIU ID and programme';
  end if;
  if exists (select 1 from public.verification_records where user_id = v_user and status = 'pending') then
    raise exception 'A verification request is already pending';
  end if;
  if exists (select 1 from public.verification_records where user_id = v_user and status = 'approved') then
    raise exception 'This account is already verified';
  end if;

  if v_role = 'hudawi' then
    if p_graduation_year is null or p_graduation_year not between 1950 and 2100 then
      raise exception 'Provide a valid graduation year';
    end if;
    insert into public.hudawi_profiles(user_id, dhiu_id, programme, graduation_year)
    values (v_user, btrim(p_dhiu_id), btrim(p_programme), p_graduation_year)
    on conflict (user_id) do update set dhiu_id = excluded.dhiu_id,
      programme = excluded.programme, graduation_year = excluded.graduation_year,
      verification_status = 'pending', updated_at = now();
  else
    if p_department is null or length(btrim(p_department)) not between 2 and 160
       or p_academic_year is null or length(btrim(p_academic_year)) not between 1 and 80 then
      raise exception 'Provide a valid department and academic year';
    end if;
    insert into public.student_profiles(user_id, dhiu_id, student_category, programme, department, academic_year)
    values (v_user, btrim(p_dhiu_id), case when v_role = 'degree_student' then 'degree' else 'pg' end,
      btrim(p_programme), btrim(p_department), btrim(p_academic_year))
    on conflict (user_id) do update set dhiu_id = excluded.dhiu_id,
      programme = excluded.programme, department = excluded.department,
      academic_year = excluded.academic_year, verification_status = 'pending', updated_at = now();
  end if;

  insert into public.verification_records(user_id, verification_type, submitted_details)
  values (v_user, v_role,
    case when v_role = 'hudawi' then
      jsonb_build_object('dhiu_id', btrim(p_dhiu_id), 'programme', btrim(p_programme),
        'graduation_year', p_graduation_year)
    else
      jsonb_build_object('dhiu_id', btrim(p_dhiu_id), 'programme', btrim(p_programme),
        'department', btrim(p_department), 'academic_year', btrim(p_academic_year))
    end) returning id into v_request;
  return v_request;
end;
$$;
revoke all on function public.submit_dhiu_verification(text, text, integer, text, text) from public, anon;
grant execute on function public.submit_dhiu_verification(text, text, integer, text, text) to authenticated;

create function public.review_dhiu_verification(
  p_request_id uuid, p_decision text, p_review_notes text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_request public.verification_records%rowtype;
begin
  if auth.uid() is null or not public.is_dhiu_admin() then
    raise exception 'Administrator permission required';
  end if;
  if p_decision not in ('approved', 'rejected') or p_decision is null then
    raise exception 'Decision must be approved or rejected';
  end if;
  if length(coalesce(p_review_notes, '')) > 2000
     or (p_decision = 'rejected' and btrim(coalesce(p_review_notes, '')) = '') then
    raise exception 'A rejection reason is required (up to 2000 characters)';
  end if;
  select * into v_request from public.verification_records
  where id = p_request_id for update;
  if not found or v_request.status <> 'pending' then
    raise exception 'Pending verification request not found';
  end if;
  if v_request.user_id = auth.uid() then raise exception 'You cannot review your own request'; end if;
  if v_request.verification_type = 'hudawi' then
    update public.hudawi_profiles set verification_status = p_decision, updated_at = now()
    where user_id = v_request.user_id;
  else
    update public.student_profiles set verification_status = p_decision, updated_at = now()
    where user_id = v_request.user_id;
  end if;
  update public.verification_records set status = p_decision,
    reviewed_by = auth.uid(), reviewed_at = now(), review_notes = nullif(btrim(p_review_notes), '')
  where id = p_request_id;
end;
$$;
revoke all on function public.review_dhiu_verification(uuid, text, text) from public, anon;
grant execute on function public.review_dhiu_verification(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
