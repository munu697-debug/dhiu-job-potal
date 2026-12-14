-- Admin bulk & single deletion RPCs for users (including other admins) and institutions.

create or replace function public.admin_delete_users(
  p_user_ids uuid[]
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_deleted integer := 0;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_user_ids is null or coalesce(array_length(p_user_ids, 1), 0) = 0 then
    raise exception 'Select at least one user to delete';
  end if;

  if v_admin = any(p_user_ids) then
    raise exception 'You cannot delete your own active administrator account';
  end if;

  -- Clear ON DELETE RESTRICT references before removing profiles / auth users.
  update public.verification_records
  set reviewed_by = v_admin
  where reviewed_by = any(p_user_ids);

  update public.institutions
  set verified_by = null
  where verified_by = any(p_user_ids);

  update public.opportunities
  set reviewed_by = null
  where reviewed_by = any(p_user_ids);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  select
    v_admin,
    'user_deleted',
    'profile',
    p.id,
    jsonb_build_object('email', p.email, 'full_name', p.full_name),
    null
  from public.profiles p
  where p.id = any(p_user_ids);

  delete from auth.users
  where id = any(p_user_ids);

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.admin_delete_users(uuid[]) from public, anon;
grant execute on function public.admin_delete_users(uuid[]) to authenticated;

create or replace function public.admin_delete_institutions(
  p_institution_ids uuid[]
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_deleted integer := 0;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_institution_ids is null or coalesce(array_length(p_institution_ids, 1), 0) = 0 then
    raise exception 'Select at least one institution to delete';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  select
    v_admin,
    'institution_deleted',
    'institution',
    i.id,
    jsonb_build_object('name', i.name, 'official_email', i.official_email),
    null
  from public.institutions i
  where i.id = any(p_institution_ids);

  delete from public.institutions
  where id = any(p_institution_ids);

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.admin_delete_institutions(uuid[]) from public, anon;
grant execute on function public.admin_delete_institutions(uuid[]) to authenticated;

notify pgrst, 'reload schema';
