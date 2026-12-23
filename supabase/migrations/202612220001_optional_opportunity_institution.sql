-- Allow admin-created opportunities (such as external or direct jobs) without a linked institution.

alter table public.opportunities
  alter column institution_id drop not null;

alter table public.opportunities
  add column if not exists organization_name text
    check (organization_name is null or length(btrim(organization_name)) <= 200);

drop policy if exists "public reads published opportunities" on public.opportunities;
create policy "public reads published opportunities" on public.opportunities
  for select to anon, authenticated
  using (
    status = 'published'
    and (
      institution_id is null
      or exists (
        select 1 from public.institutions i
        where i.id = opportunities.institution_id and i.verification_status = 'approved'
      )
    )
  );

drop function if exists public.admin_create_opportunity(
  uuid, text, text, text, text, text, text, text, text[], timestamptz
);

create function public.admin_create_opportunity(
  p_institution_id uuid default null,
  p_opportunity_type text default 'job',
  p_category text default 'General',
  p_title text default '',
  p_description text default '',
  p_location text default '',
  p_work_mode text default 'On-site',
  p_compensation text default null,
  p_requirements text[] default '{}',
  p_deadline timestamptz default null,
  p_organization_name text default null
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

  if p_institution_id is not null then
    select verification_status into v_inst_status
    from public.institutions where id = p_institution_id;

    if v_inst_status is distinct from 'approved' then
      raise exception 'Select an approved institution';
    end if;
  end if;

  v_eligible := public.official_eligible_roles(p_opportunity_type);
  if v_eligible is null then
    raise exception 'Invalid opportunity type';
  end if;

  v_slug := regexp_replace(lower(btrim(p_title)), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.opportunities (
    institution_id, organization_name, opportunity_type, category, title, slug, description,
    location, work_mode, compensation, eligible_roles, requirements, deadline,
    status, reviewed_by, reviewed_at, published_at
  ) values (
    p_institution_id,
    case when p_institution_id is null then nullif(btrim(coalesce(p_organization_name, '')), '') else null end,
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
    jsonb_build_object(
      'title', btrim(p_title),
      'opportunity_type', p_opportunity_type,
      'institution_id', p_institution_id,
      'organization_name', case when p_institution_id is null then nullif(btrim(coalesce(p_organization_name, '')), '') else null end,
      'status', 'published'
    )
  );

  return v_id;
end;
$$;

revoke all on function public.admin_create_opportunity(
  uuid, text, text, text, text, text, text, text, text[], timestamptz, text
) from public, anon;

grant execute on function public.admin_create_opportunity(
  uuid, text, text, text, text, text, text, text, text[], timestamptz, text
) to authenticated;
