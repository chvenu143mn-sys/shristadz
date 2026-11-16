-- 202611140005_fix_like_aggregation_cap_and_error_guard.sql
--
-- Review remediation (2026-11-14, consolidated review, M1 + M3):
--
-- 1. M1: the LIKE aggregation documented/data comment promises a "capped
--    list (capped at 6)" of actors, but the implementation appended every
--    actor with no length check. Enforce the cap: keep appending until the
--    list reaches 6 entries; beyond that, continue counting (actorCount)
--    and the title ("X and N others") without growing the list.
--
-- 2. M3: the aggregation block ran OUTSIDE any exception guard. An error
--    inside it (e.g. malformed data) propagated out of the AFTER INSERT
--    trigger and rolled back the user's LIKE entirely. Guard the
--    aggregation with its own EXCEPTION block: on failure, fall through to
--    the normal dispatch path so the notification still goes out
--    un-aggregated and the LIKE is never lost.
--
-- Forward-only and idempotent: safe to re-run.

create or replace function public.dispatch_push_on_notification()
returns trigger
language plpgsql
security definer
set search_path TO 'public', 'extensions'
as $function$
declare
  v_secret text;
  v_url text;
  v_existing text;
  v_actor_count integer;
  v_actors jsonb;
  v_first_name text;
  v_actor_name text;
  v_new_body text;
begin
  -- LIKE aggregation: only when the new row carries a videoId.
  IF NEW."type" = 'LIKE' AND (NEW."data" ? 'videoId') THEN
    BEGIN
      SELECT n."id" INTO v_existing
        FROM public."Notification" n
       WHERE n."userId" = NEW."userId"
         AND n."type" = 'LIKE'
         AND n."isRead" = false
         AND (n."data"->>'videoId') = (NEW."data"->>'videoId')
         AND n."createdAt" > now() - interval '24 hours'
         AND n."id" <> NEW."id"
       ORDER BY n."createdAt" DESC
       LIMIT 1;

      IF FOUND THEN
        -- Existing row: bump the count and append this actor. Seed from the
        -- existing row, including the legacy shape (actorId/actorName without
        -- an actors array) so the original actor is never lost.
        v_actor_count := coalesce((SELECT (n."data"->>'actorCount')::int FROM public."Notification" n WHERE n."id" = v_existing), 1);
        v_actors := (SELECT n."data"->'actors' FROM public."Notification" n WHERE n."id" = v_existing);
        IF v_actors IS NULL AND (SELECT n."data"->>'actorId' FROM public."Notification" n WHERE n."id" = v_existing) IS NOT NULL THEN
          v_actors := jsonb_build_array(
            jsonb_build_object(
              'actorId', (SELECT n."data"->>'actorId' FROM public."Notification" n WHERE n."id" = v_existing),
              'actorName', (SELECT n."data"->>'actorName' FROM public."Notification" n WHERE n."id" = v_existing)
            )
          );
        END IF;
        v_actors := coalesce(v_actors, '[]'::jsonb);
        v_actor_name := coalesce((NEW."data"->>'actorName'), (NEW."data"->>'actorId'));
        -- Dedupe same actor (shouldn't happen: one LIKE per user per video, defensively).
        IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_actors) a WHERE a->>'actorId' = (NEW."data"->>'actorId')) THEN
          -- Cap the stored actor list at 6 entries (documented contract); the
          -- count and title keep growing beyond the cap.
          IF jsonb_array_length(v_actors) < 6 THEN
            v_actors := v_actors || jsonb_build_object('actorId', NEW."data"->>'actorId', 'actorName', v_actor_name);
          END IF;
          v_actor_count := v_actor_count + 1;
        END IF;

        v_first_name := coalesce(v_actors->0->>'actorName', 'Someone');
        IF v_actor_count <= 1 THEN
          v_new_body := v_first_name;
        ELSE
          v_new_body := v_first_name || ' and ' || (v_actor_count - 1)::text || ' others';
        END IF;

        DELETE FROM public."Notification" WHERE "id" = NEW."id";
        UPDATE public."Notification"
           SET "createdAt" = now(),
               "title" = v_new_body || ' liked your video',
               "body" = v_new_body,
               "data" = jsonb_set(
                           jsonb_set(
                             jsonb_set(NEW."data", '{actorCount}', to_jsonb(v_actor_count)),
                             '{actors}', v_actors
                           ),
                           '{actorName}', to_jsonb(v_first_name)
                         )
         WHERE "id" = v_existing;
        RETURN NEW;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Aggregation must never lose the user's LIKE. On any error, fall
      -- through to the standard dispatch path (un-aggregated).
      NULL;
    END;
  END IF;

  INSERT INTO public.push_delivery_queue (notification_id, user_id, channel)
  VALUES (NEW."id", NEW."userId", 'web')
  ON CONFLICT DO NOTHING;

  SELECT value INTO v_secret FROM public.app_setting WHERE key = 'push_dispatch_secret';
  IF v_secret IS NULL THEN
    UPDATE public.push_delivery_queue
    SET attempts = attempts + 1,
        last_error = 'dispatch secret missing',
        next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
        status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
    WHERE notification_id = NEW."id" AND status = 'pending';
    RETURN NEW;
  END IF;

  SELECT value INTO v_url FROM public.app_setting WHERE key = 'edge_send_push_url';
  IF v_url IS NULL THEN
    SELECT 'https://' || split_part(current_setting('request.headers', true)::json->>'host', '.', 1)
           || '.supabase.co/functions/v1/send-push'
    INTO v_url;
    IF v_url IS NULL OR v_url LIKE 'https://.supabase.co%' THEN
      v_url := 'https://zsxlcjgickerzatlzqnj.supabase.co/functions/v1/send-push';
    END IF;
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := v_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      body := jsonb_build_object(
        'notification_id', NEW."id",
        'user_id', NEW."userId",
        'type', NEW."type",
        'title', NEW."title",
        'body', NEW."body",
        'data', COALESCE(NEW."data", '{}'::jsonb)
      ),
      timeout_milliseconds := 8000
    );
  EXCEPTION WHEN OTHERS THEN
    UPDATE public.push_delivery_queue
    SET attempts = attempts + 1,
        last_error = 'dispatch error: ' || left(coalesce(sqlerrm, 'unknown'), 200),
        next_attempt_at = now() + make_interval(mins => least(power(2, least(attempts + 1, 6))::int, 60)),
        status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'pending' END
    WHERE notification_id = NEW."id" AND status = 'pending';
    RETURN NEW;
  END;

  RETURN NEW;
end;
$function$;

revoke all on function public.dispatch_push_on_notification() from public;
revoke all on function public.dispatch_push_on_notification() from anon, authenticated;
grant execute on function public.dispatch_push_on_notification() to service_role;
