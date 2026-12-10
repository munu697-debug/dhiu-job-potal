-- Phase 2: auth-backed common profiles and server-assigned registration roles.
-- Run against a Supabase project after reviewing existing schema. Do not run on plain PostgreSQL.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  email text not null,
  phone text,
  avatar_url text,
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  role text not null check (role in ('hudawi', 'degree_student', 'pg_student', 'institution', 'admin')),
  created_at timestamptz not null default now()
);
create index user_roles_role_idx on public.user_roles(role);

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

-- Limit mutable profile columns at the SQL privilege layer as well as at RLS.
revoke all on public.profiles from anon, authenticated;
revoke all on public.user_roles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;

create policy "read own profile" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "edit own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "read own role" on public.user_roles for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.create_registration_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  requested_role text;
begin
  -- User metadata is untrusted: only ordinary registration roles are allowed.
  -- This is the one-time initial selection. Future changes require an authorised server operation.
  requested_role := new.raw_user_meta_data ->> 'registration_role';
  if requested_role is null or requested_role not in ('hudawi', 'degree_student', 'pg_student', 'institution') then
    raise exception 'Choose a valid registration role';
  end if;
  insert into public.profiles(id, full_name, email, phone)
  values (new.id, btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')),
    coalesce(new.email, ''), nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), ''));
  insert into public.user_roles(user_id, role) values (new.id, requested_role);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.create_registration_profile();

create function public.touch_profile_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger on_profile_updated before update on public.profiles
  for each row execute function public.touch_profile_updated_at();

-- Accounts registered before this migration need the same initial profile and role.
-- Ignore users without a valid public registration category; never infer admin access.
insert into public.profiles (id, full_name, email, phone)
select id, btrim(raw_user_meta_data ->> 'full_name'), coalesce(email, ''),
  nullif(btrim(coalesce(raw_user_meta_data ->> 'phone', '')), '')
from auth.users
where raw_user_meta_data ->> 'registration_role' in
  ('hudawi', 'degree_student', 'pg_student', 'institution')
  and length(btrim(coalesce(raw_user_meta_data ->> 'full_name', ''))) between 1 and 160;

insert into public.user_roles (user_id, role)
select u.id, u.raw_user_meta_data ->> 'registration_role'
from auth.users u join public.profiles p on p.id = u.id;

notify pgrst, 'reload schema';
