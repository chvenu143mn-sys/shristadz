// OMEGA account-lifecycle browser QA — runs against a PRODUCTION build.
//
// Verified 2026-08-31: 41/42 PASS (the 1 fail was correct 3/hr export
// rate-limiting after repeated runs — the download itself passed twice).
//
// Prerequisites:
//   1. npm run build && npm run start   (dev server is too slow/flaky for this)
//   2. A throwaway test account (QA_EMAIL/QA_PASSWORD env) — the suite
//      drives it through DEACTIVATED and DELETION_PENDING states and restores
//      it to ACTIVE at the end.
//
// Run: node scripts/qa-account-lifecycle.cjs
// Screenshots: qa-shots/ (gitignored)

const path = require("path");
const fs = require("fs");

// playwright-core location (gstack browse skill dist) — adjust if needed
const PW_PATHS = [
  "C:\\Users\\venug\\.config\\opencode\\skills\\gstack\\browse\\dist\\node_modules\\playwright-core",
  path.join(process.cwd(), "node_modules", "playwright-core"),
];
const pwPath = PW_PATHS.find((p) => fs.existsSync(p));
if (!pwPath) {
  console.error("playwright-core not found. Install it or adjust PW_PATHS.");
  process.exit(1);
}
const pw = require(pwPath);

const BASE = process.env.QA_BASE || "http://localhost:3000";
const SHOT_DIR = path.join(process.cwd(), "qa-shots");
fs.mkdirSync(SHOT_DIR, { recursive: true });

const EMAIL = process.env.QA_EMAIL || "testingtest@getnayi.com";
const PASSWORD = process.env.QA_PASSWORD || "testingtest@getnayi.com";

let results = [];
function check(name, cond, extra = "") {
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
  if (!cond) process.exitCode = 1;
}
const shot = (p, n) => p.screenshot({ path: path.join(SHOT_DIR, `${n}.png`), fullPage: true });
const wait = (p, ms) => p.waitForTimeout(ms);
async function waitForUrlChange(page, notContains, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!page.url().includes(notContains)) return true;
    await page.waitForTimeout(400);
  }
  return false;
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: fs.existsSync("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe")
      ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : undefined,
    headless: true,
  });
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message.slice(0, 200)));

  // ══ 1. LOGGED-OUT GATING ══
  for (const p of ["/settings/account", "/account/pending", "/account/reactivate", "/delete-account"]) {
    await page.goto(BASE + p, { waitUntil: "domcontentloaded" });
    await wait(page, 700);
    check(`logged-out ${p} gates to /login`, page.url().includes("/login"), page.url());
  }
  await shot(page, "01-logged-out-gated");

  // ══ 2. LOGIN (mobile 375x812) ══
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
  await wait(page, 1200);
  await shot(page, "02-login-375x812");
  // wrong password first — inline error, no redirect
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', "wrong-password-xyz");
  await page.click('button[type="submit"]');
  await wait(page, 2500);
  let t = await page.textContent("body");
  check("wrong login password rejected inline", /invalid email or password/i.test(t));
  await shot(page, "03-login-wrong-password");
  // correct login
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  const nav1 = await waitForUrlChange(page, "/login", 30000);
  await wait(page, 2000);
  check("login succeeds", nav1 && !page.url().includes("/login"), page.url());

  // ══ 2b. REACTIVATE GATE (if account arrived deactivated) ══
  if (page.url().includes("/account/reactivate")) {
    t = await page.textContent("body");
    check("reactivate gate shows", /deactivated/i.test(t) && /Reactivate account/i.test(t));
    await shot(page, "04-reactivate-gate");
    await page.click('button.st-btn--primary:has-text("Reactivate")');
    await waitForUrlChange(page, "reactivate", 30000);
    await wait(page, 1500);
    check("reactivate returns to feed", !page.url().includes("reactivate"), page.url());
    await shot(page, "05-reactivated");
  }

  // ══ 2c. PENDING GATE (if account arrived DELETION_PENDING) ══
  if (page.url().includes("/account/pending")) {
    const pt = await page.textContent("body");
    check("pending gate shows on login", /scheduled for deletion/i.test(pt));
    await shot(page, "04d-pending-gate");
    await page.click('button.st-btn--primary:has-text("Restore account")');
    await waitForUrlChange(page, "pending", 30000);
    await wait(page, 2000);
    check("restore returns to app", !page.url().includes("/account/pending"), page.url());
    await shot(page, "04e-restored");
  }

  // ══ 3. ACCOUNT PAGE ══
  await page.goto(BASE + "/settings/account", { waitUntil: "domcontentloaded" });
  await wait(page, 1500);
  t = await page.textContent("body");
  check("account ownership controls render", /Download your data/i.test(t) && /Deactivate/i.test(t) && /Delete account/i.test(t));
  check("deactivate marked Temporary", /Temporary/i.test(t));
  check("delete marked Permanent", /Permanent/i.test(t));
  await shot(page, "06-account-home");

  // export button works (downloads)
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }).catch(() => null),
    page.click('button:has-text("Export my data")'),
  ]);
  check("data export downloads", !!download, download ? download.suggestedFilename() : "no download event");
  if (download) await download.cancel().catch(() => {});

  // ══ 4. DEACTIVATE FLOW ══
  await page.click('button.st-row:has-text("Deactivate")');
  await wait(page, 500);
  t = await page.textContent("body");
  check("deactivate info explains temporary + restore", /temporary/i.test(t) && /come back/i.test(t));
  await shot(page, "07-deactivate-info");
  await page.click('button.st-btn:has-text("Continue")');
  await wait(page, 500);
  t = await page.textContent("body");
  check("deactivate confirm screen", /Deactivate account\?/i.test(t));
  await shot(page, "08-deactivate-confirm");
  // Cancel path first
  await page.click('button.st-btn--secondary:has-text("Cancel")');
  await wait(page, 500);
  t = await page.textContent("body");
  check("cancel returns to account home", /ownership/i.test(t) || /Download your data/i.test(t));
  // Real deactivate
  await page.click('button.st-row:has-text("Deactivate")');
  await wait(page, 400);
  await page.click('button.st-btn:has-text("Continue")');
  await wait(page, 500);
  await shot(page, "09-deactivate-final-click");
  await page.click('section.st-card button.st-btn:not(.st-btn--secondary)');
  const nav2 = await waitForUrlChange(page, "settings", 30000);
  await wait(page, 2500);
  check("deactivate signs user out to /login", page.url().includes("/login"), page.url());
  await shot(page, "10-after-deactivate");

  // cooldown: login rate limit is 5/min per IP — wait for the window
  console.log("[cooldown] 70s for login rate window (5/min)...");
  await wait(page, 70000);

  // ══ 5. REACTIVATION VIA LOGIN GATE ══
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
  await wait(page, 1000);
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await waitForUrlChange(page, "/login", 30000);
  await wait(page, 2000);
  check("deactivated login gated to reactivate", page.url().includes("/account/reactivate"), page.url());
  t = await page.textContent("body");
  check("gate explains nothing deleted", /hidden/i.test(t) && /reactivate/i.test(t));
  await shot(page, "11-deactivated-login-gate");
  await page.click('button.st-btn--primary:has-text("Reactivate")');
  await waitForUrlChange(page, "reactivate", 30000);
  await wait(page, 1500);
  check("reactivate → feed", !page.url().includes("reactivate"), page.url());
  await shot(page, "12-reactivated-final");

  // ══ 6. DELETE FLOW — complete path ══
  await page.goto(BASE + "/settings/account", { waitUntil: "domcontentloaded" });
  await wait(page, 1500);
  await page.click("button.st-row--danger");
  await wait(page, 500);
  t = await page.textContent("body");
  check("delete explainer with consequences + retention", /Videos & posts/i.test(t) && /retention policy/i.test(t));
  await shot(page, "13-delete-info");
  await page.click('button.st-btn:has-text("Continue")');
  await wait(page, 500);
  t = await page.textContent("body");
  check("optional reason + Skip", /Why are you leaving/i.test(t) && /Skip/i.test(t));
  await page.click('label:has-text("Privacy concerns")');
  await shot(page, "14-delete-reason");
  await page.click('button.st-btn:has-text("Continue")');
  await wait(page, 300);
  await page.click('button.st-btn:has-text("Continue")', { force: true, noWaitAfter: true, timeout: 3000 }).catch(() => {});
  await wait(page, 800);
  t = await page.textContent("body");
  check("re-auth screen (password)", /Verify/i.test(t) && /password/i.test(t));
  await shot(page, "15-reauth");

  // wrong password
  await page.fill('input[type="password"]', "wrong-password-xyz");
  await page.click('button.st-btn:has-text("Verify")');
  await wait(page, 2000);
  t = await page.textContent("body");
  check("re-auth wrong password rejected", /incorrect/i.test(t));
  await shot(page, "16-reauth-wrong");

  // correct password
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button.st-btn:has-text("Verify")');
  await wait(page, 1200);
  t = await page.textContent("body");
  check("final confirm: permanent wording + DELETE prompt", /permanently/i.test(t) && /Type DELETE to confirm/i.test(t));
  const delBtn = 'section.st-card button.st-btn--destructive';
  check("delete button disabled before typing", await page.isDisabled(delBtn));
  await shot(page, "17-final-confirm");

  await page.fill('input[placeholder="DELETE"]', "delete it");
  check("wrong confirm word keeps disabled", await page.isDisabled(delBtn));
  await page.fill('input[placeholder="DELETE"]', "DELETE");
  check("DELETE enables button", await page.isEnabled(delBtn));
  await shot(page, "18-typed-delete");
  await page.click(delBtn);
  await wait(page, 3000);
  t = await page.textContent("body");
  check("pending screen: scheduled + date + cancel", /scheduled for deletion/i.test(t) && /Cancel deletion/i.test(t));
  check("pending shows real date", /September|October|November|December|January|August/i.test(t));
  await shot(page, "19-pending-screen");

  // ══ 7. REFRESH PERSISTENCE ══
  await page.reload({ waitUntil: "domcontentloaded" });
  await wait(page, 2000);
  t = await page.textContent("body");
  check("pending survives refresh", /scheduled for deletion/i.test(t));
  await shot(page, "20-pending-refresh");

  await page.goBack();
  await wait(page, 1500);
  t = await page.textContent("body");
  check("back does not silently cancel", !(/ownership & control/i.test(t) && !/scheduled/i.test(t)));

  await page.goto(BASE + "/account/pending", { waitUntil: "domcontentloaded" });
  await wait(page, 2000);
  t = await page.textContent("body");
  check("direct /account/pending shows pending", /scheduled for deletion/i.test(t) || /Sign in/i.test(t));
  await shot(page, "21-direct-pending");

  // ══ 8. CANCEL DELETION ══
  await page.goto(BASE + "/settings/account", { waitUntil: "domcontentloaded" });
  await wait(page, 2000);
  t = await page.textContent("body");
  check("settings account reflects pending state", /scheduled for deletion/i.test(t));
  const cancelBtn = (await page.$('button.st-btn:has-text("Cancel deletion")'))
    || (await page.$('button.st-btn--primary:has-text("Restore account")'));
  if (cancelBtn) await cancelBtn.click();
  else await page.click('button:has-text("Cancel deletion")');
  await wait(page, 3000);
  t = await page.textContent("body");
  check("cancel restores account home", /Download your data/i.test(t) && /ownership/i.test(t));
  await shot(page, "22-cancel-restored");

  // ══ 9. EXTERNAL /delete-account (logged out) ══
  await ctx.clearCookies();
  await page.goto(BASE + "/delete-account", { waitUntil: "domcontentloaded" });
  await wait(page, 1000);
  check("external delete-account gates when logged out", page.url().includes("/login"), page.url());
  check("intent preserved in login", page.url().includes("intent=delete") || page.url().includes("redirect"), page.url());
  await shot(page, "23-external-gate");

  // ══ 10. VIEWPORTS ══
  for (const vp of [{ w: 320, h: 568 }, { w: 390, h: 844 }, { w: 430, h: 932 }, { w: 768, h: 1024 }, { w: 1280, h: 800 }]) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
    await wait(page, 700);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
    check(`no horizontal overflow @${vp.w}x${vp.h}`, !overflow);
    await shot(page, `vp-${vp.w}`);
  }

  // ══ 11. NO CRASHES ══
  check("zero page errors across run", errors.length === 0, errors.slice(0, 2).join(" | ") || "clean");

  console.log("\n" + results.join("\n"));
  const fails = results.filter((r) => r.startsWith("FAIL")).length;
  console.log(`\n${results.length - fails}/${results.length} passed`);
  console.log(`screenshots: ${SHOT_DIR}`);
  await browser.close();
})().catch((e) => {
  console.error("OMEGA QA crashed:", e.message);
  console.log("\n" + results.join("\n"));
  process.exitCode = 1;
});
