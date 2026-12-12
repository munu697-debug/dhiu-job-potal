-- Allow DHIU administrators to directly create approved institutions and published opportunities.
create function public.admin_create_institution(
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
  v_admin uuid := auth.uid();
  v_id uuid;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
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

  insert into public.institutions (
    name, institution_type, description, official_email, phone, address, website,
    verification_status, verified_by, verified_at
  ) values (
    btrim(p_name),
    p_institution_type,
    nullif(btrim(coalesce(p_description, '')), ''),
    btrim(p_official_email),
    nullif(btrim(coalesce(p_phone, '')), ''),
    nullif(btrim(coalesce(p_address, '')), ''),
    nullif(btrim(coalesce(p_website, '')), ''),
    'approved',
    v_admin,
    now()
  )
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin, 'institution_created_by_admin', 'institution', v_id, null,
    jsonb_build_object('name', btrim(p_name), 'institution_type', p_institution_type, 'verification_status', 'approved')
  );

  return v_id;
end;
$$;

revoke all on function public.admin_create_institution(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_institution(text, text, text, text, text, text, text) to authenticated;

create function public.admin_create_opportunity(
  p_institution_id uuid,
  p_opportunity_type text,
  p_category text,
  p_title text,
  p_description text,
  p_location text,
  p_work_mode text default 'On-site',
  p_compensation text default null,
  p_requirements text[] default '{}',
  p_deadline timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_inst_status text;
  v_eligible text[];
  v_slug text;
  v_id uuid;
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  select verification_status into v_inst_status
  from public.institutions where id = p_institution_id;

  if v_inst_status is distinct from 'approved' then
    raise exception 'Select an approved institution';
  end if;

  v_eligible := public.official_eligible_roles(p_opportunity_type);
  if v_eligible is null then
    raise exception 'Invalid opportunity type';
  end if;

  v_slug := regexp_replace(lower(btrim(p_title)), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.opportunities (
    institution_id, opportunity_type, category, title, slug, description,
    location, work_mode, compensation, eligible_roles, requirements, deadline,
    status, reviewed_by, reviewed_at, published_at
  ) values (
    p_institution_id,
    p_opportunity_type,
    coalesce(nullif(btrim(p_category), ''), 'General'),
    btrim(p_title),
    v_slug,
    btrim(p_description),
    btrim(p_location),
    p_work_mode,
    nullif(btrim(coalesce(p_compensation, '')), ''),
    v_eligible,
    coalesce(p_requirements, '{}'),
    p_deadline,
    'published',
    v_admin,
    now(),
    now()
  )
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin, 'opportunity_created_by_admin', 'opportunity', v_id, null,
    jsonb_build_object('title', btrim(p_title), 'opportunity_type', p_opportunity_type, 'status', 'published')
  );

  return v_id;
end;
$$;

revoke all on function public.admin_create_opportunity(uuid, text, text, text, text, text, text, text, text[], timestamptz) from public, anon;
grant execute on function public.admin_create_opportunity(uuid, text, text, text, text, text, text, text, text[], timestamptz) to authenticated;

notify pgrst, 'reload schema';
