-- 1. Add unified_cv column to student_profiles so PG students can build/submit
--    the same Unified CV Profile as Hudawi graduates, viewable by Admins & Institutions.
ALTER TABLE public.student_profiles
ADD COLUMN IF NOT EXISTS unified_cv JSONB;

-- 2. Extend save_hudawi_unified_cv to support both Hudawi and PG Student accounts.
create or replace function public.save_hudawi_unified_cv(p_unified_cv jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select role into v_role from public.user_roles where user_id = v_user;
  if v_role not in ('hudawi', 'pg_student') or v_role is null then
    raise exception 'Only Hudawi and PG Student users can save a Unified CV profile';
  end if;

  if v_role = 'hudawi' then
    update public.hudawi_profiles
    set unified_cv = p_unified_cv,
        updated_at = now()
    where user_id = v_user;
  else
    update public.student_profiles
    set unified_cv = p_unified_cv,
        updated_at = now()
    where user_id = v_user;
  end if;
end;
$$;

revoke all on function public.save_hudawi_unified_cv(jsonb) from public, anon;
grant execute on function public.save_hudawi_unified_cv(jsonb) to authenticated;

-- 3. Allow DHIU Admins to change an applicant's role (e.g., convert PG Student -> Hudawi),
--    migrating their DHIU ID, verification status, and Unified CV profile cleanly.
create or replace function public.admin_change_user_role(
  p_user_id uuid,
  p_new_role text,
  p_graduation_year integer default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_old_role text;
  v_student public.student_profiles%rowtype;
  v_hudawi public.hudawi_profiles%rowtype;
  v_dhiu_id text;
  v_programme text;
  v_ver_status text;
  v_unified_cv jsonb;
  v_grad_year integer;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_new_role not in ('hudawi', 'pg_student', 'degree_student') then
    raise exception 'Invalid target role. Must be hudawi, pg_student, or degree_student';
  end if;

  if p_user_id = v_admin then
    raise exception 'You cannot change your own administrator role';
  end if;

  select role into v_old_role from public.user_roles where user_id = p_user_id;
  if not found then
    raise exception 'User role record not found';
  end if;

  if v_old_role in ('admin', 'institution') then
    raise exception 'Administrator and Institution roles cannot be converted from this action';
  end if;

  if v_old_role = p_new_role then
    return;
  end if;

  select * into v_student from public.student_profiles where user_id = p_user_id;
  select * into v_hudawi from public.hudawi_profiles where user_id = p_user_id;

  if p_new_role = 'hudawi' then
    v_dhiu_id := coalesce(nullif(btrim(v_hudawi.dhiu_id), ''), nullif(btrim(v_student.dhiu_id), ''), 'DHIU-' || left(p_user_id::text, 8));
    v_programme := coalesce(nullif(btrim(v_hudawi.programme), ''), nullif(btrim(v_student.programme), ''), 'Hudawi');
    v_ver_status := coalesce(v_hudawi.verification_status, v_student.verification_status, 'approved');
    v_unified_cv := coalesce(v_hudawi.unified_cv, v_student.unified_cv);
    v_grad_year := coalesce(p_graduation_year, v_hudawi.graduation_year, extract(year from now())::integer);

    insert into public.hudawi_profiles (
      user_id, dhiu_id, programme, graduation_year, verification_status, unified_cv
    )
    values (
      p_user_id, v_dhiu_id, v_programme, v_grad_year, v_ver_status, v_unified_cv
    )
    on conflict (user_id) do update
    set dhiu_id = excluded.dhiu_id,
        programme = excluded.programme,
        graduation_year = excluded.graduation_year,
        verification_status = excluded.verification_status,
        unified_cv = coalesce(excluded.unified_cv, public.hudawi_profiles.unified_cv),
        updated_at = now();
  else
    v_dhiu_id := coalesce(nullif(btrim(v_student.dhiu_id), ''), nullif(btrim(v_hudawi.dhiu_id), ''), 'DHIU-' || left(p_user_id::text, 8));
    v_programme := coalesce(nullif(btrim(v_student.programme), ''), nullif(btrim(v_hudawi.programme), ''), case when p_new_role = 'pg_student' then 'PG' else 'UG' end);
    v_ver_status := coalesce(v_student.verification_status, v_hudawi.verification_status, 'approved');
    v_unified_cv := coalesce(v_student.unified_cv, v_hudawi.unified_cv);

    insert into public.student_profiles (
      user_id, dhiu_id, student_category, programme, department, academic_year, verification_status, unified_cv
    )
    values (
      p_user_id,
      v_dhiu_id,
      case when p_new_role = 'pg_student' then 'pg' else 'degree' end,
      v_programme,
      coalesce(nullif(btrim(v_student.department), ''), 'General'),
      coalesce(nullif(btrim(v_student.academic_year), ''), extract(year from now())::text),
      v_ver_status,
      v_unified_cv
    )
    on conflict (user_id) do update
    set student_category = excluded.student_category,
        dhiu_id = excluded.dhiu_id,
        programme = excluded.programme,
        verification_status = excluded.verification_status,
        unified_cv = coalesce(excluded.unified_cv, public.student_profiles.unified_cv),
        updated_at = now();
  end if;

  update public.user_roles
  set role = p_new_role
  where user_id = p_user_id;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('role', p_new_role)
  where id = p_user_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin,
    'user_role_changed',
    'user_role',
    p_user_id,
    jsonb_build_object('role', v_old_role),
    jsonb_build_object('role', p_new_role, 'graduation_year', p_graduation_year)
  );
end;
$$;

revoke all on function public.admin_change_user_role(uuid, text, integer) from public, anon;
grant execute on function public.admin_change_user_role(uuid, text, integer) to authenticated;

notify pgrst, 'reload schema';
