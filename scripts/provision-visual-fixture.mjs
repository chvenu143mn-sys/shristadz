#!/usr/bin/env node
/**
 * Provisions the account the /login/mfa visual baseline needs.
 *
 * visual/auth-pages.visual.spec.ts signs in with E2E_MFA_EMAIL/E2E_MFA_PASSWORD
 * and then mints the gn_mfa_pending ticket itself. That only renders the email
 * code form when the account exists AND has the email second factor switched
 * on ("mfaEmailEnabled"), because MfaChallengeClient picks the "Check your
 * email" heading for email-only accounts.
 *
 * Idempotent: an existing account is reused (its password reset to the env
 * value) and its MFA columns are re-asserted. Run it once per Supabase project,
 * and again whenever the fixture account is rotated or deleted.
 *
 *   node scripts/provision-visual-fixture.mjs
 *
 * Reads .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * E2E_MFA_EMAIL, E2E_MFA_PASSWORD.
 */

import { createClient } from "@supabase/supabase-js";
import path from "node:path";

function loadLocalEnv() {
  try {
    process.loadEnvFile(path.join(process.cwd(), ".env.local"));
  } catch {
    /* caller may pass the values through the process env instead */
  }
}

async function findUserIdByEmail(admin, email) {
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    const hit = (data?.users ?? []).find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if ((data?.users ?? []).length < 200) return null;
  }
  return null;
}

async function ensureAuthUser(admin, probe, email, password) {
  // The probe client signs in, which swaps ITS Authorization header to the user
  // JWT. `admin` must never sign in: PostgREST would then run as `authenticated`
  // and the MFA column writes would be rejected.
  const attempt = await probe.auth.signInWithPassword({ email, password });
  if (!attempt.error && attempt.data.session) {
    console.log(`auth user present with the expected password: ${email}`);
    return attempt.data.session.user.id;
  }

  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: "MFA visual fixture" },
  });
  if (!created.error && created.data.user) {
    console.log(`created auth user: ${email}`);
    return created.data.user.id;
  }

  if (!/already/i.test(created.error?.message ?? "")) {
    throw new Error(`createUser failed: ${created.error?.message ?? "unknown error"}`);
  }

  const id = await findUserIdByEmail(admin, email);
  if (!id) throw new Error(`auth user reported as existing but not found: ${email}`);

  const updated = await admin.auth.admin.updateUserById(id, { password, email_confirm: true });
  if (updated.error) throw new Error(`password reset failed: ${updated.error.message}`);
  console.log(`reset password on existing auth user: ${email}`);
  return id;
}

async function main() {
  loadLocalEnv();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.E2E_MFA_EMAIL;
  const password = process.env.E2E_MFA_PASSWORD;

  const missing = Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    E2E_MFA_EMAIL: email,
    E2E_MFA_PASSWORD: password,
  })
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length) {
    console.error(`missing env: ${missing.join(", ")} (set them in .env.local)`);
    process.exit(1);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const probe = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const userId = await ensureAuthUser(admin, probe, email, password);

  // handle_new_user() inserts the public row; give it a moment on a fresh signup.
  let profile = null;
  for (let i = 0; i < 10 && !profile; i++) {
    const { data, error } = await admin
      .from("User")
      .select('id, email, username, "mfaEmailEnabled", "totpEnabled", "accountStatus"')
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error(`User read failed: ${error.message}`);
    profile = data;
    if (!profile) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (!profile) throw new Error("public User row was never created by handle_new_user()");

  // Email second factor ON, authenticator OFF: that is the email-only branch
  // the baseline screenshots ("Check your email" + the resend cooldown row).
  // totpRecoveryCodes is NOT NULL (default '[]'), so it is only cleared when
  // the account actually had TOTP enrolled.
  const patch = { mfaEmailEnabled: true, totpEnabled: false };
  if (profile.totpEnabled) {
    patch.totpSecret = null;
    patch.totpConfirmedAt = null;
  }
  const { error: updateError } = await admin.from("User").update(patch).eq("id", userId);
  if (updateError) throw new Error(`MFA flag update failed: ${updateError.message}`);

  const { data: verified, error: verifyError } = await admin
    .from("User")
    .select('username, "mfaEmailEnabled", "totpEnabled", "accountStatus"')
    .eq("id", userId)
    .maybeSingle();
  if (verifyError) throw new Error(`verification read failed: ${verifyError.message}`);

  console.log(
    [
      `fixture ready: ${email}`,
      `  id=${userId}`,
      `  username=${verified?.username}`,
      `  mfaEmailEnabled=${verified?.mfaEmailEnabled}`,
      `  totpEnabled=${verified?.totpEnabled}`,
      `  accountStatus=${verified?.accountStatus}`,
    ].join("\n")
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
