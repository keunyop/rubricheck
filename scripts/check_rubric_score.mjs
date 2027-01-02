import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Use a local server");
const path = "/blog/rubric-score-calculator";
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addCookies([{ name: "rubricheck_analytics", value: "denied", url: base }]);
  const errors = [], requests = [];
  await context.route("**/*", route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      requests.push(url.pathname);
      const mock = {
        "/api/account/summary": { signedIn: false, plan: "free", remainingEvaluations: 3, creditsBalance: 0 },
        "/api/account/preferences": { preferences: null },
        "/api/trial": { used: false, pending: false, result: null },
        "/api/workspace": { projects: [], assignments: [] },
      };
      return route.fulfill({ json: mock[url.pathname] ?? {} });
    }
    if (request.method() !== "GET") return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => errors.push(error.message));
  const open = async route => {
    const response = await page.goto(base + route, { waitUntil: "domcontentloaded", timeout: 90000 });
    assert.equal(response.status(), 200);
    assert.equal(new URL(page.url()).pathname, route);
  };
  await open("/ai-rubric-grader");
  assert.match(await page.locator("h1").innerText(), /Grade your draft with your own rubric/);
  await page.locator('main a[href="' + path + '"]').first().click();
  await page.waitForURL(base + path);
  const tool = page.locator("#score-calculator");
  const result = tool.locator("#score-result");
  await result.waitFor();
  assert.match(await result.innerText(), /75%/);
  assert.equal(await page.locator("link[rel=canonical]").getAttribute("href"), "https://rubricheck.com" + path);
  const row = n => tool.getByRole("group", { name: "Criterion " + n, exact: true });
  const field = (n, name) => row(n).getByLabel(name, { exact: true });
  const button = name => tool.getByRole("button", { name, exact: true });
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const element of [button("Weighted"), field(1, "Earned"), field(2, "Weight %"), button("+ Add criterion")]) {
      const box = await element.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 44);
    }
    if ([390, 1440].includes(width)) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: ".next/rubric-score-" + width + ".png" });
    }
  }
  console.log("PASS responsive calculator and graded-draft entry at 320, 390, 768 and 1440");
  await button("Total points").focus();
  await page.keyboard.press("Enter");
  await result.getByText("76.92%", { exact: true }).waitFor();
  assert.equal(await tool.getByLabel("Weight %").count(), 0);
  await button("Weighted").click();
  await field(2, "Earned").fill("4");
  assert.match(await result.innerText(), /85%/);
  await field(2, "Earned").fill("6");
  assert.equal(await field(2, "Earned").getAttribute("aria-invalid"), "true");
  assert.match(await result.innerText(), /more points/);
  await field(2, "Earned").fill("");
  assert.equal(await result.locator("strong").count(), 0);
  await field(2, "Earned").fill("3.5");
  assert.match(await result.innerText(), /80%/);
  await field(1, "Weight %").fill("19");
  assert.match(await result.innerText(), /99%/);
  await field(1, "Weight %").fill("20");
  await button("+ Add criterion").click();
  await field(4, "Criterion").and(page.locator(":focus")).waitFor();
  assert.equal(await tool.getByRole("group", { name: /^Criterion \d+$/ }).count(), 4);
  await field(4, "Criterion").fill("A long criterion that should wrap instead of overflowing");
  await field(4, "Earned").fill("0");
  await field(4, "Out of").fill("10");
  await field(4, "Weight %").fill("0");
  assert.match(await result.innerText(), /80%/);
  await button("Remove criterion 4").click();
  await field(3, "Criterion").and(page.locator(":focus")).waitFor();
  assert.equal(await tool.getByRole("group", { name: /^Criterion \d+$/ }).count(), 3);
  await button("+ Add criterion").click();
  await field(4, "Criterion").and(page.locator(":focus")).waitFor();
  await field(4, "Criterion").fill("Style");
  assert.equal(await field(3, "Criterion").inputValue(), "Clarity");
  assert.equal(await field(4, "Criterion").inputValue(), "Style");
  await button("Reset example").click();
  assert.match(await result.innerText(), /75%/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(page.url(), base + path);
  console.log("PASS keyboard, points, weighting, decimal edit, errors, zero score, add, remove and reset");
  const link = page.locator('article a[href="/workspace?from=blog-rubric-score-calculator#rubric-checker"]');
  assert.equal(await link.count(), 2);
  await link.first().click();
  await page.waitForURL(base + "/workspace?from=blog-rubric-score-calculator#rubric-checker");
  await page.locator("#rubric-checker fieldset:enabled").first().waitFor();
  assert.equal(requests.some(route => ["/api/evaluate", "/api/grade", "/api/checkout"].includes(route)), false);
  assert.deepEqual(errors, []);
  console.log("PASS open the editor without transferring scores, charging or evaluating");
} finally {
  await browser.close();
}
