/*
 * Behavioural validation of the device-registration RPCs.
 *
 * WHY THIS EXISTS
 * Three separate classes of defect in this migration were invisible to every
 * other gate:
 *   1. `digest()` is in the `extensions` schema. With `set search_path to
 *      'public'` the call fails at runtime with 42883 — the DDL validator is
 *      green because a function BODY is never executed when it is created.
 *   2. The deny policy is RESTRICTIVE and applies to `authenticated`, while the
 *      RPCs are granted to `authenticated`. If SECURITY DEFINER did not bypass
 *      RLS, fixing one defect would have broken registration for every user.
 *   3. Ownership must come from `auth.uid()`, never a client-supplied id.
 *
 * The only way to see any of these is to CALL the functions as the role that
 * calls them in production. That is what this does.
 *
 * SAFETY
 * One transaction, always rolled back; every row is created inside it.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const t = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
const url = t.match(/^\s*DATABASE_URL\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

const MIGRATIONS = [
  "supabase/migrations/202610310001_notification_domain_extend.sql",
  "supabase/migrations/202610310002_device_registrations.sql",
  "supabase/migrations/202610310003_delivery_ledger.sql",
  "supabase/migrations/202610310004_provider_config.sql",
  "supabase/migrations/202610310005_push_queue_lease.sql",
];

// `auth.uid()` casts the JWT `sub` claim to uuid, so probe ids must be
// uuid-shaped — a human-readable id fails with "invalid input syntax for uuid".
const USER_A = "00000000-0000-4000-8000-0000000000d1";
const USER_B = "00000000-0000-4000-8000-0000000000d2";

let harnessError = null;
const results = [];
const record = (label, ok, detail) => {
  results.push({ label, ok });
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` (${detail})` : ""}`);
};

// Factor out the boilerplate: assume a role, publish the JWT claims PostgREST
// would, run the callback, then restore.
//
// The savepoint matters. `set local role` is transactional, so rolling back to
// the savepoint restores the previous role. Without it, a rejected statement
// leaves the transaction ABORTED, and the `reset role` in a `finally` block then
// throws 25P02 ("current transaction is aborted") — which SHADOWS the original,
// meaningful error. That is how a correct 42501 refusal gets reported as a
// mysterious 25P02. Restoring transaction health before rethrowing keeps the
// real error.
const asUser = async (role, uid, fn) => {
  await c.query("savepoint as_user");
  await c.query(`set local role ${role}`);
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: uid, role }),
  ]);
  try {
    const out = await fn();
    await c.query("release savepoint as_user");
    await c.query("reset role");
    return out;
  } catch (err) {
    await c.query("rollback to savepoint as_user");
    await c.query("release savepoint as_user");
    throw err;
  }
};

try {
  await c.connect();
  await c.query("begin");
  for (const f of MIGRATIONS) await c.query(readFileSync(resolve(process.cwd(), f), "utf8"));

  const { rows: [frc] } = await c.query(
    `select relrowsecurity as enabled, relforcerowsecurity as force,
            pg_get_userbyid(relowner) as owner
       from pg_class where oid = 'public.device_registrations'::regclass`
  );
  console.log(`\n  device_registrations: rls=${frc.enabled} force=${frc.force} owner=${frc.owner}\n`);
  record(
    "table is NOT force-RLS (so SECURITY DEFINER owner bypass works)",
    frc.force === false,
    `force=${frc.force}`
  );

  for (const u of [USER_A, USER_B]) {
    // Usernames must be UNIQUE; take the last 8 chars of the id, which differ
    // between the two probes (the first 8 are identical zeros).
    await c.query(
      `insert into public."User" (id,email,username,"updatedAt")
       values ($1, $1 || '@example.invalid', 'dev_' || right($1, 8), now())
       on conflict (id) do nothing`,
      [u]
    );
  }

  // ── 1. the RPC resolves its dependencies and inserts (the digest() bug) ──
  const tokenA = "DEVICE-A-TOKEN-abcdefghijklmnop";
  const idA = await asUser("authenticated", USER_A, async () => {
    const { rows: [r] } = await c.query(
      `select public.upsert_device_registration(
         'ANDROID',$1,'install-A','1.0.0','14','Pixel','en-IN','Asia/Kolkata','granted') as id`,
      [tokenA]
    );
    return r.id;
  }).catch((e) => {
    record("upsert_device_registration runs as `authenticated`", false, `${e.code}: ${e.message}`);
    return null;
  });
  if (idA) record("upsert_device_registration runs as `authenticated`", true, `id=${idA}`);

  // ── 2. ownership comes from auth.uid(), not the caller's request ─────────
  const { rows: [rowA] } = await c.query(
    `select user_id, platform, status, token_hash is not null as hashed
       from public.device_registrations where id=$1`,
    [idA]
  );
  record("row is owned by auth.uid()", rowA?.user_id === USER_A, `user_id=${rowA?.user_id}`);
  record("token stored with a sha256 hash", rowA?.hashed === true, `hashed=${rowA?.hashed}`);

  // ── 3. a direct table read is still denied to the same session ──────────
  await asUser("authenticated", USER_A, async () => {
    const { rows } = await c.query("select count(*)::int n from public.device_registrations");
    record("direct SELECT still denied by the RESTRICTIVE policy", rows[0].n === 0, `visible=${rows[0].n}`);
  });
  await asUser("anon", USER_A, async () => {
    const { rows } = await c.query("select count(*)::int n from public.device_registrations");
    record("anon SELECT still denied", rows[0].n === 0, `visible=${rows[0].n}`);
  });

  // ── 4. re-registration is idempotent, not a duplicate ───────────────────
  const idA2 = await asUser("authenticated", USER_A, async () => {
    const { rows: [r] } = await c.query(
      `select public.upsert_device_registration(
         'ANDROID',$1,'install-A','1.0.1','14','Pixel','en-IN','Asia/Kolkata','granted') as id`,
      [tokenA]
    );
    return r.id;
  }).catch(() => null);
  const { rows: [cnt] } = await c.query(
    `select count(*)::int n from public.device_registrations where user_id=$1`,
    [USER_A]
  );
  record(
    "re-registering the same token refreshes one row",
    idA2 !== null && idA2 === idA && cnt.n === 1,
    idA2 === null ? "re-registration raised (see the upsert check above)" : `id same=${idA2 === idA}, rows=${cnt.n}`
  );

  // ── 5. a different user cannot revoke another user's device ─────────────
  // revoke_device_registration is scoped by auth.uid(), so USER_B revoking
  // USER_A's token must be a no-op.
  let crossRevokeErr = null;
  try {
    await asUser("authenticated", USER_B, async () => {
      await c.query(`select public.revoke_device_registration($1)`, [tokenA]);
    });
  } catch (err) {
    crossRevokeErr = err;
  }
  const { rows: [afterB] } = await c.query(
    `select status, revoked_at from public.device_registrations where id=$1`,
    [idA]
  );
  record(
    "a different user CANNOT revoke someone else's device",
    !crossRevokeErr && afterB?.status === "active" && afterB?.revoked_at === null,
    crossRevokeErr
      ? `revoke raised ${crossRevokeErr.code}: ${crossRevokeErr.message}`
      : `status=${afterB?.status} revoked_at=${afterB?.revoked_at}`
  );

  // ── 6. the owner CAN revoke, and the token is blanked ───────────────────
  // The revoke is wrapped so a failure is reported as THIS assertion failing,
  // naming the constraint or error — rather than aborting the whole harness and
  // reporting INCONCLUSIVE. A CHECK violation here is a real finding about the
  // revoke path, not a broken test.
  let revokeErr = null;
  try {
    await asUser("authenticated", USER_A, async () => {
      await c.query(`select public.revoke_device_registration($1)`, [tokenA]);
    });
  } catch (err) {
    revokeErr = err;
  }
  const { rows: [afterA] } = await c.query(
    `select status, revoked_at is not null as revoked, token from public.device_registrations where id=$1`,
    [idA]
  );
  record(
    "the owner CAN revoke, and the raw token is blanked",
    !revokeErr && afterA?.status === "revoked" && afterA?.revoked === true && afterA?.token === "",
    revokeErr
      ? `revoke raised ${revokeErr.code}: ${revokeErr.message}`
      : `status=${afterA?.status} token='${afterA?.token}'`
  );

  // ── 7. revoke_all_device_registrations is owner-scoped ──────────────────
  // Guarded: under mutation A (the digest() bug) this upsert is what aborts the
  // transaction, which would mask the attributed failures above with an
  // INCONCLUSIVE verdict.
  let bRegisterErr = null;
  try {
    await asUser("authenticated", USER_B, async () => {
      await c.query(
        `select public.upsert_device_registration(
           'IOS','DEVICE-B-TOKEN-abcdefghijklmnop',null,null,null,null,null,null,'granted')`
      );
    });
  } catch (err) {
    bRegisterErr = err;
  }
  let revokeAllErr = null;
  try {
    await asUser("authenticated", USER_A, async () => {
      await c.query(`select public.revoke_all_device_registrations()`);
    });
  } catch (err) {
    revokeAllErr = err;
  }
  const { rows: [bAfter] } = await c.query(
    `select status from public.device_registrations where user_id=$1`,
    [USER_B]
  );
  const { rows: [aAfter] } = await c.query(
    `select status from public.device_registrations where user_id=$1`,
    [USER_A]
  );
  record(
    "revoke_all revokes A's devices and does NOT touch B's",
    !revokeAllErr && aAfter?.status === "revoked" && bAfter?.status === "active",
    revokeAllErr
      ? `revoke_all raised ${revokeAllErr.code}: ${revokeAllErr.message}`
      : `A=${aAfter?.status} B=${bAfter?.status}`
  );

  // ── 8. service_role-only RPCs are not callable by authenticated ─────────
  await c.query("savepoint svc");
  try {
    await asUser("authenticated", USER_A, async () => {
      await c.query(`select public.get_user_device_registrations($1)`, [USER_A]);
    });
    record("get_user_device_registrations is NOT callable by `authenticated`", false, "call SUCCEEDED");
  } catch (err) {
    record(
      "get_user_device_registrations is NOT callable by `authenticated`",
      err.code === "42501",
      `${err.code}: ${err.message}`
    );
    await c.query("rollback to savepoint svc");
  }

  // ── 9. provider read: get_user_device_registrations ─────────────────────
  // service_role-only, and the function the sender calls to decide who receives
  // a native push. Its WHERE clause is a security boundary, so assert the SHAPE
  // of what it returns - not merely that the body runs.
  //
  // A's device was revoked in step 7, so this registers a fresh one. That also
  // proves re-registration after revocation works, which is what a returned app
  // does, and it gives the read something active to find alongside the revoked
  // row it must NOT return.
  await asUser("authenticated", USER_A, async () => {
    await c.query(
      `select public.upsert_device_registration(
         'ANDROID','PROVIDER-READ-TOKEN-abcdefgh',null,null,null,null,null,null,'granted')`
    );
  });

  const { rows: aRows } = await c.query(
    `select id, status from public.device_registrations where user_id=$1`,
    [USER_A]
  );
  const revokedId = aRows.find((d) => d.status === "revoked")?.id ?? null;
  const activeId = aRows.find((d) => d.status === "active")?.id ?? null;

  let providerReadErr = null;
  let aReturned = [];
  try {
    aReturned = await asUser("service_role", USER_A, async () =>
      (await c.query(`select * from public.get_user_device_registrations($1)`, [USER_A])).rows
    );
  } catch (err) {
    providerReadErr = err;
  }

  record(
    "provider read returns A's ACTIVE devices",
    !providerReadErr &&
      aReturned.length >= 1 &&
      aReturned.some((d) => d.id === activeId),
    providerReadErr
      ? `read raised ${providerReadErr.code}: ${providerReadErr.message}`
      : `rows=${aReturned.length} includes_active=${aReturned.some((d) => d.id === activeId)}`
  );
  record(
    "provider read NEVER returns a revoked or blanked device",
    !providerReadErr &&
      aReturned.every((d) => d.status === "active" && d.revoked_at === null && d.token !== "") &&
      !aReturned.some((d) => d.id === revokedId),
    `all_active=${aReturned.every((d) => d.status === "active")} ` +
      `all_token_present=${aReturned.every((d) => d.token !== "")} ` +
      `contains_revoked=${aReturned.some((d) => d.id === revokedId)}`
  );
  record(
    "provider read is scoped to the requested user",
    !providerReadErr && aReturned.every((d) => d.user_id === USER_A),
    `foreign=${aReturned.filter((d) => d.user_id !== USER_A).length}`
  );

  // ── 10. provider write: mark_device_registration_expired ────────────────
  // Called by the sender when FCM reports a token permanently gone (404/410).
  // It must revoke AND blank the token, while RETAINING token_hash - the hash is
  // the row's identity, and dropping it would let the same dead token be
  // re-registered as a new row instead of colliding with this one.
  const activeHash = (
    await c.query(
      `select token_hash from public.device_registrations where id=$1`,
      [activeId]
    )
  ).rows[0].token_hash;

  let expireErr = null;
  try {
    await asUser("service_role", USER_A, async () => {
      await c.query(`select public.mark_device_registration_expired($1)`, [activeHash]);
    });
  } catch (err) {
    expireErr = err;
  }
  const { rows: [gone] } = await c.query(
    `select status, revoked_at, token, token_hash, last_provider_error
       from public.device_registrations where id=$1`,
    [activeId]
  );
  record(
    "mark_expired revokes the device and blanks its token",
    !expireErr &&
      gone?.status === "revoked" &&
      gone?.revoked_at !== null &&
      gone?.token === "" &&
      gone?.last_provider_error === "provider_gone",
    expireErr
      ? `raised ${expireErr.code}: ${expireErr.message}`
      : `status=${gone?.status} token='${gone?.token}' err=${gone?.last_provider_error}`
  );
  record(
    "mark_expired RETAINS token_hash (identity survives, secret does not)",
    gone?.token_hash === activeHash,
    `hash_retained=${gone?.token_hash === activeHash}`
  );

  // Idempotence: a second report for the same dead token is a no-op, not an
  // error - the provider can report the same token gone on every retry.
  let secondExpireErr = null;
  try {
    await asUser("service_role", USER_A, async () => {
      await c.query(`select public.mark_device_registration_expired($1)`, [activeHash]);
    });
  } catch (err) {
    secondExpireErr = err;
  }
  record(
    "mark_expired is idempotent (second report is a no-op)",
    !secondExpireErr,
    secondExpireErr ? `raised ${secondExpireErr.code}: ${secondExpireErr.message}` : "no error"
  );

  // And the read must now stop offering it.
  const afterExpire = await asUser("service_role", USER_A, async () =>
    (await c.query(`select id from public.get_user_device_registrations($1)`, [USER_A])).rows
  );
  record(
    "after mark_expired, the provider read no longer offers the device",
    !afterExpire.some((d) => d.id === activeId),
    `rows=${afterExpire.length} still_offered=${afterExpire.some((d) => d.id === activeId)}`
  );

  // ── 11. mark_device_registration_expired is service_role-only ───────────
  // An authenticated user must not be able to revoke an arbitrary device by
  // hash: that would let any signed-in account knock out another's registration
  // if it ever learned a hash.
  await c.query("savepoint svc2");
  try {
    await asUser("authenticated", USER_A, async () => {
      await c.query(`select public.mark_device_registration_expired($1)`, [activeHash]);
    });
    record("mark_device_registration_expired is NOT callable by `authenticated`", false, "call SUCCEEDED");
  } catch (err) {
    record(
      "mark_device_registration_expired is NOT callable by `authenticated`",
      err.code === "42501",
      `${err.code}: ${err.message}`
    );
    await c.query("rollback to savepoint svc2");
  }

  await c.query("rollback");
  console.log("\n[device-rpc] rolled back; database unchanged");
} catch (err) {
  harnessError = err;
  console.error("[device-rpc] ERROR:", err.message);
  try { await c.query("rollback"); } catch {}
} finally {
  try { await c.end(); } catch {}
}

if (harnessError) {
  console.log(`\nINCONCLUSIVE — harness error: ${harnessError.message}`);
  process.exit(1);
}
const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? "\nALL CHECKS HELD" : `\n${failed} CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);
