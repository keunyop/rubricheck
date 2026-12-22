import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
if (!["localhost", "127.0.0.1", "rubricheck.com"].includes(new URL(base).hostname)) throw Error("Unexpected host");
const browser = await chromium.launch({ headless: true });
try {
  for (const signedIn of [false, true]) {
    const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: signedIn ? 390 : 1320, height: 920 } });
    const page = await context.newPage();
    const errors = [];
    let submitted = 0;
    page.setDefaultTimeout(15000);
    page.on("pageerror", error => errors.push(error.message));
    await context.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (!url.pathname.startsWith("/api/")) return req.method() === "GET" ? route.continue() : route.abort();
      const path = url.pathname;
      let json = {}, status = 200;
      if (path === "/api/account/summary") json = { signedIn, email: signedIn ? "test@example.com" : null, plan: "free", remainingEvaluations: 3, creditsBalance: 0 };
      if (path === "/api/account/preferences") json = { preferences: null };
      if (path === "/api/entitlement") json = { plan: "free", status: "needs_restore" };
      if (path === "/api/workspace") json = { projects: [], assignments: [] };
      if (path === "/api/comparison-images") json = { images: [] };
      if (path === "/api/trial") json = { used: false, pending: false, result: null };
      if (path === "/api/evaluate") {
        submitted++;
        status = 400;
        json = signedIn ? { code: "INVALID_FORM_DATA" } :
          { code: "TRIAL_INPUT_TOO_LONG", details: { limit: 40000, rubricLength: 40015, assignmentLength: 40027 } };
      }
      await route.fulfill({ json, status });
    });
    await page.goto(base + "/workspace", { waitUntil: "domcontentloaded" });
    const rubric = page.locator('section[aria-labelledby="rubric-input-title"]');
    const assignment = page.locator('section[aria-labelledby="assignment-input-title"]');
    const submit = page.locator('#rubric-checker button[type="submit"]');
    const file = (section, name, contents = "sample") => section.locator('input[type="file"][multiple]').setInputFiles({
      name, mimeType: name.endsWith(".txt") ? "text/plain" : "application/pdf", buffer: Buffer.from(contents),
    });
    await submit.filter({ hasText: signedIn ? "Grade my assignment" : "Get my free summary" }).waitFor();
    await file(rubric, "criteria.pdf");
    if (!signedIn) {
      await file(assignment, "essay.txt", "x".repeat(40005));
      await submit.click();
      await page.getByText(/Assignment.*5 characters over/).waitFor();
      await page.getByRole("status").filter({ hasText: "40,000" }).waitFor();
      assert.equal(submitted, 0);
      assert.equal(await submit.isDisabled(), true);
      await file(assignment, "essay.pdf");
      await submit.click();
      await page.getByText(/Rubric.*15 characters over/).waitFor();
      await page.getByText(/Assignment.*27 characters over/).waitFor();
      await file(rubric, "updated.pdf");
      await page.getByText(/Rubric.*15 characters over/).waitFor({ state: "hidden" });
      assert.equal(await submit.isDisabled(), true);
      await file(assignment, "short.pdf");
    } else {
      await file(assignment, "empty.txt", "");
      await page.getByText(/This file is empty/).waitFor();
      await file(assignment, "essay.txt", "x".repeat(40005));
      await submit.click();
      await page.getByText(/Select the file again/).waitFor();
      assert.equal(await submit.isDisabled(), true);
      assert.equal(await page.getByRole("button", { name: "Strict Mode", exact: true }).isDisabled(), true);
      await file(assignment, "essay.txt", "x".repeat(40005));
    }
    await page.locator('#rubric-checker button[type="submit"]:enabled').waitFor();
    assert.equal(submitted, 1);
    assert.deepEqual(errors, []);
    console.log(signedIn ? "PASS account: empty, unreadable, reselect" : "PASS guest: TXT precheck, both fields, separate replacements");
    await context.close();
  }
} finally { await browser.close(); }
