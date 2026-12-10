-- Phase 9: Admin user management, announcements, platform settings, and audit log helpers.
-- Apply after Phase 2-8 migrations in the same Supabase project.

create policy "admin reads all user roles" on public.user_roles
  for select to authenticated
  using ((select public.is_dhiu_admin()));

-- Suspend or reactivate a user account (cannot suspend self or other admins).
create function public.admin_set_account_status(
  p_user_id uuid,
  p_status text,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_target_role text;
  v_old_status text;
  v_clean_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_status not in ('active', 'suspended') then
    raise exception 'Invalid account status';
  end if;

  if p_user_id = v_admin then
    raise exception 'You cannot suspend your own administrator account';
  end if;

  select role into v_target_role from public.user_roles where user_id = p_user_id;
  if v_target_role = 'admin' and p_status = 'suspended' then
    raise exception 'Administrator accounts cannot be suspended from this view';
  end if;

  select account_status into v_old_status from public.profiles where id = p_user_id;
  if not found then
    raise exception 'User profile not found';
  end if;

  update public.profiles
  set account_status = p_status
  where id = p_user_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin, 'account_status_changed', 'profile', p_user_id,
    jsonb_build_object('account_status', v_old_status),
    jsonb_build_object('account_status', p_status, 'reason', v_clean_reason)
  );
end;
$$;

revoke all on function public.admin_set_account_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_account_status(uuid, text, text) to authenticated;

-- Public & Admin Announcements
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 200),
  content text not null check (length(btrim(content)) between 5 and 4000),
  is_published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to anon, authenticated;

create policy "public reads published announcements" on public.announcements
  for select to anon, authenticated
  using (is_published = true);

create policy "admin reads all announcements" on public.announcements
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create trigger on_announcements_updated before update on public.announcements
  for each row execute function public.touch_profile_updated_at();

create function public.admin_save_announcement(
  p_title text,
  p_content text,
  p_is_published boolean default true
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_id uuid;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  insert into public.announcements (title, content, is_published, created_by)
  values (btrim(p_title), btrim(p_content), coalesce(p_is_published, true), v_admin)
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin, 'announcement_created', 'announcement', v_id, null,
    jsonb_build_object('title', btrim(p_title), 'is_published', p_is_published)
  );

  return v_id;
end;
$$;

revoke all on function public.admin_save_announcement(text, text, boolean) from public, anon;
grant execute on function public.admin_save_announcement(text, text, boolean) to authenticated;

create function public.admin_delete_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  delete from public.announcements where id = p_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_admin, 'announcement_deleted', 'announcement', p_id, null, null);
end;
$$;

revoke all on function public.admin_delete_announcement(uuid) from public, anon;
grant execute on function public.admin_delete_announcement(uuid) to authenticated;

-- Platform Settings
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
grant select on public.platform_settings to authenticated;

create policy "admin reads platform settings" on public.platform_settings
  for select to authenticated
  using ((select public.is_dhiu_admin()));

insert into public.platform_settings (key, value) values
  ('support_email', '"ogea@dhiu.in"'::jsonb),
  ('applications_open', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb)
on conflict (key) do nothing;

create function public.admin_update_setting(
  p_key text,
  p_value jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_old jsonb;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  select value into v_old from public.platform_settings where key = p_key;

  insert into public.platform_settings (key, value, updated_by, updated_at)
  values (p_key, p_value, v_admin, now())
  on conflict (key) do update
    set value = excluded.value, updated_by = v_admin, updated_at = now();

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin, 'setting_updated', 'platform_setting', v_admin,
    jsonb_build_object('key', p_key, 'value', v_old),
    jsonb_build_object('key', p_key, 'value', p_value)
  );
end;
$$;

revoke all on function public.admin_update_setting(text, jsonb) from public, anon;
grant execute on function public.admin_update_setting(text, jsonb) to authenticated;

notify pgrst, 'reload schema';
