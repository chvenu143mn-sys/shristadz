/**
 * Real-browser click-through of the admin Rate Limits console.
 *
 * The component suite (`page.test.tsx`) proves the console's logic with `fetch`
 * mocked; this script proves the same interactions survive the real stack:
 * Next dev + the admin proxy gate + a real Supabase session + the real
 * `/api/admin-rate-limits` route + the production policy tables.
 *
 * It targets the local admin dev server on :3001 (the only one that can run:
 * Next dev locks per directory, so a second server on :3002 refuses to boot).
 *
 * Safety:
 *   - The edited policy is `main / health / GET`, whose default is 60/min.
 *     The override written here is 120/min, i.e. LOOSER than the default, so
 *     even during the few seconds it is live no caller can be newly blocked.
 *   - The override is deleted in `finally` and the deletion is verified
 *     against the database before the process exits.
 *   - Nothing is printed that contains ADMIN_ACCESS_KEY or the session token.
 *
 * Usage: node scripts/verify-rl-console-ui.mjs
 */
import { chromium } from "@playwright/test";
import { createChunks } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, readFileSync } from "node:fs";

const raw = readFileSync("apps/admin/.env.local", "utf8").replace(/^\uFEFF/, "");
const get = (k) => {
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(k + "="));
  return line ? line.slice(k.length + 1).trim() : undefined;
};

const SUPABASE_URL = get("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = get("SUPABASE_SERVICE_ROLE_KEY");
const ANON_KEY = get("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const GATE_KEY = get("ADMIN_ACCESS_KEY");
const ADMIN_EMAIL = "cvenu222@gmail.com";

const BASE = "http://localhost:3001";
const PROJECT_REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SESSION_COOKIE = `sb-${PROJECT_REF}-auth-token`;
const GATE_COOKIE = "gn_admin_gate";

// The gate ticket is bound to sha256(user-agent). Mint it with the exact string
// the browser will send, or the proxy rejects the cookie.
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

const TEST_APP = "main";
const TEST_ROUTE = "health";
const TEST_METHOD = "GET";
const DEFAULT_LIMIT = 60;
const TEST_LIMIT = 120; // looser than the default by design (see header)
const SHOT_DIR = "reports/rate-limits";

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

let passed = 0;
let failed = 0;
const failNotes = [];

function assert(label, condition, detail = "") {
  if (condition) {
    console.log(`  PASS  ${label}`);
    passed++;
  } else {
    console.log(`  FAIL  ${label}${detail ? ` -- ${detail}` : ""}`);
    failed++;
    failNotes.push(`${label}${detail ? ` (${detail})` : ""}`);
  }
}

function note(label, value) {
  console.log(`  ....  ${label}: ${value}`);
}

function sessionCookieValue(session) {
  return "base64-" + Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
}

async function mintSession() {
  const adminCli = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: link, error: linkErr } = await adminCli.auth.admin.generateLink({
    type: "magiclink",
    email: ADMIN_EMAIL,
  });
  if (linkErr) throw new Error(`generateLink: ${linkErr.message}`);
  const props = link?.properties;
  if (!props?.email_otp) throw new Error("generateLink: no email_otp");

  const anonCli = createClient(SUPABASE_URL, ANON_KEY);
  const { data: verified, error: verifyErr } = await anonCli.auth.verifyOtp({
    type: "magiclink",
    email: ADMIN_EMAIL,
    token: props.email_otp,
  });
  if (verifyErr || !verified?.session) {
    throw new Error(`verifyOtp: ${verifyErr?.message ?? "no session"}`);
  }
  return verified.session;
}

/** POST /gate -> GET /gate?token=..., both with the browser's UA. */
async function unlockGate() {
  const res = await fetch(`${BASE}/gate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${GATE_KEY}`, "User-Agent": UA },
    redirect: "manual",
  });
  const location = res.headers.get("location") || "";
  const tokenMatch = location.match(/token=([^&]+)/);
  if (!tokenMatch) {
    throw new Error(`gate unlock: no token (status=${res.status})`);
  }
  const gateRes = await fetch(`${BASE}/gate?token=${tokenMatch[1]}`, {
    headers: { "User-Agent": UA },
    redirect: "manual",
  });
  const setCookie = gateRes.headers.get("set-cookie") || "";
  const cookieMatch = setCookie.match(/gn_admin_gate=([^;]+)/);
  if (!cookieMatch) throw new Error(`gate cookie not set (status=${gateRes.status})`);
  return cookieMatch[1];
}

async function apiDelete(cookie) {
  // The gate ticket is bound to sha256(user-agent); a request from Node's
  // default UA is treated as un-gated and the panel answers 404.
  const res = await fetch(
    `${BASE}/api/admin-rate-limits?app=${TEST_APP}&routeKey=${TEST_ROUTE}&method=${TEST_METHOD}`,
    { method: "DELETE", headers: { Cookie: cookie, "User-Agent": UA }, redirect: "manual" }
  );
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function dbRows() {
  const { data, error } = await supabase
    .from("main_rate_limit_policies")
    .select("*")
    .eq("route_key", TEST_ROUTE)
    .eq("method", TEST_METHOD);
  if (error) throw new Error(`db read: ${error.message}`);
  return data ?? [];
}

/** Trimmed textContent of the first div starting with "Registry coverage:". */
function coverageText() {
  const el = Array.from(document.querySelectorAll("div")).find((d) =>
    (d.textContent ?? "").trim().startsWith("Registry coverage:")
  );
  return el ? (el.textContent ?? "").trim() : null;
}

/** The effective-policy preview line inside the open editor. */
function previewText() {
  const re = /^\d+ req \/ \d+s · scope [a-z]+ · (DB override|hardcoded default)$/;
  const el = Array.from(document.querySelectorAll("div")).find((d) =>
    re.test((d.textContent ?? "").trim())
  );
  return el ? (el.textContent ?? "").trim() : null;
}

function tableRows() {
  return Array.from(document.querySelectorAll("table tbody tr")).map((tr) =>
    Array.from(tr.children).map((td) => (td.textContent ?? "").trim())
  );
}

/**
 * Change a filter and wait for the API response that change triggers.
 *
 * Waiting on the response (not on a row count) removes the race that produced
 * this script's first failure: a filter change is a fetch, and a previous fetch
 * can still be in flight, so a count-based wait can observe the *previous* app's
 * rows and pass. Binding to the response means the caller's next `waitForFunction`
 * is evaluating a DOM that has already been painted with the new payload.
 *
 * `match` is a predicate over the request URL, so a caller can require e.g.
 * "app=admin" or "has app=main and no method=" (the params are omitted entirely
 * when a filter is "all").
 */
async function changeFilter(page, label, value, match) {
  const response = page.waitForResponse(
    (r) => r.url().includes("/api/admin-rate-limits") && r.request().method() === "GET" && match(r.url()),
    { timeout: 60000 }
  );
  await page.getByLabel(label).selectOption(value);
  await response;
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true });

  console.log("\n== admin rate-limit console click-through ==");
  note("target", BASE);

  const session = await mintSession();
  const gateValue = await unlockGate();
  const sessionValue = sessionCookieValue(session);
  const chunks = createChunks(SESSION_COOKIE, sessionValue);
  note("session cookie", `${SESSION_COOKIE} in ${chunks.length} chunk(s)`);
  note("gate ticket", "minted (UA-bound)");

  const cookies = [
    { name: GATE_COOKIE, value: gateValue, url: BASE, httpOnly: true, sameSite: "Lax" },
    ...chunks.map((c) => ({
      name: c.name,
      value: c.value,
      url: BASE,
      httpOnly: true,
      sameSite: "Lax",
    })),
  ];
  const cleanupCookie = `${GATE_COOKIE}=${gateValue}; ${SESSION_COOKIE}=${sessionValue}`;

  const browser = await chromium.launch({ headless: true });
  let page;
  try {
    const context = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 1000 } });
    await context.addCookies(cookies);
    page = await context.newPage();
    page.setDefaultTimeout(90000);

    const apiRequests = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/admin-rate-limits")) apiRequests.push(r.url());
    });
    page.on("pageerror", (e) => note("pageerror", e.message));

    // ---------------------------------------------------------------- check 1
    await page.goto(`${BASE}/security/rate-limits`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () =>
        location.pathname !== "/security/rate-limits" ||
        document.querySelector("table") !== null ||
        (document.body.textContent || "").includes("Failed to load policies"),
      null,
      { timeout: 90000 }
    );

    const landedOn = new URL(page.url()).pathname;
    assert("check 1: console page loads with a real admin session", landedOn === "/security/rate-limits", `landed on ${landedOn}`);
    const heading = await page.getByRole("heading", { name: "Rate Limits" }).count();
    assert("check 1b: 'Rate Limits' heading rendered", heading === 1);

    // DataTable renders an empty <table> immediately, so waiting for "table" only
    // proves the shell loaded, not that the fetch resolved. Wait for the registry
    // coverage line instead — it only appears after GET /api/admin-rate-limits
    // returns a `registry` payload. (waitForFunction polls the DOM, so an
    // already-completed fetch is not missed, unlike a waitForResponse registered
    // after `goto`.)
    await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll("div")).some((d) =>
          (d.textContent ?? "").trim().startsWith("Registry coverage:")
        ),
      null,
      { timeout: 90000 }
    );

    const coverage = await page.evaluate(coverageText);
    note("registry coverage", coverage ? coverage.replace(/\s+/g, " ").slice(0, 140) : "(missing)");
    assert(
      "check 1c: registry coverage shows both namespaces (98/118 · 62/99)",
      !!coverage &&
        ["98", "118", "62", "99", "main-app", "admin"].every((t) => coverage.includes(t)),
      coverage ?? "coverage block missing"
    );
    await page.screenshot({ path: `${SHOT_DIR}/console-01-loaded.png`, fullPage: true });

    // ---------------------------------------------------------------- check 2
    apiRequests.length = 0;
    await changeFilter(page, "Application filter", "main", (url) => url.includes("app=main") && !url.includes("method="));

    await page.waitForFunction(
      () => {
        const rows = Array.from(document.querySelectorAll("table tbody tr"));
        // Skip the empty-table sentinel row
        const real = rows.filter((tr) => tr.children[1]);
        return real.length > 0 && real.every((tr) => (tr.children[0]?.textContent ?? "").trim() === "main");
      },
      null,
      { timeout: 60000 }
    );
    const appRows = await page.evaluate(tableRows).then((rs) => rs.filter((r) => r[1]));
    assert(
      "check 2: app filter narrows the table to main-app rows",
      appRows.length > 0 && appRows.every((r) => r[0] === "main"),
      `${appRows.length} rows, first=${JSON.stringify(appRows[0]?.[0])}`
    );
    assert(
      "check 2b: app filter is sent to the API as app=main",
      apiRequests.some((u) => u.includes("app=main")),
      apiRequests.join(" | ")
    );

    // ---------------------------------------------------------------- check 3
    apiRequests.length = 0;
    await changeFilter(page, "Method filter", "DELETE", (url) => url.includes("method=DELETE"));

    await page.waitForFunction(
      () => {
        const rows = Array.from(document.querySelectorAll("table tbody tr"));
        const real = rows.filter((tr) => tr.children[1]);
        return real.length > 0 && real.every((tr) => (tr.children[3]?.textContent ?? "").trim() === "DELETE");
      },
      null,
      { timeout: 60000 }
    );
    const deleteRows = await page.evaluate(tableRows).then((rs) => rs.filter((r) => r[1]));
    assert(
      "check 3: method filter narrows the table to DELETE rows",
      deleteRows.length > 0 && deleteRows.every((r) => r[3] === "DELETE"),
      `${deleteRows.length} rows`
    );
    assert(
      "check 3b: method filter is sent to the API as method=DELETE",
      apiRequests.some((u) => u.includes("method=DELETE")),
      apiRequests.join(" | ")
    );

    // --------------------------------------------------------------- check 3c
    await changeFilter(page, "Method filter", "all", (url) => !url.includes("method="));
    await changeFilter(page, "Application filter", "admin", (url) => url.includes("app=admin") && !url.includes("method="));

    // The registry's `/api/webhooks` detail route (routeKey `webhooks`) carries
    // GET + PATCH defaults, so it renders two rows. Searching "webhooks" must
    // match that routeKey, i.e. two rows with the same routeKey and different
    // methods. (The main-app `/api/webhooks/bunny` and `/api/webhooks/razorpay`
    // are POST-only and route-key to `webhooks-bunny`/`webhooks-razorpay`, so a
    // stale main-app render of those is what tripped the original count-based
    // wait.)
    await page.getByPlaceholder("Search routes...").fill("webhooks");
    await page.waitForFunction(
      () => {
        const rows = Array.from(document.querySelectorAll("table tbody tr")).filter((tr) => tr.children[1]);
        return rows.length === 2 && rows.every((tr) => (tr.children[1]?.textContent ?? "").trim() === "webhooks");
      },
      null,
      { timeout: 60000 }
    );
    const multi = await page.evaluate(tableRows).then((rs) => rs.filter((r) => r[1]));
    assert(
      "check 3c: a multi-method route renders one row per method (GET + PATCH)",
      multi.length === 2 && multi.map((r) => r[3]).sort().join(",") === "GET,PATCH",
      JSON.stringify(multi.map((r) => r[3]))
    );

    // ---------------------------------------------------------------- check 4
    await changeFilter(page, "Application filter", "main", (url) => url.includes("app=main") && !url.includes("method="));
    await page.getByPlaceholder("Search routes...").fill(TEST_ROUTE);
    await page.waitForFunction(
      (key) => {
        const rows = Array.from(document.querySelectorAll("table tbody tr")).filter((tr) => tr.children[1]);
        return rows.length === 1 && (rows[0].children[1]?.textContent ?? "").trim() === key;
      },
      TEST_ROUTE,
      { timeout: 60000 }
    );

    // Scope the click to the health/GET row: relying on getByTitle alone trips
    // strict mode the moment any other row is present.
    await page
      .locator("table tbody tr", { has: page.locator(`td:has-text("${TEST_ROUTE}")`) })
      .getByTitle("Edit policy")
      .click();
    await page.getByRole("dialog").waitFor();
    const dialog = page.getByRole("dialog");
    const preview0 = await page.evaluate(previewText);
    assert(
      "check 4: editor previews the hardcoded default as a DB override",
      preview0 === `${DEFAULT_LIMIT} req / 60s · scope ip · DB override`,
      String(preview0)
    );
    const hardcodedLine = await dialog.getByText(/Hardcoded default:/).first().textContent();
    assert(
      "check 4b: editor shows the hardcoded default line",
      (hardcodedLine ?? "").includes(`Hardcoded default: ${DEFAULT_LIMIT} req / 60s · scope ip`),
      String(hardcodedLine)
    );
    await page.screenshot({ path: `${SHOT_DIR}/console-02-editor.png`, fullPage: true });

    // --------------------------------------------------------------- check 4c
    await dialog.getByLabel(/Request limit/).fill("45");
    const preview45 = await page.evaluate(previewText);
    assert(
      "check 4c: preview reflects an edited limit immediately",
      preview45 === "45 req / 60s · scope ip · DB override",
      String(preview45)
    );

    // --------------------------------------------------------------- check 4d
    await dialog.getByLabel(/Enable custom override/).uncheck();
    const previewOff = await page.evaluate(previewText);
    assert(
      "check 4d: switching the override off previews the hardcoded default",
      previewOff === `${DEFAULT_LIMIT} req / 60s · scope ip · hardcoded default`,
      String(previewOff)
    );
    await dialog.getByLabel(/Enable custom override/).check();

    // ---------------------------------------------------------------- check 5
    await dialog.getByLabel(/Request limit/).fill(String(TEST_LIMIT));
    await dialog.getByPlaceholder("Why this limit was chosen...").fill("console UI verification (temporary)");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();

    await page.waitForFunction(
      (limit) => {
        const rows = Array.from(document.querySelectorAll("table tbody tr"));
        const row = rows.find((tr) => (tr.children[1]?.textContent ?? "").trim() === "health");
        if (!row) return false;
        const source = (row.children[7]?.textContent ?? "").trim();
        const effective = (row.children[5]?.textContent ?? "").trim();
        return source.includes("DB Override") && effective.includes(`${limit} req / 60s`);
      },
      TEST_LIMIT,
      { timeout: 60000 }
    );
    const savedRows = await page.evaluate(tableRows);
    assert(
      "check 5: Save persists and the row reloads as DB Override with the new limit",
      savedRows.some((r) => r[1] === "health" && r[7].includes("DB Override") && r[5].includes(`${TEST_LIMIT} req / 60s`)),
      JSON.stringify(savedRows.find((r) => r[1] === "health"))
    );

    const rowsAfterSave = await dbRows();
    assert(
      "check 5b: the override is a real row in main_rate_limit_policies",
      rowsAfterSave.length === 1 &&
        rowsAfterSave[0].enabled === true &&
        rowsAfterSave[0].limit_count === TEST_LIMIT &&
        rowsAfterSave[0].window_seconds === 60 &&
        rowsAfterSave[0].scope === "ip",
      JSON.stringify(rowsAfterSave)
    );
    await page.screenshot({ path: `${SHOT_DIR}/console-03-saved.png`, fullPage: true });

    // ---------------------------------------------------------------- check 6
    const healthRow = page.locator("table tbody tr", {
      has: page.locator(`td:has-text("${TEST_ROUTE}")`),
    });
    page.once("dialog", (d) => d.accept());
    await healthRow.getByTitle("Reset to hardcoded default").click();
    await page.waitForFunction(
      (limit) => {
        const rows = Array.from(document.querySelectorAll("table tbody tr"));
        const row = rows.find((tr) => (tr.children[1]?.textContent ?? "").trim() === "health");
        if (!row) return false;
        const source = (row.children[7]?.textContent ?? "").trim();
        const effective = (row.children[5]?.textContent ?? "").trim();
        return source === "Default" && effective.includes(`${limit} req / 60s`) && effective.includes("hardcoded default");
      },
      DEFAULT_LIMIT,
      { timeout: 60000 }
    );
    const resetRows = await page.evaluate(tableRows);
    assert(
      "check 6: Reset deletes the override and the row returns to the hardcoded default",
      resetRows.some((r) => r[1] === "health" && r[7] === "Default" && r[5].includes("60 req / 60s")),
      JSON.stringify(resetRows.find((r) => r[1] === "health"))
    );
    assert("check 6b: the reset button disappears once the override is gone", (await page.getByTitle("Reset to hardcoded default").count()) === 0);
    assert("check 6c: the override row is gone from the database", (await dbRows()).length === 0);

    // ---------------------------------------------------------------- check 7
    apiRequests.length = 0;
    await changeFilter(page, "Source filter", "orphaned", (url) => url.includes("status=orphaned"));
    await page.waitForFunction(
      () => (document.body.textContent || "").includes("No rate limit policies found"),
      null,
      { timeout: 60000 }
    );
    assert(
      "check 7: source filter is sent to the API as status=orphaned",
      apiRequests.some((u) => u.includes("status=orphaned")),
      apiRequests.join(" | ")
    );
    assert(
      "check 7b: no orphaned rows exist, so the empty state is shown",
      (await page.getByText("No rate limit policies found").count()) === 1
    );
    await page.screenshot({ path: `${SHOT_DIR}/console-04-orphaned-empty.png`, fullPage: true });
  } finally {
    await browser.close().catch(() => {});

    // Cleanup + proof. The DELETE goes through the real API with the real
    // session, so a broken delete path cannot hide behind a direct DB delete.
    try {
      const del = await apiDelete(cleanupCookie);
      note("cleanup DELETE", `status=${del.status}`);
      const remaining = await dbRows();
      assert(
        "cleanup: no test override remains in main_rate_limit_policies",
        remaining.length === 0,
        JSON.stringify(remaining)
      );
    } catch (e) {
      assert("cleanup: delete + verify", false, e instanceof Error ? e.message : String(e));
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log("failures:");
    for (const f of failNotes) console.log(`  - ${f}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(`\nfatal: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
  process.exit(1);
});
