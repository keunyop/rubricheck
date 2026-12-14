import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw Error("Use a local server.");
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

const preview = { guest_preview: true, title: "Sample draft", overall_range: [70, 80], summary: "A synthetic preview with no account-owned detail." };
const full = {
  ...preview, guest_preview: undefined, evaluation_id: "33f33715-5c6a-4f84-bb24-79cff24e3171", access_tier: "free",
  top_improvements: ["Use a credible source."],
  criteria: [{ name: "Evidence", max_score: 100, score: 75, estimated_range: [70, 80], feedback: "Synthetic signed-in feedback.", detailed_breakdown_locked: true }],
};
const testLogout = process.argv.includes("--logout");
let signedIn = testLogout, graded = false, evaluations = 0;
let releaseSummary, observeSummary;
const summaryGate = new Promise(resolve => { releaseSummary = resolve; });
const sawSummary = new Promise(resolve => { observeSummary = resolve; });

await context.route("**/*", async route => {
  const req = route.request(), url = new URL(req.url());
  if (url.origin !== new URL(base).origin) return route.abort();
  const path = url.pathname;
  if (!path.startsWith("/api/")) return route.continue();
  if (path === "/api/account/summary") {
    const account = { signedIn, email: signedIn ? "fixture@test.invalid" : null, plan: "free", remainingEvaluations: 3, creditsBalance: 0 };
    if (graded && signedIn === testLogout) { observeSummary(); await summaryGate; }
    return route.fulfill({ json: account });
  }
  if (path === "/api/account/preferences") return route.fulfill({ json: { preferences: null } });
  if (path === "/api/quizzes") return route.fulfill({ json: { quizzes: [], jobs: [], access: { pro: false, used: 0, reserved: 0, remaining: 10 }, workspace: { projects: [], assignments: [] } } });
  if (path === "/api/comparison-images") return route.fulfill({ json: { images: [] } });
  if (path === "/api/entitlement") return route.fulfill({ json: { plan: "free", status: "needs_restore" } });
  if (path === "/api/evaluate") {
    assert.equal(req.method(), "POST");
    evaluations++;
    graded = true;
    return route.fulfill({ json: testLogout ? full : preview });
  }
  if (path === "/api/trial") {
    return route.fulfill({ json: req.method() === "GET" ? { used: graded, pending: false, result: graded ? preview : null } : { result: full, mode: "standard" } });
  }
  if (path === "/api/entitlement/restore/start") return route.fulfill({ json: { ok: true } });
  if (path === "/api/entitlement/restore/verify") {
    signedIn = true;
    return route.fulfill({ json: { ok: true, status: "signed_in", plan: "free" } });
  }
  if (path === "/api/account/logout") {
    signedIn = false;
    return route.fulfill({ json: { ok: true } });
  }
  if (path === "/api/workspace") return route.fulfill({ json: { projects: [], assignments: [] } });
  if (path.startsWith("/api/evaluations/")) return route.fulfill({ json: { result: full, mode: "standard" } });
  return route.fulfill({ json: {} });
});

try {
  await page.goto(base + "/workspace");
  const submit = page.getByRole("button", { name: testLogout ? "Grade my assignment" : "Get my free summary", exact: true });
  await submit.waitFor();
  await page.getByRole("button", { name: "Text", exact: true }).first().click();
  await page.getByRole("button", { name: "Text", exact: true }).nth(1).click();
  await page.getByPlaceholder("Paste rubric text here").fill("Evidence: 100 points.");
  await page.getByPlaceholder("Paste assignment text here").fill("A simulated student draft for mobile browser verification.");
  await submit.click();
  await Promise.race([sawSummary, new Promise((_, reject) => setTimeout(() => reject(Error("Post-grade refresh was never requested")), 10000))]);
  if (testLogout) {
    const account = page.getByRole("button", { name: "fixture@test.invalid", exact: true });
    await account.click();
    await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
    await account.waitFor({ state: "hidden" });
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === "/api/account/summary");
    releaseSummary();
    await (await pending).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.getByText("Synthetic signed-in feedback.", { exact: true }).count(), 0);
    assert.equal(await account.count(), 0);
    assert.equal(evaluations, 1);
    console.log("PASS a late signed-in summary and result cannot restore the logged-out account");
  } else {
    await page.getByText(preview.summary, { exact: true }).waitFor({ timeout: 4000 });
    console.log("PASS guest preview appears while the post-grade account summary is pending");
    await page.getByRole("button", { name: "Sign up to see criterion feedback", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Email", { exact: true }).fill("fixture@test.invalid");
    await dialog.getByRole("button", { name: /Send/ }).click();
    await dialog.getByPlaceholder("123456").fill("123456");
    await dialog.getByRole("button", { name: /Verify/ }).click();
    const protectedFeedback = page.getByText("Synthetic signed-in feedback.", { exact: true }).filter({ visible: true });
    await protectedFeedback.waitFor();
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === "/api/account/summary");
    releaseSummary();
    await (await pending).finished();
    // Wait through the fetch continuation and React commit after the delayed response.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.getByRole("button", { name: "fixture@test.invalid", exact: true }).waitFor();
    await protectedFeedback.waitFor();
    assert.equal(evaluations, 1);
    console.log("PASS stale guest summary cannot overwrite the authenticated result or submit twice");
  }
  assert.deepEqual(pageErrors, []);
} finally {
  releaseSummary();
  await browser.close();
}
