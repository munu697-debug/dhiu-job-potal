-- Allow approved institutions to reopen closed/expired opportunities and extend deadlines

create or replace function public.reopen_or_extend_institution_opportunity(
  p_opportunity_id uuid,
  p_new_deadline timestamptz default null,
  p_reopen boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_inst_id uuid;
  v_inst_status text;
  v_existing public.opportunities%rowtype;
  v_next_status text;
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
    raise exception 'Only DHIU-approved institutions can manage opportunities';
  end if;

  select * into v_existing from public.opportunities where id = p_opportunity_id;
  if not found or v_existing.institution_id <> v_inst_id then
    raise exception 'Opportunity not found';
  end if;

  if v_existing.status not in ('published', 'closed', 'expired') then
    raise exception 'Only published, closed, or expired opportunities can be reopened or extended';
  end if;

  if p_reopen and v_existing.status in ('closed', 'expired') then
    v_next_status := 'published';
  else
    v_next_status := v_existing.status;
  end if;

  update public.opportunities
  set
    status = v_next_status,
    closed_at = case when v_next_status = 'published' then null else closed_at end,
    published_at = case
      when v_next_status = 'published' then coalesce(v_existing.published_at, now())
      else published_at
    end,
    deadline = coalesce(p_new_deadline, deadline)
  where id = p_opportunity_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (
    v_user,
    case
      when p_reopen and v_existing.status in ('closed', 'expired') then 'opportunity_reopened'
      else 'opportunity_deadline_extended'
    end,
    'opportunity',
    p_opportunity_id,
    jsonb_build_object('status', v_existing.status, 'deadline', v_existing.deadline),
    jsonb_build_object('status', v_next_status, 'deadline', coalesce(p_new_deadline, v_existing.deadline))
  );
end;
$$;

revoke all on function public.reopen_or_extend_institution_opportunity(uuid, timestamptz, boolean) from public, anon;
grant execute on function public.reopen_or_extend_institution_opportunity(uuid, timestamptz, boolean) to authenticated;
