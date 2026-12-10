-- Phase 8: Email outbox, in-app notifications, idempotency keys, and event triggers.
-- Apply after Phase 2-7 migrations in the same Supabase project.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  recipient_email text,
  event_type text not null,
  channel text not null check (channel in ('email', 'in_app')),
  subject text,
  body text,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  provider_message_id text,
  delivery_status text not null default 'pending' check (
    delivery_status in ('pending', 'processing', 'sent', 'failed')
  ),
  attempts integer not null default 0,
  last_error text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index notifications_recipient_inapp_idx
  on public.notifications(recipient_id, created_at desc)
  where channel = 'in_app';

create index notifications_outbox_pending_idx
  on public.notifications(created_at asc)
  where channel = 'email' and delivery_status in ('pending', 'failed');

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

create policy "user reads own in-app notifications" on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()) and channel = 'in_app');

create policy "admin reads all notifications" on public.notifications
  for select to authenticated
  using ((select public.is_dhiu_admin()));

create function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id
    and recipient_id = auth.uid()
    and channel = 'in_app';
end;
$$;

revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create function public.mark_all_notifications_read()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications
  set read_at = now()
  where recipient_id = auth.uid()
    and channel = 'in_app'
    and read_at is null;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- Helper to queue both an in-app notification and an email outbox record idempotently.
create function public.queue_notification_pair(
  p_recipient_id uuid,
  p_event_type text,
  p_subject text,
  p_body text,
  p_key_prefix text,
  p_payload jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  select email into v_email from public.profiles where id = p_recipient_id;
  if v_email is null then
    return;
  end if;

  insert into public.notifications (
    recipient_id, recipient_email, event_type, channel, subject, body, payload,
    idempotency_key, delivery_status, sent_at
  ) values (
    p_recipient_id, v_email, p_event_type, 'in_app', p_subject, p_body, p_payload,
    p_key_prefix || ':in_app', 'sent', now()
  )
  on conflict (idempotency_key) do nothing;

  insert into public.notifications (
    recipient_id, recipient_email, event_type, channel, subject, body, payload,
    idempotency_key, delivery_status
  ) values (
    p_recipient_id, v_email, p_event_type, 'email', p_subject, p_body, p_payload,
    p_key_prefix || ':email', 'pending'
  )
  on conflict (idempotency_key) do nothing;
end;
$$;

-- 1. Registration successful
create function public.notify_on_profile_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.queue_notification_pair(
    new.id,
    'registration_successful',
    'Welcome to DHIU Career Connect',
    'Your DHIU Career Connect account has been created. Complete your verification profile to access eligible opportunities.',
    'reg:' || new.id::text,
    jsonb_build_object('user_id', new.id)
  );
  return new;
end;
$$;

create trigger trg_notify_profile_created
  after insert on public.profiles
  for each row execute function public.notify_on_profile_created();

-- 2. Verification approved / rejected
create function public.notify_on_verification_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status and new.status in ('approved', 'rejected') then
    perform public.queue_notification_pair(
      new.user_id,
      'verification_' || new.status,
      case when new.status = 'approved'
        then 'DHIU Verification Approved'
        else 'DHIU Verification Requires Attention'
      end,
      case when new.status = 'approved'
        then 'Your DHIU identity verification has been approved. You can now apply for eligible opportunities.'
        else 'Your DHIU verification was not approved: ' || coalesce(new.review_notes, 'Please review and resubmit your details.')
      end,
      'ver:' || new.id::text || ':' || new.status,
      jsonb_build_object('verification_id', new.id, 'status', new.status)
    );
  end if;
  return new;
end;
$$;

create trigger trg_notify_verification_reviewed
  after update on public.verification_records
  for each row execute function public.notify_on_verification_reviewed();

-- 3. Institution registration (to admins) & verification result (to institution owner)
create function public.notify_on_institution_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_admin record;
begin
  if tg_op = 'INSERT' then
    for v_admin in select user_id from public.user_roles where role = 'admin' loop
      perform public.queue_notification_pair(
        v_admin.user_id,
        'institution_registration',
        'New Institution Registration: ' || new.name,
        new.name || ' (' || new.institution_type || ') has registered and is awaiting verification.',
        'inst_reg:' || new.id::text || ':' || v_admin.user_id::text,
        jsonb_build_object('institution_id', new.id)
      );
    end loop;
  elsif tg_op = 'UPDATE' and old.verification_status is distinct from new.verification_status
        and new.verification_status in ('approved', 'rejected', 'suspended') then
    select user_id into v_owner_id
    from public.institution_members
    where institution_id = new.id
    limit 1;

    if v_owner_id is not null then
      perform public.queue_notification_pair(
        v_owner_id,
        'institution_verification_result',
        'Institution Verification: ' || initcap(new.verification_status),
        case new.verification_status
          when 'approved' then new.name || ' has been verified by DHIU. You can now submit opportunities.'
          else new.name || ' status updated to ' || new.verification_status || '. Note: ' || coalesce(new.review_notes, 'Contact DHIU support.')
        end,
        'inst_rev:' || new.id::text || ':' || new.verification_status || ':' || extract(epoch from now())::bigint::text,
        jsonb_build_object('institution_id', new.id, 'status', new.verification_status)
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_notify_institution_event
  after insert or update on public.institutions
  for each row execute function public.notify_on_institution_event();

-- 4. Opportunity approved / rejected
create function public.notify_on_opportunity_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
begin
  if old.status is distinct from new.status and new.status in ('published', 'rejected') then
    select user_id into v_owner_id
    from public.institution_members
    where institution_id = new.institution_id
    limit 1;

    if v_owner_id is not null then
      perform public.queue_notification_pair(
        v_owner_id,
        case when new.status = 'published' then 'opportunity_approved' else 'opportunity_rejected' end,
        case when new.status = 'published'
          then 'Opportunity Published: ' || new.title
          else 'Opportunity Rejected: ' || new.title
        end,
        case when new.status = 'published'
          then 'Your opportunity "' || new.title || '" has been approved and is now live.'
          else 'Your opportunity "' || new.title || '" was not approved: ' || coalesce(new.review_notes, 'Please review and update.')
        end,
        'opp_rev:' || new.id::text || ':' || new.status || ':' || extract(epoch from now())::bigint::text,
        jsonb_build_object('opportunity_id', new.id, 'status', new.status)
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_notify_opportunity_reviewed
  after update on public.opportunities
  for each row execute function public.notify_on_opportunity_reviewed();

-- 5. Application submitted (applicant + institution) & status decisions
create function public.notify_on_application_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opp_title text;
  v_inst_id uuid;
  v_inst_owner uuid;
  v_applicant_name text;
begin
  select title, institution_id into v_opp_title, v_inst_id
  from public.opportunities where id = new.opportunity_id;

  select user_id into v_inst_owner
  from public.institution_members where institution_id = v_inst_id limit 1;

  select full_name into v_applicant_name
  from public.profiles where id = new.applicant_id;

  if tg_op = 'INSERT' then
    perform public.queue_notification_pair(
      new.applicant_id,
      'application_submitted',
      'Application Submitted: ' || coalesce(v_opp_title, 'Opportunity'),
      'Your application for "' || coalesce(v_opp_title, 'the opportunity') || '" has been received.',
      'app_sub:' || new.id::text,
      jsonb_build_object('application_id', new.id, 'opportunity_id', new.opportunity_id)
    );

    if v_inst_owner is not null then
      perform public.queue_notification_pair(
        v_inst_owner,
        'new_application_received',
        'New Application Received: ' || coalesce(v_opp_title, 'Opportunity'),
        coalesce(v_applicant_name, 'An applicant') || ' applied for "' || coalesce(v_opp_title, 'your opportunity') || '".',
        'app_inst:' || new.id::text,
        jsonb_build_object('application_id', new.id, 'opportunity_id', new.opportunity_id)
      );
    end if;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status
        and new.status in ('shortlisted', 'interview', 'accepted', 'rejected') then
    perform public.queue_notification_pair(
      new.applicant_id,
      'application_' || new.status,
      'Application Update (' || initcap(replace(new.status, '_', ' ')) || '): ' || coalesce(v_opp_title, 'Opportunity'),
      case new.status
        when 'shortlisted' then 'Good news! You have been shortlisted for "' || coalesce(v_opp_title, 'the opportunity') || '".'
        when 'interview' then 'An interview has been scheduled for "' || coalesce(v_opp_title, 'the opportunity') || '"' ||
          case when new.interview_at is not null then ' on ' || to_char(new.interview_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') else '' end || '.'
        when 'accepted' then 'Congratulations! Your application for "' || coalesce(v_opp_title, 'the opportunity') || '" has been accepted.'
        else 'Your application for "' || coalesce(v_opp_title, 'the opportunity') || '" was not selected at this time.'
      end,
      'app_dec:' || new.id::text || ':' || new.status,
      jsonb_build_object('application_id', new.id, 'status', new.status)
    );
  end if;

  return new;
end;
$$;

create trigger trg_notify_application_event
  after insert or update on public.applications
  for each row execute function public.notify_on_application_event();

notify pgrst, 'reload schema';
