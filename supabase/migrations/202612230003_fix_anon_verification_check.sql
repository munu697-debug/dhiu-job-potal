-- Grant execute on is_verification_required(text) to anon so the
-- "public reads published opportunities" RLS policy can evaluate for
-- unauthenticated visitors on the landing page and opportunity directory.
grant execute on function public.is_verification_required(text) to anon;

notify pgrst, 'reload schema';
