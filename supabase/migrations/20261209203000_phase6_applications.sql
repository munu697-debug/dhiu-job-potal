-- Phase 6: Applications, application_events, backend eligibility enforcement, and institution review.
-- Apply after Phase 2, 3, 4, and 5 migrations in the same Supabase project.

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  cover_letter text check (cover_letter is null or length(cover_letter) <= 5000),
  status text not null default 'submitted' check (
    status in ('submitted', 'under_review', 'shortlisted', 'interview', 'rejected', 'accepted', 'withdrawn')
  ),
  interview_at timestamptz,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  unique (opportunity_id, applicant_id)
);

create index applications_opportunity_idx on public.applications(opportunity_id, submitted_at desc);
create index applications_applicant_idx on public.applications(applicant_id, submitted_at desc);

create table public.application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  previous_status text,
  new_status text not null,
  notes text check (notes is null or length(notes) <= 2000),
  created_at timestamptz not null default now()
);

create index application_events_app_idx on public.application_events(application_id, created_at desc);

alter table public.applications enable row level security;
alter table public.application_events enable row level security;

revoke all on public.applications, public.application_events from anon, authenticated;
grant select on public.applications, public.application_events to authenticated;

create policy "applicant reads own applications" on public.applications
  for select to authenticated
  using (applicant_id = (select auth.uid()));

create policy "institution reads applications for own opportunities" on public.applications
  for select to authenticated
  using (
    exists (
      select 1 from public.opportunities o
      join public.institution_members m on m.institution_id = o.institution_id
      where o.id = applications.opportunity_id and m.user_id = (select auth.uid())
    )
  );

create policy "admin reads all applications" on public.applications
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create policy "applicant reads own application events" on public.application_events
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      where a.id = application_events.application_id and a.applicant_id = (select auth.uid())
    )
  );

create policy "institution reads events for own applications" on public.application_events
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      join public.opportunities o on o.id = a.opportunity_id
      join public.institution_members m on m.institution_id = o.institution_id
      where a.id = application_events.application_id and m.user_id = (select auth.uid())
    )
  );

create policy "admin reads all application events" on public.application_events
  for select to authenticated
  using ((select public.is_dhiu_admin()));

-- Allow institutions to read basic profile & verified academic details ONLY for their own applicants.
create policy "institution reads applicant profile" on public.profiles
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      join public.opportunities o on o.id = a.opportunity_id
      join public.institution_members m on m.institution_id = o.institution_id
      where a.applicant_id = profiles.id and m.user_id = (select auth.uid())
    )
  );

create policy "institution reads applicant hudawi details" on public.hudawi_profiles
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      join public.opportunities o on o.id = a.opportunity_id
      join public.institution_members m on m.institution_id = o.institution_id
      where a.applicant_id = hudawi_profiles.user_id and m.user_id = (select auth.uid())
    )
  );

create policy "institution reads applicant student details" on public.student_profiles
  for select to authenticated
  using (
    exists (
      select 1 from public.applications a
      join public.opportunities o on o.id = a.opportunity_id
      join public.institution_members m on m.institution_id = o.institution_id
      where a.applicant_id = student_profiles.user_id and m.user_id = (select auth.uid())
    )
  );

create trigger on_applications_updated before update on public.applications
  for each row execute function public.touch_profile_updated_at();

-- Submit application with strict backend role, verification, and eligibility enforcement.
create function public.submit_application(
  p_opportunity_id uuid,
  p_cover_letter text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_verified boolean := false;
  v_opp public.opportunities%rowtype;
  v_inst_status text;
  v_app_id uuid;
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

  select * into v_opp from public.opportunities where id = p_opportunity_id;
  if not found or v_opp.status <> 'published' then
    raise exception 'This opportunity is not open for applications';
  end if;

  select verification_status into v_inst_status
  from public.institutions where id = v_opp.institution_id;

  if v_inst_status <> 'approved' then
    raise exception 'This institution is not currently active';
  end if;

  if v_opp.deadline is not null and v_opp.deadline < now() then
    raise exception 'The application deadline has passed';
  end if;

  if not (v_role = any(v_opp.eligible_roles)) then
    raise exception 'Your account category is not eligible for this opportunity';
  end if;

  if exists (
    select 1 from public.applications
    where opportunity_id = p_opportunity_id and applicant_id = v_user
  ) then
    raise exception 'You have already applied for this opportunity';
  end if;

  insert into public.applications (opportunity_id, applicant_id, cover_letter, status)
  values (
    p_opportunity_id,
    v_user,
    nullif(btrim(coalesce(p_cover_letter, '')), ''),
    'submitted'
  )
  returning id into v_app_id;

  insert into public.application_events (application_id, actor_id, previous_status, new_status, notes)
  values (v_app_id, v_user, null, 'submitted', 'Application submitted');

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_user, 'application_submitted', 'application', v_app_id, null,
    jsonb_build_object('opportunity_id', p_opportunity_id, 'status', 'submitted')
  );

  return v_app_id;
end;
$$;

revoke all on function public.submit_application(uuid, text) from public, anon;
grant execute on function public.submit_application(uuid, text) to authenticated;

-- Applicant withdraws their own active application.
create function public.withdraw_application(p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_app public.applications%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  select * into v_app from public.applications where id = p_application_id;
  if not found or v_app.applicant_id <> v_user then
    raise exception 'Application not found';
  end if;

  if v_app.status in ('withdrawn', 'accepted', 'rejected') then
    raise exception 'This application can no longer be withdrawn';
  end if;

  update public.applications
  set status = 'withdrawn', withdrawn_at = now()
  where id = p_application_id;

  insert into public.application_events (application_id, actor_id, previous_status, new_status, notes)
  values (p_application_id, v_user, v_app.status, 'withdrawn', 'Withdrawn by applicant');

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_user, 'application_withdrawn', 'application', p_application_id,
    jsonb_build_object('status', v_app.status),
    jsonb_build_object('status', 'withdrawn')
  );
end;
$$;

revoke all on function public.withdraw_application(uuid) from public, anon;
grant execute on function public.withdraw_application(uuid) to authenticated;

-- Owning institution updates application status (under_review, shortlisted, interview, rejected, accepted).
create function public.update_application_status(
  p_application_id uuid,
  p_new_status text,
  p_notes text default null,
  p_interview_at timestamptz default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_app public.applications%rowtype;
  v_opp_inst uuid;
  v_is_owner boolean := false;
  v_clean_notes text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  if p_new_status not in ('under_review', 'shortlisted', 'interview', 'rejected', 'accepted') then
    raise exception 'Invalid application decision status';
  end if;

  select * into v_app from public.applications where id = p_application_id;
  if not found then
    raise exception 'Application not found';
  end if;

  if v_app.status = 'withdrawn' then
    raise exception 'Withdrawn applications cannot be updated';
  end if;

  select institution_id into v_opp_inst from public.opportunities where id = v_app.opportunity_id;
  select exists (
    select 1 from public.institution_members
    where institution_id = v_opp_inst and user_id = v_user
  ) into v_is_owner;

  if not v_is_owner and not public.is_dhiu_admin() then
    raise exception 'You are not authorised to review this application';
  end if;

  if p_new_status = 'interview' and p_interview_at is null then
    raise exception 'Provide an interview date and time';
  end if;

  update public.applications
  set
    status = p_new_status,
    interview_at = coalesce(p_interview_at, interview_at)
  where id = p_application_id;

  insert into public.application_events (application_id, actor_id, previous_status, new_status, notes)
  values (p_application_id, v_user, v_app.status, p_new_status, v_clean_notes);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_user, 'application_status_updated', 'application', p_application_id,
    jsonb_build_object('status', v_app.status),
    jsonb_build_object('status', p_new_status, 'notes', v_clean_notes, 'interview_at', p_interview_at)
  );
end;
$$;

revoke all on function public.update_application_status(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.update_application_status(uuid, text, text, timestamptz) to authenticated;

notify pgrst, 'reload schema';
