import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = modulePath ? await import(pathToFileURL(modulePath).href) : await import("playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
const id = "ae7f951b-1810-4f55-90c2-029899442ff1";
const free = {
  evaluation_id: id, title: "Recovery test assignment", access_tier: "free",
  overall_range: [60, 70], summary: "Original assignment summary.",
  top_improvements: ["Improve evidence"],
  criteria: [{ name: "Evidence", max_score: 100, score: 65, rationale: "Add supporting evidence.",
    estimated_range: [60, 70], feedback: "Add supporting evidence.", detailed_breakdown_locked: true }],
};
const paid = { ...free, access_tier: "topup", top_improvements: ["Improve evidence", "Explain the argument", "Review the conclusion"], criteria: [{ ...free.criteria[0],
  detailed_breakdown: "Use a cited source in paragraph two.\nExplain how it supports the argument.",
  detailed_breakdown_locked: false }] };
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const report = [];
async function scenario(name, run) {
  if (process.env.TEST_SCENARIO && !name.includes(process.env.TEST_SCENARIO)) return;
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const state = { confirmations: 0, upgrades: 0, evaluations: 0, checkouts: [], failUpgrade: false, pending: false };
  await context.route("**/api/**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    let json = {};
    let status = 200;
    if (pathname === "/api/account/summary") json = { signedIn: true, email: "test@example.com", plan: "free", remainingEvaluations: 3, creditsBalance: 0 };
    else if (pathname === "/api/billing/status") json = { status: state.billingStatus ?? "none", hasProSubscription: false };
    else if (pathname === "/api/credits/refund" && route.request().method() === "GET") json = { supported: false };
    else if (pathname === "/api/billing/portal") { state.portals++; status = 503; }
    else if (pathname === "/api/workspace") json = { projects: [], assignments: [] };
    else if (pathname === "/api/workspace/assignments/" + id + "/report" && state.upgrades) {
      if (state.failDownload) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ body: "mock download", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    } else if (pathname.startsWith("/api/workspace/assignments/")) { status = 404; json = {}; }
    else if (pathname === "/api/account/preferences") json = { preferences: null };
    else if (pathname === "/api/entitlement") json = { plan: "free", status: "needs_restore" };
    else if (pathname === "/api/quizzes") json = { quizzes: [], jobs: [], access: { pro: false, used: 0, reserved: 0, remaining: 10 }, workspace: { projects: [], assignments: [] } };
    else if (pathname === "/api/comparison-images") json = { images: [] };
    else if (pathname === "/api/evaluate") { state.evaluations++; json = free; }
    else if (pathname === "/api/checkout" || pathname === "/api/checkout/credits") {
      state.checkouts.push(route.request().postDataJSON());
      if (state.checkoutFailure) return route.fulfill({ status: state.checkoutFailure, json: {
        code: state.checkoutFailure === 410 ? "EVALUATION_EXPIRED" : "CHECKOUT_SESSION_FAILED",
      } });
      json = { url: base + "/?checkout_session_id=cs_test_recovery&evaluation_id=" + id };
    } else if (pathname === "/api/checkout/confirm") {
      state.confirmations++;
      json = state.pending ? { ok: false, status: "pending", mode: "credits" } : { ok: true, mode: "credits", evaluationId: id, creditsAdded: 25 };
    } else if (pathname === "/api/evaluations/upgrade") {
      state.upgrades++;
      status = state.failUpgrade ? 503 : 200;
      json = state.failUpgrade ? { code: "UPGRADE_FAILED" } : { result: paid, mode: "standard" };
    } else if (pathname === "/api/evaluations/" + id) json = { result: state.upgrades && !state.failUpgrade ? paid : free, mode: "standard" };
    else throw new Error("Unexpected API request: " + pathname);
    await route.fulfill({ status, json });
  });
  try {
    await run(page, context, state);
    assert.deepEqual(errors, []);
    report.push({ name, passed: true });
    console.log("PASS " + name);
  } catch (error) {
    report.push({ name, passed: false, error: String(error) });
    console.error(JSON.stringify({ url: page.url(), state, body: (await page.locator("body").innerText()).slice(0, 4500) }));
    await page.screenshot({ path: ".recovery-browser-failure.png", fullPage: true });
    throw error;
  } finally { await context.close(); }
}
async function fillText(page) {
  await page.goto(base + "/workspace");
  await page.getByRole("button", { name: "Text", exact: true }).first().click();
  await page.getByRole("button", { name: "Text", exact: true }).nth(1).click();
  await page.getByPlaceholder("Paste rubric text here").fill("Evidence 60 points. Analysis 40 points.\n루브릭");
  await page.getByPlaceholder("Paste assignment text here").fill("This is the original draft.\nDo not lose this.");
}
async function assertText(page) {
  assert.equal(await page.getByPlaceholder("Paste rubric text here").inputValue(), "Evidence 60 points. Analysis 40 points.\n루브릭");
  assert.equal(await page.getByPlaceholder("Paste assignment text here").inputValue(), "This is the original draft.\nDo not lose this.");
}
async function seedResult(page) {
  await page.evaluate(result => sessionStorage.setItem("rubricheck_evaluation_result_v1", JSON.stringify({ ownerEmail: "test@example.com", gradeResult: result, resultMode: "standard", savedAt: Date.now() })), free);
}
function proCheckout(page) {
  // The plan tab is rendered before the signed-in purchase button.
  return page.getByRole("button", { name: "Upgrade to Pro", exact: true }).and(page.locator("button:not([aria-pressed])"));
}
try {
  await scenario("past-due account can review payment without a second checkout", async (page, _context, state) => {
    state.portals = 0;
    state.billingStatus = "past_due";
    await page.setViewportSize({ width: 375, height: 820 });
    await page.goto(base + "/billing/manage");
    await page.getByText("Payment overdue", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Review payment in Stripe" }).click();
    assert.equal(state.portals, 0);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByText(/Unable to open subscription management/).waitFor();
    assert.equal(state.portals, 1);
    assert.equal(state.checkouts.length, 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  });
  await scenario("narrow ranges retain endpoints and free priorities stay locked", async page => {
    await page.goto(base + "/workspace");
    const result = { ...free, overall_range: [70, 75], score_calculation: {
      version: "rubric-sum-v2", range_kind: "uncalibrated_estimate", grading_mode: "standard",
      rubric_total: 100, criteria_range_sum: [70, 75], mode_adjustment: 0,
    }, criteria: [{ ...free.criteria[0], estimated_range: [70, 75] }] };
    await page.evaluate(result => sessionStorage.setItem("rubricheck_evaluation_result_v1", JSON.stringify({ ownerEmail: "test@example.com", gradeResult: result, resultMode: "standard", savedAt: Date.now() })), result);
    await page.reload();
    await page.getByRole("heading", { name: "Evaluation Summary", exact: true }).waitFor();
    await page.getByText("70~75", { exact: false }).first().waitFor();
    await page.getByText("AI-estimated output range, not a statistically calibrated confidence interval.", { exact: true }).waitFor();
    assert.equal(await page.getByText("Explain the argument", { exact: true }).count(), 0);
    await page.getByText(/Criterion range totals 70-75/).waitFor();
    await page.getByText(/Mode changes are not revision gains/).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  });
  await scenario("text survives Pricing, home, reload and browser back", async page => {
    await fillText(page);
    await page.getByRole("link", { name: "Pricing", exact: true }).click();
    await page.waitForURL("**/pricing");
    await page.getByRole("link", { name: "<- Back to workspace" }).click();
    await page.getByPlaceholder("Paste rubric text here").waitFor();
    await assertText(page);
    await page.reload();
    await page.getByPlaceholder("Paste rubric text here").waitFor();
    await assertText(page);
    await page.getByRole("link", { name: "Pricing", exact: true }).click();
    await page.waitForURL("**/pricing");
    await page.goBack();
    await page.getByPlaceholder("Paste rubric text here").waitFor();
    await assertText(page);
  });
  await scenario("files survive full navigation and remain usable for evaluation", async (page, _context, state) => {
    await page.goto(base + "/workspace");
    await page.locator("#rubric-file-input").setInputFiles({ name: "rubric.txt", mimeType: "text/plain", buffer: Buffer.from("Evidence: 100 points") });
    await page.locator("#assignment-file-input").setInputFiles({ name: "assignment.txt", mimeType: "text/plain", buffer: Buffer.from("Original assignment file.") });
    await page.getByRole("link", { name: "Pricing", exact: true }).click();
    await page.waitForURL("**/pricing");
    await page.getByRole("link", { name: "<- Back to workspace" }).click();
    await page.getByText("rubric.txt", { exact: true }).waitFor();
    await page.getByText("assignment.txt", { exact: true }).waitFor();
    const [request] = await Promise.all([
      page.waitForRequest(request => request.url().endsWith("/api/evaluate")),
      page.getByRole("button", { name: "Grade my assignment", exact: true }).click(),
    ]);
    assert.match(request.postDataBuffer().toString(), /Original assignment file\./);
    assert.match(request.postDataBuffer().toString(), /Evidence: 100 points/);
    await page.getByText("Original assignment summary.", { exact: true }).waitFor();
    assert.equal(state.evaluations, 1);
  });
  await scenario("free result to one-time revision report keeps the linked ID and allows download retries", async (page, _context, state) => {
    await fillText(page); await seedResult(page); await page.reload();
    const offer = page.getByRole("complementary", { name: "Revision report" });
    await offer.waitFor();
    const download = page.getByRole("button", { name: "Download revision report (.docx)" });
    assert.equal(await download.count(), 0);
    assert.ok((await offer.getByRole("link", { name: /Pro/ }).getAttribute("href")).endsWith("tab=pro&evaluation_id=" + id));
    await page.setViewportSize({ width: 375, height: 900 });
    await offer.scrollIntoViewIfNeeded();
    await page.screenshot({ path: ".next/report-offer.png" });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await offer.getByRole("link", { name: /10 evaluations/ }).click();
    await page.getByText("About $0.40 per evaluation", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Top up", exact: true }).nth(1).click();
    await download.waitFor();
    assert.deepEqual(state.checkouts, [{ packId: "25", evaluationId: id }]);
    state.failDownload = true;
    await download.click();
    await page.getByText("Could not download the report. Try again.").waitFor();
    state.failDownload = false;
    const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
    assert.equal(file.suggestedFilename(), "RubriCheck-revision.docx");
    assert.equal(state.evaluations, 0);
    assert.equal(state.upgrades, 1);
    assert.equal(state.checkouts.length, 1);
    const pricing = page.getByRole("link", { name: "Pricing", exact: true });
    assert.equal(await page.getByRole("link", { name: /Compare Pro and credits/ }).count(), 0);
    assert.equal(await page.getByText("Pro rewrite suggestion · Sample essay", { exact: true }).count(), 0);
    assert.equal(await pricing.getAttribute("href"), "/pricing");
    await page.getByRole("button", { name: "Upgrade to Pro", exact: true }).first().click();
    await page.waitForURL("**/pricing");
    state.checkoutFailure = 503;
    await proCheckout(page).click();
    await page.getByText(/Unable to start checkout/).waitFor();
    assert.deepEqual(state.checkouts[1], { plan: "monthly" });
  });
  await scenario("pricing shows terms and resumes annual checkout after email verification", async (page, context, state) => {
    let verified = false;
    await context.route("**/api/account/summary", route => verified
      ? route.fallback()
      : route.fulfill({ json: { signedIn: false, plan: "free" } }));
    await context.route("**/api/entitlement/restore/start", route => route.fulfill({ json: { ok: true } }));
    await context.route("**/api/entitlement/restore/verify", route => {
      verified = true;
      return route.fulfill({ json: { ok: true, status: "signed_in", plan: "free" } });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/pricing");
    const email = page.getByRole("button", { name: "Continue with email" });
    const review = page.locator('[aria-live="polite"]');
    const renewal = "Renews automatically until canceled.";
    await email.waitFor();
    assert.equal(await page.getByRole("button", { name: "Compare Pro options" }).count(), 0);
    assert.ok(await email.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight && scrollY === 0));
    assert.ok((await review.innerText()).includes(renewal));
    await page.getByRole("button", { name: "Annual", exact: true }).click();
    await email.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText(renewal, { exact: true }).waitFor();
    assert.match(await dialog.innerText(), /\$59\.99/);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await email.evaluate(el => document.activeElement === el), true);
    await email.click();
    await dialog.getByLabel("Email", { exact: true }).fill("test@example.com");
    await dialog.getByRole("button", { name: "Send code" }).click();
    await dialog.getByLabel("Verification code", { exact: true }).fill("123456");
    await dialog.getByRole("button", { name: "Verify & Log in" }).click();
    await proCheckout(page).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-live") === "polite");
    assert.match(await review.innerText(), /\$59\.99/);
    assert.deepEqual(state.checkouts, []);
    state.checkoutFailure = 503;
    await proCheckout(page).click();
    await page.getByText(/Unable to start checkout/).waitFor();
    assert.deepEqual(state.checkouts, [{ plan: "annual" }]);
  });
  for (const tab of ["topups", "pro"]) {
    await scenario("expired result requires explicit choice for " + tab, async (page, _context, state) => {
      await page.setViewportSize({ width: tab === "topups" ? 375 : 1280, height: 844 });
      await page.goto(base + "/pricing?tab=" + tab + "&evaluation_id=" + id + "#plans");
      const purchase = tab === "topups"
        ? page.getByRole("button", { name: "Top up", exact: true }).first()
        : proCheckout(page);
      const detach = page.getByRole("button", { name: "Continue without this result" });
      const product = tab === "topups" ? { packId: "10" } : { plan: "monthly" };
      state.checkoutFailure = 503;
      await purchase.click();
      await page.getByText(/Unable to start/).waitFor();
      assert.equal(await detach.count(), 0);
      state.checkoutFailure = 410;
      await purchase.click();
      await detach.waitFor();
      assert.equal(new URL(page.url()).searchParams.get("evaluation_id"), id);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await detach.click();
      assert.equal(page.url(), base + "/pricing?tab=" + tab + "#plans");
      await page.getByRole("group", { name: "Plan type" }).getByRole("button", { name: /^Pro / }).waitFor();
      if (tab === "pro") await page.getByRole("heading", { name: "Unlimited evaluations" }).waitFor();
      assert.equal(await page.getByText(/Word report for this draft/).count(), 0);
      assert.equal(state.checkouts.length, 2);
      state.checkoutFailure = 503;
      await purchase.click();
      await page.getByText(/Unable to start/).waitFor();
      assert.deepEqual(state.checkouts, [{ ...product, evaluationId: id }, { ...product, evaluationId: id }, product]);
    });
  }
  await scenario("checkout resumes the same result, preserves scores, and reload does not repeat checkout", async (page, _context, state) => {
    await fillText(page); await seedResult(page); await page.reload();
    await page.getByText("Original assignment summary.", { exact: true }).waitFor();
    await page.getByRole("link", { name: "Pricing", exact: true }).click();
    await page.waitForURL("**/pricing?evaluation_id=" + id);
    // Exercise the real pricing handler with a mocked checkout URL.
    await proCheckout(page).click();
    await page.getByText("Upgrade complete. Detailed feedback for your original assignment is ready.", { exact: true }).waitFor();
    await assertText(page);
    const snapshot = await page.evaluate(() => JSON.parse(sessionStorage.getItem("rubricheck_evaluation_result_v1")));
    assert.equal(snapshot.gradeResult.evaluation_id, id);
    assert.equal(snapshot.gradeResult.access_tier, "topup");
    assert.deepEqual(snapshot.gradeResult.overall_range, free.overall_range);
    assert.equal(state.checkouts.length, 1);
    assert.equal(state.checkouts[0].evaluationId, id);
    assert.equal(state.evaluations, 0);
    const upgrades = state.upgrades;
    await page.reload();
    await page.getByText("Original assignment summary.", { exact: true }).waitFor();
    assert.equal(state.upgrades, upgrades);
    assert.equal(state.checkouts.length, 1);
  });
  await scenario("failed detail and pending payment retain confirmation for a safe refresh retry", async (page, _context, state) => {
    await fillText(page); await seedResult(page);
    state.pending = true;
    await page.goto(base + "/?checkout_session_id=cs_test_recovery&evaluation_id=" + id);
    await page.getByText("Your payment confirmation is still processing. Refresh in a moment to check your top-up.", { exact: true }).waitFor();
    assert.match(page.url(), /checkout_session_id=/);
    assert.equal(state.upgrades, 0);
    state.pending = false; state.failUpgrade = true;
    await page.reload();
    await page.getByText("Purchase confirmed. Detailed feedback is still pending. Refresh to retry without another purchase or credit charge.", { exact: true }).waitFor();
    assert.match(page.url(), /checkout_session_id=/);
    state.failUpgrade = false;
    await page.reload();
    await page.getByText("Upgrade complete. Detailed feedback for your original assignment is ready.", { exact: true }).waitFor();
    assert.doesNotMatch(page.url(), /checkout_session_id=/);
    assert.equal(state.checkouts.length, 0);
    assert.equal(state.evaluations, 0);
  });
  await scenario("checkout cancellation and independent tabs preserve the correct work", async (page, context, state) => {
    await fillText(page); await seedResult(page);
    const other = await context.newPage();
    await other.goto(base + "/workspace");
    await other.getByRole("button", { name: "Text", exact: true }).first().click();
    assert.equal(await other.getByPlaceholder("Paste rubric text here").inputValue(), "");
    await other.getByPlaceholder("Paste rubric text here").fill("Another tab's rubric");
    await page.goto(base + "/?evaluation_id=" + id + "&checkout_canceled=1");
    await page.getByPlaceholder("Paste rubric text here").waitFor();
    await assertText(page);
    await page.getByText("Original assignment summary.", { exact: true }).waitFor();
    assert.equal(state.checkouts.length, 0); assert.equal(state.upgrades, 0);
    await other.close();
  });
  await scenario("blocked browser storage keeps inputs on the page instead of silently losing them", async (page, context) => {
    await context.addInitScript(() => {
      Storage.prototype.setItem = () => { throw new DOMException("Blocked", "SecurityError"); };
    });
    await fillText(page);
    await page.getByRole("link", { name: "Pricing", exact: true }).click();
    await page.getByText("Your browser could not save these inputs. Keep this page open and open Pricing in a new tab.", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, "/workspace");
    await assertText(page);
  });
  await scenario("last free result offers next-check prices without resubmitting or starting checkout", async (page, _context, state) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await fillText(page);
    await page.route("**/api/account/summary", route => route.fulfill({ json: {
      signedIn: true, email: "test@example.com", plan: "free", remainingEvaluations: 0, creditsBalance: 0,
    } }));
    await page.route("**/api/evaluate", route => {
      state.evaluations++;
      return route.fulfill({ headers: { "x-ratelimit-remaining": "0", "x-ratelimit-limit": "3", "x-credits-balance": "0" }, json: free });
    });
    await page.getByRole("button", { name: "Grade my assignment", exact: true }).click();
    await page.getByText("Original assignment summary.", { exact: true }).waitFor();
    const compare = page.getByRole("button", { name: "Compare Pro and credits", exact: true });
    await compare.click();
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor();
    const pro = dialog.getByRole("link", { name: /View Pro plans/ });
    const pack = dialog.getByRole("link", { name: /10 evaluations/ });
    assert.match(await pro.innerText(), /\$7\.99\/month/);
    assert.match(await pack.innerText(), /\$4\.99/);
    assert.equal(await pro.getAttribute("href"), "/pricing?tab=pro");
    assert.equal(await pack.getAttribute("href"), "/pricing?tab=topups");
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press("Escape");
    await assertText(page);
    await compare.click();
    await pro.click();
    await page.waitForURL(base + "/pricing?tab=pro");
    await proCheckout(page).waitFor();
    await page.getByRole("link", { name: /Back to workspace/ }).click();
    await page.getByPlaceholder("Paste assignment text here").waitFor();
    await assertText(page);
    assert.equal(state.evaluations, 1);
    assert.deepEqual(state.checkouts, []);
  });
  await scenario("server-confirmed free limit links to credits and keeps the ungraded draft", async (page, _context, state) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await fillText(page);
    await page.route("**/api/evaluate", route => {
      state.evaluations++;
      return route.fulfill({ status: 429, json: { code: "FREE_LIMIT_REACHED", action: "SHOW_INTERSTITIAL", freeLimit: 3 } });
    });
    await page.getByRole("button", { name: "Grade my assignment", exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "Free trial limit reached" });
    await dialog.waitFor();
    for (const link of await dialog.getByRole("link").all()) {
      const box = await link.boundingBox();
      assert.ok(box.y >= 0 && box.height >= 44 && box.y + box.height <= 640);
    }
    await dialog.getByRole("link", { name: /10 evaluations/ }).click();
    await page.waitForURL(base + "/pricing?tab=topups");
    await page.getByRole("heading", { name: "Evaluation Top-Ups", exact: true }).waitFor();
    await page.getByRole("link", { name: /Back to workspace/ }).click();
    await page.getByPlaceholder("Paste assignment text here").waitFor();
    await assertText(page);
    assert.equal(state.evaluations, 1);
    assert.deepEqual(state.checkouts, []);
  });
  await scenario("pricing return keeps the linked result and the editor even with a different cached score", async (page, _context, state) => {
    await fillText(page);
    const back = page.getByRole("link", { name: /Back to workspace/ });
    await page.goto(base + "/pricing?tab=pro&evaluation_id=" + id + "&checkout_session_id=ignored");
    await proCheckout(page).waitFor();
    await page.evaluate(result => sessionStorage.setItem("rubricheck_evaluation_result_v1", JSON.stringify({
      ownerEmail: "test@example.com", gradeResult: result, resultMode: "standard", savedAt: Date.now(),
    })), { ...free, evaluation_id: "ee7f951b-1810-4f55-90c2-029899442ff2", summary: "Wrong cached draft" });
    assert.equal(await back.getAttribute("href"), "/workspace?evaluation_id=" + id + "&from=pricing");
    await back.click();
    await page.getByText("Original assignment summary.", { exact: true }).waitFor();
    assert.equal(await page.getByText("Wrong cached draft").count(), 0);
    assert.ok(await page.locator("#rubric-checker").isVisible());
    await assertText(page);
    assert.equal(state.evaluations + state.confirmations + state.upgrades + state.checkouts.length, 0);
    for (const value of ["invalid", id + "&evaluation_id=" + id]) {
      await page.goto(base + "/pricing?evaluation_id=" + value);
      await proCheckout(page).waitFor();
      assert.equal(await back.getAttribute("href"), "/workspace");
    }
  });
  await scenario("expired and corrupted drafts do not crash or restore stale input", async page => {
    await page.goto(base + "/workspace");
    await page.evaluate(() => sessionStorage.setItem("rubricheck_evaluation_draft_v1", JSON.stringify({ rubricMode: "text", assignmentMode: "text", rubricText: "stale", assignmentText: "stale", savedAt: Date.now() - 86400001 })));
    await page.reload();
    await page.getByRole("button", { name: "Text", exact: true }).first().click();
    assert.equal(await page.getByPlaceholder("Paste rubric text here").inputValue(), "");
    await page.evaluate(() => sessionStorage.setItem("rubricheck_evaluation_draft_v1", "{bad json"));
    await page.reload();
    await page.getByRole("button", { name: "Text", exact: true }).first().click();
    assert.equal(await page.getByPlaceholder("Paste rubric text here").inputValue(), "");
  });
} finally {
  await browser.close();
  await writeFile(".recovery-browser-results.json", JSON.stringify(report, null, 2));
}

