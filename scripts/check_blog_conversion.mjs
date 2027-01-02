import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Use a local server");
const articles = [
  ["paragraph-transition-examples", "Paste two paragraphs"],
  ["descriptive-vs-critical-analysis", "Paste my analysis"],
  ["synthesis-paragraph-example", "Paste my paragraph"],
  ["discussion-board-response-example", "Paste my reply"],
  ["explain-evidence-in-an-essay", "Paste my paragraph"],
  ["reflective-writing-what-so-what-now-what", "Paste my reflection"],
];
const entry = "/workspace?start=paste-general&from=blog-paste#rubric-checker";
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
  const errors = [], events = [], evaluations = [];
  const preview = { guest_preview: true, title: "My essay", overall_range: [70, 80], summary: "The main point is clear.", language: "en" };
  await context.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base) return route.abort();
    if (url.pathname === "/api/analytics") {
      events.push(request.postDataJSON());
      return route.fulfill({ status: 204 });
    }
    if (url.pathname === "/api/evaluate") {
      evaluations.push(request.postDataJSON());
      return route.fulfill({ json: preview, headers: { "x-growth-attempt": crypto.randomUUID() } });
    }
    if (url.pathname.startsWith("/api/")) {
      const mock = {
        "/api/account/summary": { signedIn: false, email: null, plan: "free", remainingEvaluations: 3, creditsBalance: 0 },
        "/api/account/preferences": { preferences: null },
        "/api/trial": { used: false, pending: false, result: null },
        "/api/workspace": { projects: [], assignments: [] },
      };
      return route.fulfill({ json: mock[url.pathname] ?? {} });
    }
    return request.method() === "GET" ? route.continue() : route.abort();
  });
  await context.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { document.documentElement.dataset.growthEnabled = "true"; });
  });
  const newTab = async () => {
    const tab = await context.newPage();
    tab.on("pageerror", error => errors.push(error.message));
    tab.setDefaultNavigationTimeout(90000);
    return tab;
  };
  const openArticle = async (tab, slug) => {
    const response = await tab.goto(base + "/blog/" + slug, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
    await tab.evaluate(() => document.fonts.ready);
  };
  const pasteEvents = () => events.filter(e => e.name.startsWith("blog_paste_")).map(e => {
    assert.deepEqual(Object.keys(e).sort(), ["id", "name"]);
    return e.name;
  });
  const waitForEditor = async tab => {
    await tab.waitForURL(url => url.pathname === "/workspace" && !url.searchParams.has("start"));
    await tab.locator("#rubric-checker fieldset:enabled").first().waitFor();
    await tab.waitForLoadState("networkidle");
  };
  const page = await newTab();
  const link = page.locator("article a[data-blog-paste]");
  for (const [slug, label] of articles) {
    await openArticle(page, slug);
    assert.equal(await page.getByRole("link", { name: label, exact: true }).count(), 1);
    assert.equal(await link.getAttribute("href"), entry);
    for (const width of [320, 1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug);
      const box = await link.boundingBox();
      assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= width, slug + " target");
      if (width === 390) {
        console.log(slug, "paste link at", Math.round(box.y), "px");
        assert.ok(box.y >= 0 && box.y + box.height <= 844, slug + " entry above fold");
      }
    }
  }
  await openArticle(page, articles[0][0]);
  await page.screenshot({ path: ".next/blog-conversion-390.png" });
  assert.deepEqual(pasteEvents(), []);
  await link.focus();
  await link.press("Enter");
  await waitForEditor(page);
  await page.waitForFunction(() => document.activeElement?.id === "assignment-entry-control" && document.activeElement.tagName === "TEXTAREA");
  const input = page.locator("textarea#assignment-entry-control");
  assert.equal(await input.inputValue(), "");
  assert.ok(await page.getByText("General criteria", { exact: true }).isVisible());
  const field = await input.boundingBox();
  assert.ok(field.y >= 0 && field.y < 844, "Paste field in view");
  await page.screenshot({ path: ".next/blog-editor-390.png" });
  assert.deepEqual(pasteEvents(), ["blog_paste_clicked", "blog_paste_ready"]);
  const text = "Our sample covers two downtown streets. These streets have uninterrupted sidewalks.\n\nThat access helps explain why residents chose to walk to the library.";
  await input.fill(text);
  assert.equal(evaluations.length, 0);
  await page.getByRole("button", { name: "Get my free summary", exact: true }).click();
  await page.getByRole("button", { name: "Sign up to see criterion feedback", exact: true }).waitFor();
  assert.equal(evaluations.length, 1);
  assert.equal(evaluations[0].rubricSource, "general");
  assert.equal(evaluations[0].assignmentText, text);
  await page.close();

  const draft = await newTab();
  await draft.goto(base + "/workspace?start=practice-paragraph&from=blog-paragraph-rubric#rubric-checker");
  await waitForEditor(draft);
  const rubric = draft.getByPlaceholder("Paste rubric text here", { exact: true });
  const assignment = draft.getByPlaceholder("Paste assignment text here", { exact: true });
  await rubric.fill("My existing rubric");
  await assignment.fill("My existing paragraph");
  await draft.waitForFunction(() => JSON.parse(sessionStorage.getItem("rubricheck_evaluation_draft_v1") || "{}").assignmentText === "My existing paragraph");
  await openArticle(draft, articles[1][0]);
  await draft.locator("a[data-blog-paste]").click();
  await waitForEditor(draft);
  assert.equal(await rubric.inputValue(), "My existing rubric");
  assert.equal(await assignment.inputValue(), "My existing paragraph");
  assert.deepEqual(pasteEvents(), ["blog_paste_clicked", "blog_paste_ready", "blog_paste_clicked"]);
  await draft.close();

  const returning = await newTab();
  await returning.route("**/api/trial", async route => {
    await returning.waitForFunction(() => sessionStorage.getItem("rubricheck_evaluation_draft_v1") !== null);
    return route.fulfill({ json: { used: true, pending: false, result: preview } });
  });
  await returning.goto(base + entry);
  await returning.waitForURL(url => !url.searchParams.has("start"));
  await returning.waitForFunction(() => sessionStorage.getItem("rubricheck_pending_trial") === "1");
  const unchanged = await returning.evaluate(() => JSON.parse(sessionStorage.getItem("rubricheck_evaluation_draft_v1")));
  assert.equal(unchanged.rubricMode, "file");
  assert.equal(unchanged.assignmentMode, "file");
  await returning.close();

  await context.addCookies([{ name: "rubricheck_analytics", value: "denied", url: base }]);
  const optedOut = await newTab();
  await openArticle(optedOut, articles[2][0]);
  await optedOut.locator("a[data-blog-paste]").click();
  await waitForEditor(optedOut);
  assert.equal(await optedOut.locator("textarea#assignment-entry-control").inputValue(), "");
  assert.deepEqual(pasteEvents(), ["blog_paste_clicked", "blog_paste_ready", "blog_paste_clicked"]);
  assert.equal(evaluations.length, 1);
  assert.deepEqual(errors, []);
  console.log("PASS 6 articles at 3 widths, keyboard, manual preview, draft and delayed preview recovery, analytics opt-out");
} finally {
  await browser.close();
}
