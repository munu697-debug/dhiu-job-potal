-- Phase 4: Institution registration, single-account ownership, verification, and suspension.
-- Apply after Phase 2 and Phase 3 migrations in the same Supabase project.

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 200),
  institution_type text not null check (institution_type in ('institute', 'mosque', 'smf', 'other')),
  description text check (description is null or length(description) <= 3000),
  official_email text not null check (length(btrim(official_email)) between 3 and 254),
  phone text check (phone is null or length(btrim(phone)) <= 40),
  address text check (address is null or length(btrim(address)) <= 400),
  website text check (website is null or length(btrim(website)) <= 300),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'approved', 'rejected', 'suspended')),
  review_notes text check (review_notes is null or length(review_notes) <= 2000),
  verified_by uuid references public.profiles(id) on delete restrict,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index institutions_status_idx on public.institutions(verification_status);

create table public.institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null unique references public.institutions(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  member_role text not null default 'owner' check (member_role = 'owner'),
  created_at timestamptz not null default now()
);

alter table public.institutions enable row level security;
alter table public.institution_members enable row level security;

revoke all on public.institutions, public.institution_members from anon, authenticated;
grant select on public.institutions to anon, authenticated;
grant select on public.institution_members to authenticated;

create policy "public reads approved institutions" on public.institutions
  for select to anon, authenticated
  using (verification_status = 'approved');

create policy "owner reads own institution" on public.institutions
  for select to authenticated
  using (
    exists (
      select 1 from public.institution_members m
      where m.institution_id = institutions.id and m.user_id = (select auth.uid())
    )
  );

create policy "admin reads all institutions" on public.institutions
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create policy "read own or admin institution membership" on public.institution_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_dhiu_admin()));

create trigger on_institutions_updated before update on public.institutions
  for each row execute function public.touch_profile_updated_at();

-- Institution owner submits or updates their institution profile.
-- Verification status can never be set to approved/rejected/suspended by the institution.
create function public.submit_institution_profile(
  p_name text,
  p_institution_type text,
  p_official_email text,
  p_description text default null,
  p_phone text default null,
  p_address text default null,
  p_website text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_inst_id uuid;
  v_status text;
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  select r.role into v_role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = v_user and p.account_status = 'active';

  if v_role is distinct from 'institution' then
    raise exception 'Only institution accounts can manage an institution profile';
  end if;

  if p_name is null or length(btrim(p_name)) not between 2 and 200 then
    raise exception 'Provide a valid institution name';
  end if;

  if p_institution_type not in ('institute', 'mosque', 'smf', 'other') then
    raise exception 'Select a valid institution type';
  end if;

  if p_official_email is null or length(btrim(p_official_email)) not between 3 and 254 then
    raise exception 'Provide a valid official email';
  end if;

  select m.institution_id, i.verification_status
  into v_inst_id, v_status
  from public.institution_members m
  join public.institutions i on i.id = m.institution_id
  where m.user_id = v_user;

  if v_inst_id is null then
    insert into public.institutions (
      name, institution_type, description, official_email, phone, address, website, verification_status
    ) values (
      btrim(p_name),
      p_institution_type,
      nullif(btrim(coalesce(p_description, '')), ''),
      btrim(p_official_email),
      nullif(btrim(coalesce(p_phone, '')), ''),
      nullif(btrim(coalesce(p_address, '')), ''),
      nullif(btrim(coalesce(p_website, '')), ''),
      'pending'
    )
    returning id into v_inst_id;

    insert into public.institution_members (institution_id, user_id, member_role)
    values (v_inst_id, v_user, 'owner');
  else
    if v_status = 'suspended' then
      raise exception 'This institution account is suspended. Contact DHIU administration.';
    end if;

    update public.institutions
    set
      name = btrim(p_name),
      institution_type = p_institution_type,
      description = nullif(btrim(coalesce(p_description, '')), ''),
      official_email = btrim(p_official_email),
      phone = nullif(btrim(coalesce(p_phone, '')), ''),
      address = nullif(btrim(coalesce(p_address, '')), ''),
      website = nullif(btrim(coalesce(p_website, '')), ''),
      verification_status = case when v_status = 'rejected' then 'pending' else v_status end,
      review_notes = case when v_status = 'rejected' then null else review_notes end,
      verified_by = case when v_status = 'rejected' then null else verified_by end,
      verified_at = case when v_status = 'rejected' then null else verified_at end
    where id = v_inst_id;
  end if;

  return v_inst_id;
end;
$$;

revoke all on function public.submit_institution_profile(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.submit_institution_profile(text, text, text, text, text, text, text) to authenticated;

-- Admin-only institution verification, suspension, and reactivation.
create function public.review_institution(
  p_institution_id uuid,
  p_decision text,
  p_review_notes text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_clean_notes text := nullif(btrim(coalesce(p_review_notes, '')), '');
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_decision not in ('approved', 'rejected', 'suspended') then
    raise exception 'Decision must be approved, rejected, or suspended';
  end if;

  if p_decision in ('rejected', 'suspended') and v_clean_notes is null then
    raise exception 'Provide a reason before rejecting or suspending an institution';
  end if;

  update public.institutions
  set
    verification_status = p_decision,
    review_notes = v_clean_notes,
    verified_by = v_admin,
    verified_at = now()
  where id = p_institution_id;

  if not found then
    raise exception 'Institution not found';
  end if;
end;
$$;

revoke all on function public.review_institution(uuid, text, text) from public, anon;
grant execute on function public.review_institution(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
