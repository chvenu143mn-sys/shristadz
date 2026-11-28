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

const MIGRATION = "supabase/migrations/202611290002_onboarding_interest_tags.sql";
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

async function verifyShape() {
  const col = await pool.query(
    `select data_type, is_nullable from information_schema.columns
      where table_schema = 'public' and table_name = 'User' and column_name = 'interestTags'`
  );
  const trig = await pool.query(
    `select pg_get_triggerdef(t.oid) as def
       from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where not t.tgisinternal and c.relname = 'User'
        and t.tgname = 'user_interest_tags_guard'`
  );
  const ok = col.rowCount === 1 && col.rows[0].data_type === "ARRAY" && trig.rowCount === 1;
  console.log(
    `column: ${col.rowCount === 1 ? `${col.rows[0].data_type} nullable=${col.rows[0].is_nullable}` : "MISSING"}`
  );
  console.log(`trigger: ${trig.rowCount === 1 ? trig.rows[0].def : "MISSING"}`);
  return ok;
}

const BEHAVIOUR_SQL = `
do $verify$
declare
  v_uid  text := 'verify_i_' || floor(extract(epoch from now()))::text;
  v_uid2 text := v_uid || '_ins';
  v_tags text[];
  v_n    int;
begin
  insert into public."User"(id, email, username, "createdAt", "updatedAt")
  values (v_uid, v_uid || '@getnayi.test', v_uid, now(), now());

  -- 1. normalization: marker, padding, case, dedupe, empty, bad charset, too long
  update public."User"
     set "interestTags" = array['#Beauty', ' SKINCARE ', 'beauty', '', '   ', '#a#b',
                               repeat('x', 101), '#Tech']
   where id = v_uid;
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert v_tags = array['beauty', 'skincare', 'tech'],
         format('normalization wrong: %s', v_tags);

  -- 2. caller order is preserved (not sorted alphabetically)
  update public."User" set "interestTags" = array['zebra', 'alpha', 'middle'] where id = v_uid;
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert v_tags = array['zebra', 'alpha', 'middle'], format('order lost: %s', v_tags);

  -- 3. cap is 20, first twenty by input order
  update public."User"
     set "interestTags" = (select array_agg('t' || g) from generate_series(1, 30) g)
   where id = v_uid;
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert cardinality(v_tags) = 20, format('cap wrong: %s', cardinality(v_tags));
  assert v_tags[1] = 't1' and v_tags[20] = 't20', format('cap kept the wrong slice: %s', v_tags);

  -- 4. length bound measured after normalization
  update public."User"
     set "interestTags" = array[repeat('y', 100), repeat('z', 101), '#' || repeat('w', 100)]
   where id = v_uid;
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert cardinality(v_tags) = 2, format('length bound wrong: %s', v_tags);

  -- 5. accented tags survive
  update public."User" set "interestTags" = array['#Café', 'sảnphẩm'] where id = v_uid;
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert v_tags = array['café', 'sảnphẩm'], format('unicode lost: %s', v_tags);

  -- 6. NULL becomes an empty array, never NULL
  update public."User" set "interestTags" = null where id = v_uid;
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert v_tags = '{}'::text[], format('null not normalized: %s', v_tags);

  -- 7. the INSERT path is guarded too
  insert into public."User"(id, email, username, "createdAt", "updatedAt", "interestTags")
  values (v_uid2, v_uid2 || '@getnayi.test', v_uid2, now(), now(), array['#One', ' TWO ']);
  select "interestTags" into v_tags from public."User" where id = v_uid2;
  assert v_tags = array['one', 'two'], format('insert path unguarded: %s', v_tags);

  -- 8. the guard must not disturb neighbouring columns
  update public."User" set "preferredCategories" = array['fashion'], "interestTags" = array['#Home']
   where id = v_uid;
  select cardinality("preferredCategories") into v_n from public."User" where id = v_uid;
  assert v_n = 1, format('preferredCategories clobbered: %s', v_n);
  select "interestTags" into v_tags from public."User" where id = v_uid;
  assert v_tags = array['home'], format('interestTags not applied: %s', v_tags);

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

// The endpoint writes through the CALLER's session (cookie or Bearer), never
// service-role, so the row must be writable by `authenticated` under
// `users_update_own` - and the guard must still normalize that write.
async function verifyRls() {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const uid = (await client.query("select gen_random_uuid()::text as id")).rows[0].id;
    await client.query(
      `insert into public."User"(id, email, username, "createdAt", "updatedAt")
       values ($1, $2, $3, now(), now())`,
      [uid, `${uid}@getnayi.test`, `rls_${uid.slice(0, 8)}`]
    );

    await client.query("set local role authenticated");
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: uid, role: "authenticated" }),
    ]);

    const upd = await client.query(
      `update public."User" set "interestTags" = array['#Rls', ' Rls ', 'two words'] where id = $1`,
      [uid]
    );
    if (upd.rowCount !== 1) throw new Error(`authenticated updated ${upd.rowCount} rows, expected 1`);

    const tags = (await client.query(`select "interestTags" from public."User" where id = $1`, [uid]))
      .rows[0].interestTags;
    if (JSON.stringify(tags) !== JSON.stringify(["rls"])) {
      throw new Error(`RLS write not normalized: ${JSON.stringify(tags)}`);
    }

    // A caller must not be able to touch someone else's row.
    const other = (await client.query("select gen_random_uuid()::text as id")).rows[0].id;
    await client.query("reset role");
    await client.query(
      `insert into public."User"(id, email, username, "createdAt", "updatedAt")
       values ($1, $2, $3, now(), now())`,
      [other, `${other}@getnayi.test`, `rls_${other.slice(0, 8)}`]
    );
    await client.query("set local role authenticated");
    const cross = await client.query(
      `update public."User" set "interestTags" = array['hijack'] where id = $1`,
      [other]
    );
    if (cross.rowCount !== 0) throw new Error(`cross-user write allowed: ${cross.rowCount} rows`);

    await client.query("rollback");
    console.log("rls test: PASSED (own row writable + normalized, cross-user write blocked)");
    return true;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error(`rls test: FAILED -> ${err.message}`);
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
      shape: await verifyShape(),
      behaviour: await verifyBehaviour(),
      rls: await verifyRls(),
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
