import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function env(name) {
  const raw = readFileSync(path.join(root, ".env.local"), "utf8");
  const m = raw.match(new RegExp(`^${name}=(.*)$`, "m"));
  return m ? m[1].trim() : "";
}

const databaseUrl = env("DATABASE_URL");
if (!databaseUrl) {
  console.error("DATABASE_URL missing from .env.local");
  process.exit(1);
}

const MIGRATION = "supabase/migrations/202611290001_hashtag_integrity.sql";
const pool = new pg.Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

async function apply() {
  const sql = readFileSync(path.join(root, MIGRATION), "utf8");
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query("commit");
    console.log(`applied: ${MIGRATION}`);
    return true;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error(`migration failed: ${err.message}`);
    return false;
  } finally {
    client.release();
  }
}

async function verifyTriggers() {
  const { rows } = await pool.query(
    `select c.relname as tbl, t.tgname as trig
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
      where not t.tgisinternal and n.nspname = 'public'
        and t.tgname in ('hashtag_count_guard','hashtag_link_recount_ins',
                         'hashtag_link_recount_del','hashtag_video_recount',
                         'hashtag_creator_privacy_recount')
      order by t.tgname`
  );
  console.log(`recount triggers: ${rows.length}/5`);
  const def = await pool.query(
    `select pg_get_triggerdef(t.oid) as def
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
      where not t.tgisinternal and n.nspname = 'public'
        and t.tgname = 'hashtag_video_recount'`
  );
  const coversAudience = /audience/i.test(def.rows[0]?.def ?? "");
  console.log(`video recount fires on audience changes: ${coversAudience}`);
  return rows.length === 5 && coversAudience;
}

async function verifySignatures() {
  const { rows } = await pool.query(
    `select p.proname, pg_get_function_identity_arguments(p.oid) as args
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('videos_by_hashtag','get_hashtag_detail','get_trending_hashtags',
                          'search_all','get_sitemap_data','assign_tags_to_video',
                          'hashtag_public_video_count','recount_hashtag')
      order by p.proname, args`
  );
  for (const r of rows) console.log(`  ${r.proname}(${r.args})`);
  const byTag = rows.filter((r) => r.proname === "videos_by_hashtag");
  const ok =
    byTag.length === 1 &&
    byTag[0].args === "p_tag text, p_limit integer, p_cursor text, p_sort text";
  console.log(`videos_by_hashtag has exactly one (text-cursor) signature: ${ok}`);
  return ok;
}

async function verifyBackfill() {
  const { rows } = await pool.query(
    `select count(*)::int as mismatched from public."Hashtag" h
      where h."videoCount" is distinct from public.hashtag_public_video_count(h.id)`
  );
  const totals = await pool.query(
    `select count(*)::int as tags, coalesce(sum("videoCount"), 0)::int as counted
       from public."Hashtag"`
  );
  console.log(
    `backfill: ${rows[0].mismatched} mismatched rows; ` +
      `${totals.rows[0].tags} tags / ${totals.rows[0].counted} counted videos`
  );
  return rows[0].mismatched === 0;
}

const BEHAVIOUR_SQL = `
do $verify$
declare
  v_uid  text := 'verify_h_' || floor(extract(epoch from now()))::text;
  v_cat  text;
  v_v1   text := v_uid || '_v1';
  v_v2   text := v_uid || '_v2';
  v_tag  text := 'verifytag' || floor(extract(epoch from now()))::text;
  v_r1   jsonb;
  v_r2   jsonb;
  v_n    int;
begin
  select id into v_cat from public."Category" limit 1;
  if v_cat is null then
    raise exception 'no Category row available for the fixture';
  end if;

  insert into public."User"(id, email, username, "createdAt", "updatedAt")
  values (v_uid, v_uid || '@getnayi.test', v_uid, now(), now());

  insert into public."Video"(id, "creatorId", title, "videoUrl", "categoryId",
                             "createdAt", "updatedAt", status)
  values (v_v1, v_uid, 'verify one', 'https://example.test/1.mp4', v_cat,
          now() - interval '2 minutes', now(), 'PUBLISHED'),
         (v_v2, v_uid, 'verify two', 'https://example.test/2.mp4', v_cat,
          now() - interval '1 minute', now(), 'PUBLISHED');

  -- normalization + dedupe: '#TAG', ' #tag ' collapse to one link
  perform public.assign_tags_to_video(v_v1, array['#' || v_tag, ' #' || upper(v_tag) || ' ']);
  perform public.assign_tags_to_video(v_v2, array[v_tag]);

  select count(*) into v_n
    from public."VideoHashtag" vh
    join public."Hashtag" h on h.id = vh."hashtagId"
   where vh."videoId" = v_v1 and lower(h.tag) = lower(v_tag);
  assert v_n = 1, format('tag shapes must collapse to one link, got %s', v_n);

  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 2, format('videoCount should be 2, got %s', v_n);

  update public."Video" set status = 'PENDING' where id = v_v1;
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 1, format('after unpublish videoCount should be 1, got %s', v_n);
  update public."Video" set status = 'PUBLISHED' where id = v_v1;

  update public."Video" set "deletedAt" = now() where id = v_v2;
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 1, format('soft delete should drop the count to 1, got %s', v_n);
  update public."Video" set "deletedAt" = null where id = v_v2;

  update public."User" set "isPrivateAccount" = true where id = v_uid;
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 0, format('private account should zero the anonymous count, got %s', v_n);
  update public."User" set "isPrivateAccount" = false where id = v_uid;

  update public."User" set "videoVisibility" = 'followers' where id = v_uid;
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 0, format('followers-only should zero the anonymous count, got %s', v_n);
  update public."User" set "videoVisibility" = 'everyone' where id = v_uid;

  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 2, format('restored count should be 2, got %s', v_n);

  -- per-video audience narrows public visibility too (NOT just account-level)
  update public."Video" set "audience" = 'followers' where id = v_v1;
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 1, format('per-video followers should drop the count to 1, got %s', v_n);
  update public."Video" set "audience" = 'everyone' where id = v_v1;
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 2, format('restoring per-video audience should return the count to 2, got %s', v_n);

  -- the guard owns the column: a rogue writer cannot store a bogus value
  update public."Hashtag" set "videoCount" = 999 where lower(tag) = lower(v_tag);
  select "videoCount" into v_n from public."Hashtag" where lower(tag) = lower(v_tag);
  assert v_n = 2, format('guard must restore the derived count, got %s', v_n);

  -- keyset pagination: page 2 must not repeat page 1
  v_r1 := public.videos_by_hashtag(v_tag, 1, null, 'recent');
  assert jsonb_array_length(v_r1 -> 'videos') = 1, 'page 1 should hold 1 video';
  assert v_r1 ->> 'nextCursor' is not null, 'page 1 must emit a cursor';
  v_r2 := public.videos_by_hashtag(v_tag, 1, v_r1 ->> 'nextCursor', 'recent');
  assert jsonb_array_length(v_r2 -> 'videos') = 1, 'page 2 should hold 1 video';
  assert (v_r1 #>> '{videos,0,id}') <> (v_r2 #>> '{videos,0,id}'),
         'page 2 must not repeat page 1';
  assert v_r2 ->> 'nextCursor' is null, 'page 2 of 2 must not emit a cursor';

  -- malformed cursor degrades to page 1 instead of blanking the page
  v_r2 := public.videos_by_hashtag(v_tag, 1, 'not-a-cursor', 'recent');
  assert (v_r2 #>> '{videos,0,id}') = (v_r1 #>> '{videos,0,id}'),
         'malformed cursor must not blank the page';

  -- top sort also paginates without repeating
  v_r1 := public.videos_by_hashtag(v_tag, 1, null, 'top');
  v_r2 := public.videos_by_hashtag(v_tag, 1, v_r1 ->> 'nextCursor', 'top');
  assert (v_r1 #>> '{videos,0,id}') <> (v_r2 #>> '{videos,0,id}'),
         'top sort page 2 must not repeat page 1';

  -- search_all strips a leading '#'
  assert jsonb_array_length(public.search_all('#' || v_tag, 'hashtags') -> 'hashtags') = 1,
         'a #-prefixed query must find the tag';
  assert jsonb_array_length(public.search_all(v_tag, 'hashtags') -> 'hashtags') = 1,
         'a plain query must find the tag';

  -- trending and detail agree with the derived count
  assert (public.get_hashtag_detail(v_tag) ->> 'videoCount')::int = 2, 'detail count should be 2';
  assert (public.get_hashtag_detail(v_tag) -> 'relatedHashtags') is not null, 'detail returns related tags';

  -- sitemap exposes the tag now that it has a visible video
  assert public.get_sitemap_data() -> 'hashtags' @> jsonb_build_array(jsonb_build_object('tag', v_tag)),
         'sitemap must list the tag';

  -- ownership: a different signed-in user cannot retag someone else's video
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid()::text)::text, true);
  begin
    perform public.assign_tags_to_video(v_v1, array['hijack']);
    raise exception 'ownership check did not fire';
  exception when insufficient_privilege then
    null;
  end;
  perform set_config('request.jwt.claims', '', true);

  raise notice 'BEHAVIOUR TEST PASSED';
end;
$verify$;
`;

async function verifyBehaviour() {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(BEHAVIOUR_SQL);
    await client.query("rollback");
    console.log("behaviour test: PASSED (rolled back, no rows left behind)");
    return true;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error(`behaviour test: FAILED -> ${err.message}`);
    return false;
  } finally {
    client.release();
  }
}

try {
  const applied = await apply();
  if (!applied) {
    process.exitCode = 1;
  } else {
    const results = {
      triggers: await verifyTriggers(),
      signatures: await verifySignatures(),
      backfill: await verifyBackfill(),
      behaviour: await verifyBehaviour(),
    };
    const ok = Object.values(results).every(Boolean);
    console.log(`\n${ok ? "ALL CHECKS PASSED" : "SOME CHECKS FAILED"}`);
    if (!ok) {
      console.log(JSON.stringify(results, null, 2));
      process.exitCode = 1;
    }
  }
} finally {
  await pool.end();
}
