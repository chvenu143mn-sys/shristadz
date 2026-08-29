-- BUG-6 fix (4/5): sync_like_count() ran with invoker rights, so its
-- Video/User counter UPDATEs were silently dropped by RLS when the acting
-- user had no UPDATE policy on the target rows (e.g. liking another
-- creator's video). Made SECURITY DEFINER so the trigger can maintain
-- denormalized counters regardless of who fired it.

CREATE OR REPLACE FUNCTION public.sync_like_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    UPDATE public."Video" SET "likeCount" = coalesce("likeCount",0) + 1
    WHERE "id" = NEW."videoId";
    UPDATE public."User" SET "likeCount" = coalesce("likeCount",0) + 1
    WHERE "id" = NEW."userId";
  ELSIF (TG_OP = 'DELETE') THEN
    UPDATE public."Video" SET "likeCount" = greatest(coalesce("likeCount",0) - 1, 0)
    WHERE "id" = OLD."videoId";
    UPDATE public."User" SET "likeCount" = greatest(coalesce("likeCount",0) - 1, 0)
    WHERE "id" = OLD."userId";
  END IF;
  RETURN NULL;
END;
$function$;
