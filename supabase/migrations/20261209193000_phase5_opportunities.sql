-- Phase 5: Central opportunities table, audit_logs, RLS, and server-side workflows.
-- Apply after Phase 2, Phase 3, and Phase 4 migrations in the same Supabase project.

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id, created_at desc);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;

create policy "admin reads audit logs" on public.audit_logs
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  opportunity_type text not null check (opportunity_type in ('job', 'dora', 'exchange', 'internship')),
  category text not null default 'General',
  title text not null check (length(btrim(title)) between 3 and 200),
  slug text not null unique,
  description text not null check (length(btrim(description)) between 10 and 8000),
  location text not null check (length(btrim(location)) between 2 and 200),
  work_mode text not null default 'On-site' check (work_mode in ('On-site', 'Hybrid', 'Residential')),
  compensation text,
  eligible_roles text[] not null,
  requirements text[] not null default '{}',
  application_method text not null default 'portal',
  deadline timestamptz,
  status text not null default 'draft' check (status in ('draft', 'pending_review', 'published', 'rejected', 'closed', 'expired')),
  review_notes text check (review_notes is null or length(review_notes) <= 2000),
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamptz,
  published_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index opportunities_status_type_idx on public.opportunities(status, opportunity_type, created_at desc);
create index opportunities_institution_idx on public.opportunities(institution_id, created_at desc);

alter table public.opportunities enable row level security;
revoke all on public.opportunities from anon, authenticated;
grant select on public.opportunities to anon, authenticated;

create policy "public reads published opportunities" on public.opportunities
  for select to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.institutions i
      where i.id = opportunities.institution_id and i.verification_status = 'approved'
    )
  );

create policy "owner reads own opportunities" on public.opportunities
  for select to authenticated
  using (
    exists (
      select 1 from public.institution_members m
      where m.institution_id = opportunities.institution_id and m.user_id = (select auth.uid())
    )
  );

create policy "admin reads all opportunities" on public.opportunities
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create trigger on_opportunities_updated before update on public.opportunities
  for each row execute function public.touch_profile_updated_at();

create function public.official_eligible_roles(p_type text)
returns text[]
language sql
immutable
as $$
  select case p_type
    when 'job' then array['hudawi']::text[]
    when 'dora' then array['hudawi', 'pg_student']::text[]
    when 'exchange' then array['degree_student', 'pg_student']::text[]
    when 'internship' then array['pg_student']::text[]
    else null
  end;
$$;

create function public.save_institution_opportunity(
  p_opportunity_id uuid default null,
  p_opportunity_type text default 'job',
  p_category text default 'General',
  p_title text default '',
  p_description text default '',
  p_location text default '',
  p_work_mode text default 'On-site',
  p_compensation text default null,
  p_requirements text[] default '{}',
  p_deadline timestamptz default null,
  p_submit_for_review boolean default false
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_inst_id uuid;
  v_inst_status text;
  v_existing public.opportunities%rowtype;
  v_eligible text[];
  v_next_status text;
  v_slug text;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  select m.institution_id, i.verification_status
  into v_inst_id, v_inst_status
  from public.institution_members m
  join public.institutions i on i.id = m.institution_id
  where m.user_id = v_user;

  if v_inst_id is null then
    raise exception 'Register your institution profile first';
  end if;

  if v_inst_status is distinct from 'approved' then
    raise exception 'Only DHIU-approved institutions can create or edit opportunities';
  end if;

  v_eligible := public.official_eligible_roles(p_opportunity_type);
  if v_eligible is null then
    raise exception 'Invalid opportunity type';
  end if;

  if p_title is null or length(btrim(p_title)) not between 3 and 200 then
    raise exception 'Provide a valid title (3 to 200 characters)';
  end if;

  if p_description is null or length(btrim(p_description)) not between 10 and 8000 then
    raise exception 'Provide a valid description (at least 10 characters)';
  end if;

  if p_location is null or length(btrim(p_location)) not between 2 and 200 then
    raise exception 'Provide a valid location';
  end if;

  if p_opportunity_id is null then
    v_next_status := case when p_submit_for_review then 'pending_review' else 'draft' end;
    v_slug := regexp_replace(lower(btrim(p_title)), '[^a-z0-9]+', '-', 'g');
    v_slug := trim(both '-' from v_slug) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

    insert into public.opportunities (
      institution_id, opportunity_type, category, title, slug, description,
      location, work_mode, compensation, eligible_roles, requirements, deadline, status
    ) values (
      v_inst_id, p_opportunity_type, coalesce(nullif(btrim(p_category), ''), 'General'),
      btrim(p_title), v_slug, btrim(p_description), btrim(p_location),
      p_work_mode, nullif(btrim(coalesce(p_compensation, '')), ''),
      v_eligible, coalesce(p_requirements, '{}'), p_deadline, v_next_status
    )
    returning id into v_id;

    insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
    values (
      v_user, 'opportunity_created', 'opportunity', v_id, null,
      jsonb_build_object('title', btrim(p_title), 'opportunity_type', p_opportunity_type, 'status', v_next_status)
    );
    return v_id;
  else
    select * into v_existing from public.opportunities where id = p_opportunity_id;
    if not found or v_existing.institution_id <> v_inst_id then
      raise exception 'Opportunity not found';
    end if;

    if v_existing.status = 'closed' then
      raise exception 'Closed opportunities cannot be edited';
    end if;

    if v_existing.status = 'published' then
      v_next_status := 'published';
    else
      v_next_status := case when p_submit_for_review then 'pending_review' else 'draft' end;
    end if;

    update public.opportunities
    set
      opportunity_type = p_opportunity_type,
      category = coalesce(nullif(btrim(p_category), ''), 'General'),
      title = btrim(p_title),
      description = btrim(p_description),
      location = btrim(p_location),
      work_mode = p_work_mode,
      compensation = nullif(btrim(coalesce(p_compensation, '')), ''),
      eligible_roles = v_eligible,
      requirements = coalesce(p_requirements, '{}'),
      deadline = p_deadline,
      status = v_next_status,
      review_notes = case when v_existing.status = 'rejected' and p_submit_for_review then null else review_notes end
    where id = p_opportunity_id;

    insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
    values (
      v_user,
      'opportunity_updated',
      'opportunity',
      p_opportunity_id,
      jsonb_build_object('title', v_existing.title, 'status', v_existing.status, 'deadline', v_existing.deadline, 'eligible_roles', v_existing.eligible_roles),
      jsonb_build_object('title', btrim(p_title), 'status', v_next_status, 'deadline', p_deadline, 'eligible_roles', v_eligible)
    );
    return p_opportunity_id;
  end if;
end;
$$;

revoke all on function public.save_institution_opportunity(uuid, text, text, text, text, text, text, text, text[], timestamptz, boolean) from public, anon;
grant execute on function public.save_institution_opportunity(uuid, text, text, text, text, text, text, text, text[], timestamptz, boolean) to authenticated;

create function public.close_institution_opportunity(p_opportunity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_inst_id uuid;
  v_existing public.opportunities%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  select institution_id into v_inst_id
  from public.institution_members
  where user_id = v_user;

  select * into v_existing from public.opportunities where id = p_opportunity_id;
  if not found or v_existing.institution_id <> v_inst_id then
    raise exception 'Opportunity not found';
  end if;

  update public.opportunities
  set status = 'closed', closed_at = now()
  where id = p_opportunity_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_user, 'opportunity_closed', 'opportunity', p_opportunity_id,
    jsonb_build_object('status', v_existing.status),
    jsonb_build_object('status', 'closed')
  );
end;
$$;

revoke all on function public.close_institution_opportunity(uuid) from public, anon;
grant execute on function public.close_institution_opportunity(uuid) to authenticated;

create function public.review_opportunity(
  p_opportunity_id uuid,
  p_decision text,
  p_review_notes text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_existing public.opportunities%rowtype;
  v_clean_notes text := nullif(btrim(coalesce(p_review_notes, '')), '');
begin
  if v_admin is null or not public.is_dhiu_admin() then
    raise exception 'Administrator access is required';
  end if;

  if p_decision not in ('published', 'rejected', 'closed') then
    raise exception 'Decision must be published, rejected, or closed';
  end if;

  if p_decision in ('rejected', 'closed') and v_clean_notes is null then
    raise exception 'Provide a reason before rejecting or closing an opportunity';
  end if;

  select * into v_existing from public.opportunities where id = p_opportunity_id;
  if not found then
    raise exception 'Opportunity not found';
  end if;

  update public.opportunities
  set
    status = p_decision,
    review_notes = v_clean_notes,
    reviewed_by = v_admin,
    reviewed_at = now(),
    published_at = case when p_decision = 'published' and published_at is null then now() else published_at end,
    closed_at = case when p_decision = 'closed' then now() else closed_at end
  where id = p_opportunity_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_admin, 'opportunity_reviewed', 'opportunity', p_opportunity_id,
    jsonb_build_object('status', v_existing.status),
    jsonb_build_object('status', p_decision, 'review_notes', v_clean_notes)
  );
end;
$$;

revoke all on function public.review_opportunity(uuid, text, text) from public, anon;
grant execute on function public.review_opportunity(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
