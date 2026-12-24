-- Allow submit_application to respect Admin Settings -> Dashboard Feature Visibility toggles
-- so that when a feature (e.g., Jobs for PG Students) is toggled ON, those users can also apply.

create or replace function public.submit_application(
  p_opportunity_id uuid,
  p_cover_letter text default null,
  p_document_ids uuid[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_programme text;
  v_user_key text;
  v_feature_key text;
  v_vis_enabled boolean := false;
  v_visibility jsonb;
  v_verified boolean := false;
  v_user_ver_req boolean := public.is_verification_required('user');
  v_inst_ver_req boolean := public.is_verification_required('institution');
  v_opp public.opportunities%rowtype;
  v_inst_status text;
  v_app_id uuid;
  v_doc_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in is required to apply';
  end if;

  select r.role into v_role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = v_user and p.account_status = 'active';

  if v_role not in ('hudawi', 'degree_student', 'pg_student') or v_role is null then
    raise exception 'Only Hudawi, Degree, and PG student accounts can apply';
  end if;

  if v_user_ver_req then
    if v_role = 'hudawi' then
      select (verification_status = 'approved') into v_verified
      from public.hudawi_profiles where user_id = v_user;
    else
      select (verification_status = 'approved') into v_verified
      from public.student_profiles where user_id = v_user;
    end if;

    if not coalesce(v_verified, false) then
      raise exception 'Complete DHIU verification before submitting an application';
    end if;
  end if;

  select * into v_opp from public.opportunities where id = p_opportunity_id;
  if not found or v_opp.status <> 'published' then
    raise exception 'This opportunity is not open for applications';
  end if;

  if v_opp.institution_id is not null then
    select verification_status into v_inst_status
    from public.institutions where id = v_opp.institution_id;

    if v_inst_status = 'suspended' or (v_inst_ver_req and v_inst_status <> 'approved') then
      raise exception 'This institution is not currently active';
    end if;
  end if;

  if v_opp.deadline is not null and v_opp.deadline < now() then
    raise exception 'The application deadline has passed';
  end if;

  if not (v_role = any(v_opp.eligible_roles)) then
    select raw_user_meta_data ->> 'programme' into v_programme
    from auth.users where id = v_user;

    v_user_key := case
      when v_role = 'hudawi' and v_programme = 'Zahrawiyya' then 'zahrawiyya'
      else v_role
    end;

    v_feature_key := case v_opp.opportunity_type
      when 'job' then 'job'
      when 'exchange' then 'exchange'
      when 'dora' then 'training'
      else null
    end;

    if v_feature_key is not null then
      select value into v_visibility
      from public.platform_settings
      where key = 'dashboard_visibility';

      v_vis_enabled := coalesce((v_visibility -> v_user_key ->> v_feature_key)::boolean, false);
    end if;

    if not v_vis_enabled then
      raise exception 'Your account role is not eligible for this opportunity';
    end if;
  end if;

  if exists (
    select 1 from public.applications
    where opportunity_id = p_opportunity_id and applicant_id = v_user
  ) then
    raise exception 'You have already applied to this opportunity';
  end if;

  if p_document_ids is not null and array_length(p_document_ids, 1) > 0 then
    if exists (
      select 1 from unnest(p_document_ids) as doc_id
      where not exists (
        select 1 from public.documents d
        where d.id = doc_id and d.owner_id = v_user
      )
    ) then
      raise exception 'Invalid document selection';
    end if;
  end if;

  insert into public.applications (opportunity_id, applicant_id, cover_letter)
  values (p_opportunity_id, v_user, nullif(btrim(p_cover_letter), ''))
  returning id into v_app_id;

  if p_document_ids is not null then
    foreach v_doc_id in array p_document_ids loop
      insert into public.application_documents (application_id, document_id)
      values (v_app_id, v_doc_id)
      on conflict do nothing;
    end loop;
  end if;

  return v_app_id;
end;
$$;

notify pgrst, 'reload schema';
