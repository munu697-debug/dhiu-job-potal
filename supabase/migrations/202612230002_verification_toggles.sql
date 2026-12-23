-- Configurable verification requirements for users and institutions.

insert into public.platform_settings (key, value)
values (
  'verification_settings',
  '{
    "userVerificationRequired": true,
    "institutionVerificationRequired": true
  }'::jsonb
)
on conflict (key) do nothing;

drop policy if exists "authenticated reads verification settings" on public.platform_settings;
create policy "authenticated reads verification settings" on public.platform_settings
  for select to authenticated
  using (key = 'verification_settings');

-- Helper to check whether user or institution verification is required.
create or replace function public.is_verification_required(p_target text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select case
        when p_target = 'user' then (value->>'userVerificationRequired')::boolean
        when p_target = 'institution' then (value->>'institutionVerificationRequired')::boolean
        else true
      end
      from public.platform_settings
      where key = 'verification_settings'
    ),
    true
  );
$$;

revoke all on function public.is_verification_required(text) from public, anon;
grant execute on function public.is_verification_required(text) to authenticated;

-- Allow institutions to read/publish opportunities when institution verification is turned off.
drop policy if exists "public reads published opportunities" on public.opportunities;
create policy "public reads published opportunities" on public.opportunities
  for select to anon, authenticated
  using (
    status = 'published'
    and (
      institution_id is null
      or exists (
        select 1 from public.institutions i
        where i.id = opportunities.institution_id
          and (
            i.verification_status = 'approved'
            or (
              not public.is_verification_required('institution')
              and i.verification_status <> 'suspended'
            )
          )
      )
    )
  );

-- Update submit_application to respect user & institution verification toggles.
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
    raise exception 'Your account role is not eligible for this opportunity';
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
