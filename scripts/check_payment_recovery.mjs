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
    json = { status, renewalAction: status === "past_due" ? renewalAction : null };
  } else if (pathname === "/api/billing/status") {
    assert.deepEqual(request.postDataJSON(), { email });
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
} finally {
  await browser.close();
}
