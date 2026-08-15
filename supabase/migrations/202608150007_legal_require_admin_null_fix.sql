CREATE OR REPLACE FUNCTION public.legal_require_admin(p_actor_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_row record;
  v_admin boolean;
BEGIN
  IF p_actor_id IS NULL OR p_actor_id = '' THEN
    RAISE EXCEPTION 'actor required';
  END IF;
  SELECT u.id, u.role, u."isAdmin", u.admin_role INTO v_row FROM "User" u WHERE u.id = p_actor_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'unknown actor';
  END IF;
  v_admin := coalesce(v_row.admin_role IN ('SUPER_ADMIN','ADMIN','LEGAL_EDITOR'), false)
             OR coalesce(v_row.role = 'ADMIN', false)
             OR coalesce(v_row."isAdmin", false);
  IF NOT v_admin THEN
    RAISE EXCEPTION 'insufficient permissions';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.legal_require_admin(text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.legal_require_admin(text) TO service_role;
