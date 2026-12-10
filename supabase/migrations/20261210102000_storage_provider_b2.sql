-- Add storage_provider tracking to public.documents while preserving all existing rows.
alter table public.documents
  add column if not exists storage_provider text not null default 'backblaze'
  check (storage_provider in ('backblaze', 'cloudflare_r2'));

notify pgrst, 'reload schema';
