import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let modulePath = process.env.PLAYWRIGHT_MODULE;
if (!modulePath && process.env.LOCALAPPDATA) {
  const links = join(process.env.LOCALAPPDATA, "ms-playwright", ".links");
  if (existsSync(links)) modulePath = readdirSync(links).map(name => readFileSync(join(links, name), "utf8").trim()).find(candidate => existsSync(candidate));
}
if (modulePath && !/\.m?js$/.test(modulePath)) modulePath = join(modulePath, "index.mjs");
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const timestamp = Date.now();
let items = Array.from({ length: 26 }, (_, i) => ({
  id: `11111111-1111-4111-8111-${String(i + 1).padStart(12, "0")}`,
  createdAt: timestamp - i * 1000, expiresAt: timestamp + 7 * 86400000 - i * 1000,
  stage: "rubric_structuring", code: "RUBRIC_STRUCTURE_FAILED", mode: "standard", captureStatus: i === 1 ? "metadata_only" : "complete",
  metadataAvailable: true, legacyMetadata: i === 0, originalsRetained: i !== 1, review: null, reviewCount: 0,
}));
const privateText = 'Original assignment <script>window.exposed = true</script>\nSecond line.';
const originalBytes = Buffer.from([0, 1, 255, 42]);
let failList = true, failReview = true, expired = false, detailReads = 0, deletes = 0, reviewWrites = 0;
await context.addCookies([{ name: "admin_secret", value: process.env.TEST_ADMIN_SECRET ?? "local-grading-failures-test", url: base }]);
await context.route("**/*", async route => {
  const request = route.request(), url = new URL(request.url());
  if (url.origin !== new URL(base).origin) return route.abort();
  if (!url.pathname.startsWith("/api/")) return route.continue();
  let json = {}, status = 200;
  if (url.pathname === "/api/admin/grading-failures") {
    if (request.method() === "POST") {
      reviewWrites++;
      const { id, ...input } = request.postDataJSON();
      assert.deepEqual(Object.keys(input).sort(), ["decision", "evidence", "observation", "reason"]);
      const item = items.find(item => item.id === id);
      if (failReview) { status = 503; json = { message: "Could not record the disposition. Retry the same decision safely." }; }
      else if (item.review) { status = 409; json = { message: "A terminal disposition has already been recorded." }; }
      else { item.review = { id, ...input, stage: item.stage, code: item.code, createdAt: timestamp }; item.reviewCount = 1; json = { ok: true, review: item.review }; }
    } else if (request.method() === "DELETE") {
      deletes++; items = items.filter(item => item.id !== request.postDataJSON().id); json = { ok: true };
    } else if (url.searchParams.has("id")) {
      const item = items.find(item => item.id === url.searchParams.get("id"));
      if (url.searchParams.get("metadata") === "1") return route.fulfill({ json: item });
      if (url.searchParams.get("review") === "1") return route.fulfill({ json: { review: item.review } });
      detailReads++;
      if (expired || !item) { status = 404; json = { message: "This record has expired or was deleted." }; }
      else if (url.searchParams.has("file")) return route.fulfill({ body: originalBytes, headers: { "content-type": "application/octet-stream", "content-disposition": 'attachment; filename="assignment.pdf"' } });
      else {
        json = { ...item, accountEmail: "synthetic-private@example.com", requestId: "private-request", language: "en", inputs: { rubricSource: "provided", rubricId: null, rubricText: "Holistic rubric", assignmentText: item.captureStatus === "complete" ? privateText : null, assignmentInstructions: "", extractedRubricText: null, extractedAssignmentText: null },
          files: [{ field: "assignment", name: "assignment.pdf", type: "application/pdf", size: originalBytes.length }], structureModel: "test-model", evaluationModel: "test-model", deployment: "test-revision", captureNote: item.captureStatus === "metadata_only" ? "Collection limit reached; only metadata was retained." : null };
      }
    } else if (failList) { status = 503; json = { message: "Unable to load grading failures. Please retry." }; }
    else {
      const offset = Number(url.searchParams.get("offset") ?? 0);
      json = { items: items.slice(offset, offset + 25), nextOffset: items.length > offset + 25 ? offset + 25 : null };
    }
  } else if (url.pathname === "/api/admin/feedback") json = { items: [], nextOffset: null };
  else if (url.pathname === "/api/admin/dashboard") json = { summary: {}, subscribers: [] };
  else if (url.pathname === "/api/admin/quizzes") json = {
    generatedAt: new Date(timestamp).toISOString(), coverage: "complete", scannedAccounts: 0, scannedRecords: 0,
    totals: { users: 0, quizzes: 0, questions: 0, attempts: 0, completedAttempts: 0, reviewAttempts: 0 },
    generation: { completed: 0, failed: 0, inProgress: 0, interrupted: 0 },
  };
  else if (url.pathname === "/api/admin/growth") json = { enabled: false };
  else if (url.pathname === "/api/account/summary") json = { signedIn: true, email: "admin@example.com", plan: "free", creditsBalance: 0 };
  else if (url.pathname === "/api/account/preferences") json = { preferences: null };
  else if (url.pathname.startsWith("/api/growth/")) json = { ok: true };
  else throw new Error("Unexpected API: " + url.pathname);
  await route.fulfill({ status, json });
});
const pass = message => console.log("PASS " + message);
try {
  await page.goto(base + "/admin");
  const panel = page.getByRole("region", { name: "Grading failures", exact: true });
  await panel.getByRole("alert").waitFor();
  failList = false;
  await panel.getByRole("button", { name: "Retry loading failures" }).click();
  await panel.locator("article").first().waitFor();
  assert.equal(await panel.locator("article").count(), 25);
  assert.equal(detailReads, 0);
  assert.ok(!(await panel.innerText()).includes(privateText));
  assert.ok(!(await panel.innerText()).includes("synthetic-private@example.com"));
  await panel.getByRole("button", { name: "Load older failures" }).click();
  await panel.locator("article").nth(25).waitFor();
  assert.equal(await panel.locator("article").count(), 26);
  pass("failure inbox recovers from storage errors and paginates metadata without loading originals");

  const first = panel.locator("article").first();
  await first.getByRole("button", { name: "Review disposition" }).click();
  await first.getByRole("combobox", { name: /^Disposition\b/ }).selectOption("recovered");
  assert.equal(await first.getByRole("button", { name: "Record terminal disposition" }).isDisabled(), true);
  await first.getByRole("combobox", { name: /^Disposition\b/ }).selectOption("closed_without_recovery");
  await first.getByRole("combobox", { name: /^Reason\b/ }).selectOption("technical_failure");
  await first.getByRole("combobox", { name: /^Observation\b/ }).selectOption("rubric_total_mismatch_time_match");
  await first.getByRole("button", { name: "Record terminal disposition" }).click();
  await panel.getByRole("alert").waitFor();
  assert.equal(reviewWrites, 1);
  assert.equal(detailReads, 0);
  failReview = false;
  await first.getByRole("button", { name: "Record terminal disposition" }).click();
  await panel.getByRole("status").filter({ hasText: "Disposition recorded" }).waitFor();
  assert.equal(reviewWrites, 2);
  assert.equal(detailReads, 0);
  assert.equal(deletes, 0, "a disposition must not delete or fetch originals");
  await panel.getByLabel("Show reviews").selectOption("closed");
  assert.equal(await panel.locator("article").count(), 1);
  assert.ok((await panel.innerText()).includes("Closed without recovery"));
  assert.ok((await panel.innerText()).includes("rubric total mismatch time match"));
  assert.equal(await panel.getByRole("button", { name: "Review disposition" }).count(), 0);
  pass("evidence-gated terminal review survives a retry, remains visible as closed, and does not load or delete originals");

  await panel.getByLabel("Show reviews").selectOption("all");
  const originalId = items[0].id;
  await first.getByRole("button", { name: "Original archive", exact: true }).click();
  assert.equal(detailReads, 0, "opening original controls does not fetch sensitive data");
  await first.getByRole("button", { name: "Inspect originals", exact: true }).click();
  await first.getByText("Original assignment text", { exact: true }).waitFor();
  assert.ok((await first.innerText()).includes(privateText));
  assert.equal(await page.evaluate(() => window.exposed), undefined);
  const downloadPromise = page.waitForEvent("download");
  await first.getByRole("link", { name: "Download original", exact: true }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "assignment.pdf");
  assert.deepEqual(readFileSync(await download.path()), originalBytes);
  pass("details safely render original text and download exact original file bytes");

  await first.getByRole("button", { name: "Delete record" }).click();
  await first.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(deletes, 0);
  await first.getByRole("button", { name: "Delete record" }).click();
  await first.getByRole("button", { name: "Delete permanently" }).click();
  await panel.getByText("Record: " + originalId, { exact: true }).waitFor({ state: "hidden" });
  assert.equal(deletes, 1);
  pass("early deletion requires confirmation and refreshes the list");

  await panel.locator("article").first().getByRole("button", { name: "Original archive", exact: true }).click();
  await panel.locator("article").first().getByRole("button", { name: "Inspect originals", exact: true }).click();
  await panel.getByText("Collection limit reached; only metadata was retained.", { exact: true }).waitFor();
  assert.equal(await panel.getByRole("link", { name: "Download original", exact: true }).count(), 0);
  expired = true;
  await panel.locator("article").nth(1).getByRole("button", { name: "Original archive", exact: true }).click();
  await panel.locator("article").nth(1).getByRole("button", { name: "Inspect originals", exact: true }).click();
  await panel.getByText("This record has expired or was deleted.", { exact: false }).waitFor();
  pass("metadata-only and expired records have clear states and no unusable file links");
  expired = false;
  await panel.getByRole("button", { name: "Refresh failures" }).click();
  await panel.getByRole("button", { name: "Review disposition" }).first().waitFor();
  await panel.getByRole("button", { name: "Review disposition" }).first().click();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await panel.evaluate(element => element.scrollWidth <= element.clientWidth), true, `expanded metadata review fits ${width}px`);
  }
  await panel.screenshot({ path: ".next/grading-failures-mobile.png" });
  assert.deepEqual(errors, []);
  pass("admin failure panel fits a mobile viewport without browser errors");
} finally { await browser.close(); }
