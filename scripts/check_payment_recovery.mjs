import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100").origin;
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "use the local application with synthetic billing");
const { chromium } = process.env.PLAYWRIGHT_MODULE
  ? await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href) : await import("playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const email = "renewal@example.invalid";
const invoiceUrl = "https://invoice.stripe.com/i/test-fixture";
const errors = [];
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, serviceWorkers: "block" });
context.on("weberror", event => errors.push(event.error().message));
context.setDefaultTimeout(15000);
let plan = "free", signedIn = true, checkRenewal = true, status = "past_due", renewalAction = "funds";
let checkout = 0, portal = 0, statusReads = 0, visits = 0, invoiceUnavailable = false;
let gradeCode = "FREE_LIMIT_REACHED", grades = 0, blockedImpressions = 0;
await context.route("**/*", async route => {
  const request = route.request();
  if (request.url() === invoiceUrl) {
    visits++;
    return route.fulfill({ contentType: "text/html", body: "<p>Mock invoice</p>" });
  }
  const { origin, pathname } = new URL(request.url());
  if (origin !== base) return route.abort();
  if (!pathname.startsWith("/api/")) return route.continue();
  let json = {};
  if (pathname === "/api/account/summary") {
    json = { signedIn, email: signedIn ? email : null, plan, checkRenewal, remainingEvaluations: 2, creditsBalance: 0 };
  } else if (pathname === "/api/billing/status" && request.method() === "GET") {
    statusReads++;
    json = { status, renewalAction: status === "past_due" ? renewalAction : null, renewalReceipt: status === "past_due" ? "test-receipt" : null };
  } else if (pathname === "/api/billing/notice") {
    assert.equal(request.headers()["x-renewal-receipt"], "test-receipt");
    if (request.headers()["x-grading-block"] === "1") blockedImpressions++;
    return route.fulfill({ status: 204 });
  } else if (pathname === "/api/evaluate") {
    grades++;
    return route.fulfill({ status: gradeCode === "STRICT_MODE_LOCKED" ? 403 : 429, json: {
      code: gradeCode, ...(gradeCode === "FREE_LIMIT_REACHED" ? { action: "SHOW_INTERSTITIAL", freeLimit: 3 } : {}),
    } });
  } else if (pathname === "/api/billing/status") {
    assert.deepEqual(request.postDataJSON(), { email });
    if (request.isNavigationRequest()) {
      assert.equal(request.method(), "POST");
      // The browser follows a fulfilled redirect outside Playwright's first
      // route handler. Use a real local page as the stand-in for Stripe.
      return route.fulfill({ status: 303, headers: { location: base + "/billing/manage?mock=invoice" } });
    }
    if (invoiceUnavailable) return route.fulfill({ status: 409, json: { code: "NO_RENEWAL" } });
    json = { url: invoiceUrl };
  } else if (pathname === "/api/billing/portal") {
    portal++;
    return route.fulfill({ status: 503, json: {} });
  } else if (pathname === "/api/checkout") {
    checkout++;
    return route.fulfill({ status: 409, json: { code: "PRO_RENEWAL_DUE" } });
  } else if (pathname === "/api/credits/refund") json = { supported: false };
  else if (pathname === "/api/account/preferences") json = { preferences: null };
  else if (pathname === "/api/entitlement") json = { plan: "free", status: "needs_restore" };
  else if (pathname === "/api/workspace") json = { projects: [], assignments: [] };
  else if (pathname === "/api/comparison-images") json = { images: [] };
  else if (pathname === "/api/quizzes") json = { quizzes: [], jobs: [], access: { pro: false, remaining: 10 }, workspace: { projects: [], assignments: [] } };
  await route.fulfill({ json });
});

try {
  const page = await context.newPage();
  const notice = page.getByText(/Your Pro renewal failed/);
  const upgrade = page.getByRole("button", { name: "Upgrade to Pro", exact: true }).and(page.locator("button:not([aria-pressed])"));
  const fits = async tab => assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), tab.url());
  for (const path of ["/workspace", "/quizzes", "/pricing"]) {
    await page.goto(base + path);
    await notice.waitFor();
    await fits(page);
    assert.equal(await upgrade.count(), 0);
  }
  const [billing] = await Promise.all([
    context.waitForEvent("page"), page.getByRole("link", { name: /Review invoice/ }).first().click(),
  ]);
  await billing.getByText(/insufficient funds/).waitFor();
  await fits(billing);
  assert.equal(checkout + portal + visits, 0);
  invoiceUnavailable = true;
  await billing.getByRole("button", { name: "Open invoice in Stripe" }).click();
  await billing.getByText(/invoice is unavailable/).waitFor();
  assert.equal(visits, 0);
  await billing.getByRole("button", { name: "Review payment in Stripe" }).click();
  assert.equal(portal, 0);
  await billing.getByRole("button", { name: "Continue", exact: true }).click();
  await billing.getByText(/Unable to open subscription management/).waitFor();
  assert.equal(portal, 1);
  invoiceUnavailable = false;
  for (const [action, label] of [["replace", /cannot be retried/], ["authenticate", /complete the verification/], ["review", /contact your payment provider/]]) {
    renewalAction = action;
    await billing.reload();
    await billing.getByText(label).waitFor();
    await fits(billing);
  }
  await billing.getByRole("button", { name: "Open invoice in Stripe" }).click();
  await billing.getByText("Mock invoice").waitFor();
  assert.equal(visits, 1);
  assert.equal(checkout, 0);
  console.log("PASS mobile workspace, quizzes, pricing, reason-specific invoice, portal fallback and explicit click");
  status = "active"; plan = "pro"; checkRenewal = false;
  await billing.close();
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await notice.waitFor({ state: "hidden" });
  await page.getByText(/Manage subscription changes/).waitFor();
  const reads = statusReads;
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(statusReads, reads);
  assert.equal(await notice.count(), 0);
  plan = "free"; signedIn = false;
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(statusReads, reads);
  assert.equal(await notice.count(), 0);
  signedIn = true; status = "canceled"; checkRenewal = true;
  await page.reload({ waitUntil: "networkidle" });
  await upgrade.waitFor();
  assert.equal(await notice.count(), 0);
  console.log("PASS recovered access, Pro, signed out and canceled accounts");
  status = "past_due"; checkRenewal = false;
  await page.reload();
  await upgrade.click();
  await notice.waitFor();
  assert.equal(await upgrade.count(), 0);
  assert.equal(checkout, 1);
  assert.equal(visits, 1);
  checkRenewal = true;
  await page.goto(base + "/ko/pricing");
  await page.getByText(/Pro 갱신 결제에 실패했습니다/).waitFor();
  await fits(page);
  assert.deepEqual(errors, []);
  console.log("PASS stale account checkout conflict and Korean localization");
  checkRenewal = false;
  await page.goto(base + "/workspace");
  await page.getByRole("button", { name: "Text", exact: true }).first().click();
  await page.getByRole("button", { name: "Text", exact: true }).nth(1).click();
  const draft = page.getByPlaceholder("Paste assignment text here");
  await page.getByPlaceholder("Paste rubric text here").fill("Evidence 60 points. Analysis 40 points.");
  await draft.fill("Keep this exact assignment in the grading tab.");
  const grade = page.getByRole("button", { name: "Grade my assignment", exact: true });
  const strict = page.getByRole("button", { name: "Strict Mode", exact: true });
  const dialog = page.locator("dialog[open]");
  const invoice = dialog.getByRole("button", { name: /Open invoice in Stripe/ });
  status = "none";
  await grade.click();
  await dialog.getByText("Free trial limit reached", { exact: true }).waitFor();
  assert.equal(await invoice.count(), 0);
  await page.keyboard.press("Escape");
  await strict.click();
  await dialog.getByText("Strict Mode is locked", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(blockedImpressions, 0);
  status = "past_due";
  gradeCode = "ABUSE_BLOCKED";
  const beforeReads = statusReads;
  await grade.click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Grade my assignment", exact: true }).waitFor();
  assert.equal(statusReads, beforeReads);
  assert.equal(await dialog.count(), 0);
  gradeCode = "FREE_LIMIT_REACHED";
  await strict.click();
  await invoice.waitFor();
  await page.keyboard.press("Escape");
  const recorded = page.waitForRequest(req => req.headers()["x-grading-block"] === "1");
  await grade.click();
  await invoice.waitFor();
  await recorded;
  await fits(page);
  const submissions = grades;
  const [tab] = await Promise.all([context.waitForEvent("page"), invoice.click()]);
  await tab.waitForURL(base + "/billing/manage?mock=invoice");
  await tab.getByRole("heading", { name: "Billing and refunds" }).waitFor();
  status = "active"; plan = "pro";
  await tab.close();
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await dialog.getByText(/Pro is active/).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await draft.inputValue(), "Keep this exact assignment in the grading tab.");
  assert.equal(grades, submissions);
  assert.equal(checkout, 1);
  assert.ok(blockedImpressions > 0);
  gradeCode = "STRICT_MODE_LOCKED";
  status = "past_due";
  await strict.click();
  await invoice.waitFor();
  assert.equal(grades, submissions + 1);
  assert.deepEqual(errors, []);
  console.log("PASS standard and strict grading, fresh and stale access, preserved draft, measured exposure, no auto-resubmit");
  if (process.env.ADMIN_SECRET === "local-renewal-fixture") {
    await context.addCookies([{ name: "admin_secret", value: "local-renewal-fixture", url: base }]);
    await context.route("**/api/admin/**", async route => {
      if (new URL(route.request().url()).pathname !== "/api/admin/growth") {
        return route.fulfill({ status: 503, json: {} });
      }
      return route.fulfill({ json: {
        available: true, complete: true, funnel: [], acquisition: [], failures: {}, validationReasons: {},
        renewals: {
          all: { shown: 5, opened: 3, restored: 3, restoredAfterOpen: 2, rate: 0.6 },
          grading: { shown: 2, opened: 1, restored: 1, restoredAfterOpen: 1, rate: 0.5 },
        },
      } });
    });
    await page.goto(base + "/admin");
    await page.getByRole("button", { name: "Review growth" }).click();
    await page.getByRole("row", { name: /All notices.*60\.0%/ }).waitFor();
    await page.getByRole("row", { name: /Grading blocked.*50\.0%/ }).waitFor();
    await fits(page);
    assert.deepEqual(errors, []);
    console.log("PASS admin reports separate all-notice and grading recovery rates");
  }
} finally {
  await browser.close();
}
