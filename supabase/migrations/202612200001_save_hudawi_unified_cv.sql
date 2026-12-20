-- Allow Hudawi users to persist their Unified CV Profile JSON on hudawi_profiles.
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
  if v_role is distinct from 'hudawi' then
    raise exception 'Only Hudawi users can save a Unified CV profile';
  end if;

  update public.hudawi_profiles
  set unified_cv = p_unified_cv,
      updated_at = now()
  where user_id = v_user;
end;
$$;

revoke all on function public.save_hudawi_unified_cv(jsonb) from public, anon;
grant execute on function public.save_hudawi_unified_cv(jsonb) to authenticated;
