-- Allow authenticated users to read dashboard feature visibility toggles
-- and seed default visibility settings for PG, UG, Hudawi, and Zahrawiyya.

insert into public.platform_settings (key, value)
values (
  'dashboard_visibility',
  '{
    "pg_student": { "job": false, "idsep": false, "exchange": true, "training": false },
    "degree_student": { "job": false, "idsep": true, "exchange": true, "training": false },
    "hudawi": { "job": true, "idsep": false, "exchange": false, "training": true },
    "zahrawiyya": { "job": true, "idsep": false, "exchange": false, "training": true }
  }'::jsonb
)
on conflict (key) do nothing;

drop policy if exists "authenticated reads dashboard visibility" on public.platform_settings;
create policy "authenticated reads dashboard visibility" on public.platform_settings
  for select to authenticated
  using (key = 'dashboard_visibility');

notify pgrst, 'reload schema';
