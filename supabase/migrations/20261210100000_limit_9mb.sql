-- Enforce 9 MB maximum file size on uploaded documents.
alter table public.documents drop constraint if exists documents_file_size_check;
alter table public.documents add constraint documents_file_size_check
  check (file_size > 0 and file_size <= 9437184);
