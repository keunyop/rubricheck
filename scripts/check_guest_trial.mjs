import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw Error("Use a local server.");
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(120000);
await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
const errors = [];
const previewAttempt = "6df2a26b-cadd-435b-844e-5239c43388b7";
const previewViews = [];
page.on("pageerror", error => errors.push(error.message));
let signedIn = false, used = false, evaluations = 0, claims = 0, failNext = true, failClaim = true;
let codes = 0, verifications = 0, accountReads = 0, releaseSummary;
const summaryGate = new Promise(resolve => { releaseSummary = resolve; });
let releaseEvaluation;
const evaluationGate = new Promise(resolve => { releaseEvaluation = resolve; });
const preview = { guest_preview: true, title: "My essay", overall_range: [70, 80], summary: "Your argument is clear, but it needs better evidence." };
const result = { ...preview, guest_preview: undefined, evaluation_id: "33f33715-5c6a-4f84-bb24-79cff24e3171", access_tier: "free", top_improvements: ["Connect the evidence in paragraph two to your claim about school start times. Explain how the survey supports your conclusion and mention one limitation."],
  criteria: Array.from({ length: 8 }, (_, i) => ({
    name: "Evidence " + (i + 1), max_score: 12.5, score: 9, estimated_range: [8.75, 10],
    feedback: i === 0 ? "Only signed-in users see this criterion." : "Explain which part of the claim your source supports.",
    detailed_breakdown_locked: true,
  })) };
await context.route("**/api/**", async route => {
  const req = route.request(), path = new URL(req.url()).pathname;
  let json = {}, status = 200;
  if (path === "/api/analytics") {
    const event = req.postDataJSON();
    if (event.name === "evaluation_result_viewed" && !event.evaluation) previewViews.push(event.attempt);
    return route.fulfill({ status: 204 });
  }
  if (path === "/api/account/summary") {
    if (signedIn && ++accountReads <= 2) {
      await summaryGate;
      status = 503;
    } else json = { signedIn, email: signedIn ? "student@example.com" : null, plan: "free", remainingEvaluations: 3, creditsBalance: 0 };
  }
  else if (path === "/api/account/preferences") json = { preferences: null };
  else if (path === "/api/quizzes") json = { quizzes: [], jobs: [], access: { pro: false, used: 0, reserved: 0, remaining: 10 }, workspace: { projects: [], assignments: [] } };
  else if (path === "/api/entitlement") json = { plan: "free", status: "needs_restore" };
  else if (path === "/api/comparison-images") json = { images: [] };
  else if (path === "/api/trial" && req.method() === "GET") json = { used, pending: false, result: used && !signedIn ? preview : null };
  else if (path === "/api/trial") {
    claims++;
    if (failClaim) { failClaim = false; status = 503; json = { message: "Could not open your preview. Please retry." }; }
    else json = { result, mode: "standard" };
  }
  else if (path === "/api/evaluate") {
    evaluations++;
    if (failNext) await evaluationGate;
    if (failNext) { failNext = false; status = 504; json = { code: "OPENAI_TIMEOUT", message: "Please retry." }; }
    else {
      assert.equal(used, false);
      used = true;
      return route.fulfill({ json: preview, headers: { "x-growth-attempt": previewAttempt } });
    }
  }
  else if (path === "/api/entitlement/restore/start") { codes++; json = { ok: true }; }
  else if (path === "/api/entitlement/restore/verify") { verifications++; signedIn = true; json = { ok: true, status: "signed_in", plan: "free" }; }
  else if (path === "/api/workspace") json = req.method() === "GET" ? { projects: [], assignments: [] } : { ok: true };
  else if ((path.startsWith("/api/evaluations/") || path.startsWith("/api/workspace/assignments/"))) json = { result, mode: "standard" };
  else throw Error("Unexpected API: " + path);
  await route.fulfill({ status, json });
});
const pass = message => console.log("PASS " + message);
try {
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.dataset.growthEnabled = "true";
  }));
  await page.goto(base + "/workspace");
  await page.getByRole("button", { name: "Get my free summary", exact: true }).waitFor();
  assert.equal(await page.getByText("3 free checks · No card required", { exact: true }).count(), 0);
  assert.equal(await page.getByText("Get one free Evaluation Summary before signing up.", { exact: false }).count(), 0);
  const choices = page.getByRole("region", { name: "Try RubriCheck", exact: true });
  const sampleChoice = choices.getByRole("button", { name: "Try a sample", exact: true });
  const ownChoice = choices.getByRole("button", { name: "Try your own assignment", exact: true });
  assert.equal(await ownChoice.getAttribute("aria-pressed"), "true");
  assert.equal(await sampleChoice.getAttribute("aria-pressed"), "false");
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await choices.scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const sampleBox = await sampleChoice.boundingBox(), ownBox = await ownChoice.boundingBox();
    assert.ok(sampleBox.height >= 44 && ownBox.height >= 44);
    assert.ok(sampleBox.x >= 0 && ownBox.x + ownBox.width <= width);
    const choicesBox = await choices.boundingBox();
    if (choicesBox.width > 600) {
      assert.equal(sampleBox.y, ownBox.y);
      assert.ok(sampleBox.x + sampleBox.width < ownBox.x);
    } else {
      assert.ok(sampleBox.y + sampleBox.height < ownBox.y);
    }
    if (width === 1440) await page.screenshot({ path: ".next/guest-choices-desktop.png", animations: "disabled" });
    if (width === 390 || width === 320) {
      await choices.screenshot({ path: ".next/guest-choices-" + width + ".png", animations: "disabled" });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await sampleChoice.focus();
  await page.keyboard.press("Space");
  await page.getByRole("region", { name: "Sample evaluation", exact: true }).waitFor();
  assert.equal(await sampleChoice.getAttribute("aria-pressed"), "true");
  assert.equal(await ownChoice.getAttribute("aria-pressed"), "false");
  assert.equal(await sampleChoice.evaluate(element => element === document.activeElement), true);
  assert.equal(await sampleChoice.evaluate(element => getComputedStyle(element).outlineStyle), "solid");
  await page.keyboard.press("Tab");
  assert.equal(await ownChoice.evaluate(element => element === document.activeElement), true);
  await page.keyboard.press("Enter");
  await page.locator("#rubric-checker").waitFor({ state: "visible" });
  assert.equal(await ownChoice.getAttribute("aria-pressed"), "true");
  assert.equal(evaluations, 0);
  pass("choice cards fit desktop, tablet and mobile, and switch with keyboard focus and selection state");
  await page.getByRole("button", { name: "Try a sample", exact: true }).click();
  const sample = page.getByRole("region", { name: "Sample evaluation", exact: true });
  await sample.waitFor();
  await sample.getByRole("region", { name: "Sample essay" }).waitFor();
  await sample.getByRole("region", { name: "Sample rubric" }).waitFor();
  await sample.getByRole("heading", { name: "Evaluation Summary" }).waitFor();
  assert.equal(await page.getByText("Explore a short essay, its rubric, and an example result.", { exact: false }).count(), 0);
  const criteria = sample.getByRole("region", { name: "Evaluation Criteria", exact: true });
  assert.equal(await criteria.getByRole("article").count(), 3);
  await criteria.getByRole("heading", { name: "Evidence", exact: true }).waitFor();
  assert.equal(await page.locator("#rubric-checker").isVisible(), false);
  assert.equal(evaluations, 0);
  await sample.getByRole("region", { name: "Sample result" }).screenshot({ path: ".next/guest-sample-desktop.png", animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await criteria.scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await criteria.screenshot({ path: ".next/guest-sample-mobile.png", animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  pass("sample opens essay, rubric and prepared result without an evaluation");
  const nextStep = sample.getByRole("button", { name: "Try your own assignment", exact: true });
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await nextStep.scrollIntoViewIfNeeded();
    const box = await nextStep.boundingBox();
    assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  await nextStep.locator("..").screenshot({ path: ".next/guest-next-step-mobile.png", animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  pass("sample next step stays readable and reachable on narrow screens");
  await sample.getByRole("button", { name: "Try your own assignment", exact: true }).click();
  const fileInputs = page.locator('#rubric-checker input[type="file"][multiple]');
  await fileInputs.nth(0).setInputFiles({ name: "rubric.txt", mimeType: "text/plain", buffer: Buffer.from("Evidence: 100 points.") });
  await fileInputs.nth(1).setInputFiles({ name: "draft.txt", mimeType: "text/plain", buffer: Buffer.from("My uploaded draft.") });
  await sampleChoice.click();
  await ownChoice.click();
  assert.deepEqual(await fileInputs.evaluateAll(inputs => inputs.map(input => Array.from(input.files, file => file.name))), [["rubric.txt"], ["draft.txt"]]);
  assert.equal(await page.getByText("rubric.txt", { exact: true }).count(), 1);
  assert.equal(await page.getByText("draft.txt", { exact: true }).count(), 1);
  await page.getByRole("button", { name: "Remove", exact: true }).first().click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  pass("switching choices preserves both uploaded files without starting an evaluation");
  await page.getByRole("button", { name: "Text", exact: true }).first().click();
  await page.getByRole("button", { name: "Text", exact: true }).nth(1).click();
  await page.getByPlaceholder("Paste rubric text here").fill("Evidence: 100 points.");
  const draft = page.getByPlaceholder("Paste assignment text here");
  const submit = page.getByRole("button", { name: "Get my free summary", exact: true });
  await draft.fill("x".repeat(40_001));
  const limitNotice = page.getByRole("status").filter({ hasText: "40,000" });
  await limitNotice.waitFor();
  assert.equal(await submit.isDisabled(), true);
  await page.locator("form").filter({ has: submit }).getByRole("button", { name: "Sign up for 3 free checks", exact: true }).click();
  await page.getByRole("dialog").getByRole("heading", { name: "Sign up or log in" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal((await draft.inputValue()).length, 40_001);
  await draft.fill("x".repeat(40_000));
  await limitNotice.waitFor({state: "hidden"});
  assert.equal(await submit.isEnabled(), true);
  assert.equal(evaluations, 0);
  pass("guest length check keeps the draft and offers signup before sending an oversized evaluation");
  await page.getByPlaceholder("Paste assignment text here").fill("My own assignment draft.");
  await page.getByRole("button", { name: "Try a sample", exact: true }).click();
  await sample.getByRole("button", { name: "Try your own assignment", exact: true }).click();
  assert.equal(await page.getByPlaceholder("Paste assignment text here").inputValue(), "My own assignment draft.");
  assert.equal(await page.getByPlaceholder("Paste rubric text here").inputValue(), "Evidence: 100 points.");
  pass("switching to sample preserves the user's draft and rubric");
  const guide = page.locator("details").filter({ hasText: "Your first check, in three steps" });
  await guide.locator("summary").click();
  const signup = guide.getByRole("button", { name: "Create free account", exact: true });
  await page.getByRole("button", { name: "Get my free summary", exact: true }).click();
  await choices.locator("button:disabled").first().waitFor();
  assert.equal(await sampleChoice.isDisabled(), true);
  assert.equal(await ownChoice.isDisabled(), true);
  assert.equal(await signup.isDisabled(), true);
  releaseEvaluation();
  await page.getByRole("button", { name: "Retry", exact: true }).waitFor();
  assert.equal(await sampleChoice.isEnabled(), true);
  assert.equal(await ownChoice.isEnabled(), true);
  assert.equal(await signup.isEnabled(), true);
  pass("choices are disabled during evaluation and re-enabled after failure");
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  const summary = page.getByRole("region", { name: "Your evaluation preview" });
  await summary.waitFor();
  assert.equal(evaluations, 2);
  assert.equal(await page.getByText("Only signed-in users see this criterion.").count(), 0);
  assert.equal(await page.getByText("Pro rewrite suggestion · Sample essay", { exact: true }).count(), 0);
  assert.equal(await summary.getByText("Top Improvements", { exact: true }).count(), 0);
  await summary.getByText("Sign up to see brief feedback on each criterion in this evaluation. Your preview is saved for 24 hours.", { exact: true }).waitFor();
  await summary.getByText("3 free checks · No card required", { exact: true }).waitFor();
  await summary.getByRole("button", { name: "Sign up to see criterion feedback", exact: true }).waitFor();
  const lockedCriteria = summary.getByRole("region", { name: "Locked evaluation criteria", exact: true });
  const backdrop = lockedCriteria.locator("[inert]");
  assert.equal(await backdrop.getAttribute("aria-hidden"), "true");
  assert.match(await backdrop.evaluate(element => getComputedStyle(element).filter), /blur/);
  await summary.getByText("Estimated Score Range", { exact: true }).waitFor();
  await summary.screenshot({ path: ".next/guest-summary-desktop.png", animations: "disabled" });
  assert.deepEqual(previewViews, [previewAttempt], "one live view, tied to the successful attempt");
  pass("real summary layout and blurred criteria backdrop keep protected feedback out of the DOM");
  await page.reload();
  await summary.waitFor();
  assert.equal(evaluations, 2);
  await page.getByRole("button", { name: "Sign up for 3 free checks", exact: true }).waitFor();
  pass("reload restores summary and keeps the preview consumed");
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const unlock = summary.getByRole("button", { name: "Sign up to see criterion feedback", exact: true });
    await unlock.scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    const backgroundBox = await backdrop.boundingBox(), buttonBox = await unlock.boundingBox();
    assert.ok(buttonBox.x >= backgroundBox.x && buttonBox.x + buttonBox.width <= backgroundBox.x + backgroundBox.width);
    assert.ok(buttonBox.y >= backgroundBox.y && buttonBox.y + buttonBox.height <= backgroundBox.y + backgroundBox.height);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await lockedCriteria.screenshot({ path: ".next/guest-summary-mobile.png", animations: "disabled" });
  assert.deepEqual(previewViews, [previewAttempt, undefined], "one restored view without a stale attempt");
  pass("signup overlay stays inside blurred criteria on tablet and narrow mobile screens");
  await summary.getByRole("button", { name: "Sign up to see criterion feedback", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Sign up to see brief feedback on each criterion. 3 free checks · No card required.", { exact: true }).waitFor();
  await dialog.getByLabel("Email", { exact: true }).fill("student@example.com");
  await dialog.getByRole("button", { name: /Send/ }).click();
  await dialog.getByPlaceholder("123456").fill("123456");
  await dialog.getByRole("button", { name: /Verify/ }).click();
  await summary.getByRole("status").filter({ hasText: "Opening feedback..." }).waitFor();
  assert.equal(await summary.getByRole("button", { name: /Sign up to see/ }).count(), 0);
  assert.equal(await summary.getByRole("button", { name: "Open criterion feedback" }).isDisabled(), true);
  releaseSummary();
  await summary.getByRole("alert").filter({ hasText: "Email verified" }).waitFor();
  assert.equal(accountReads, 2);
  assert.equal(claims, 0);
  assert.equal(await page.getByText("Only signed-in users see this criterion.").count(), 0);
  await summary.getByRole("button", { name: "Try again", exact: true }).click();
  await page.getByText("Could not open your preview. Please retry.", { exact: true }).waitFor();
  assert.equal(accountReads, 3);
  assert.equal(verifications, 1);
  assert.equal(codes, 1);
  pass("a slow or failed account read retries once and then recovers without another code");
  await summary.getByRole("button", { name: "Open criterion feedback", exact: true }).click();
  await page.getByRole("heading", { name: "Evaluation Summary", exact: true }).waitFor();
  await page.getByText("Only signed-in users see this criterion.").filter({ visible: true }).waitFor();
  assert.equal(evaluations, 2); assert.equal(claims, 2);
  assert.equal(await summary.count(), 0);
  assert.ok(page.url().includes("evaluation_id="));
  const improvements = page.getByRole("heading", { name: "Top Improvements" });
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "Top Improvements");
  const offer = page.getByRole("complementary", { name: "Revision report" });
  const pro = offer.getByRole("link", { name: /View Pro plans/ });
  const sampleLabel = offer.getByText("Pro rewrite suggestion · Sample essay", { exact: true });
  await sampleLabel.waitFor();
  assert.equal(await sampleLabel.count(), 1);
  assert.match(await offer.innerText(), /A later start could help students focus in class/);
  assert.match(await pro.innerText(), /Unlimited evaluations/);
  const credits = offer.getByRole("link", { name: /10 evaluations/ });
  assert.doesNotMatch(await credits.innerText(), /Rewrite suggestions/);
  assert.equal(await credits.getAttribute("href"), "/pricing?tab=topups&evaluation_id=" + result.evaluation_id);
  const firstBrief = page.getByText("Only signed-in users see this criterion.").filter({ visible: true });
  for (const item of [improvements, firstBrief, pro, credits]) {
    const box = await item.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 844);
  }
  assert.equal(await pro.getAttribute("href"), "/pricing?tab=pro&evaluation_id=" + result.evaluation_id);
  pass("a long claimed result shows the first criterion and both plans without scrolling");
  const plans = page.getByRole("link", { name: /Compare Pro and credits/ });
  for (const [width, height] of [[1280, 844], [320, 640], [375, 667], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const mobile = width < 768;
    assert.equal(await plans.count(), result.criteria.length - (mobile ? 1 : 0));
    if (mobile) {
      await improvements.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
      const briefBox = await firstBrief.boundingBox(), proBox = await pro.boundingBox(), creditBox = await credits.boundingBox();
      assert.ok(briefBox.y >= 0 && briefBox.y + briefBox.height <= proBox.y);
      assert.ok(proBox.y + proBox.height <= creditBox.y && creditBox.y + creditBox.height <= height);
      assert.ok(creditBox.y + creditBox.height <= (await sampleLabel.boundingBox()).y);
      assert.equal(await page.getByRole("heading", { name: /^Evidence [0-9]+$/ }).count(), result.criteria.length);
    }
    const link = plans.first();
    assert.equal(await link.getAttribute("href"), await pro.getAttribute("href"));
    assert.match(await link.innerText(), /Pro also includes rewrite suggestions/);
    assert.ok((await link.boundingBox()).height >= 44);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.getByText("Only signed-in users see this criterion.").filter({ visible: true }).count(), 1);
  }
  pass("signup and retry recover original criterion feedback without another evaluation");
  await page.reload();
  await page.getByText("Only signed-in users see this criterion.").filter({ visible: true }).waitFor();
  assert.equal(claims, 2); assert.equal(evaluations, 2);
  pass("claimed evaluation survives reload using existing account recovery");
  await plans.last().focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(base + "/pricing?tab=pro&evaluation_id=" + result.evaluation_id);
  await page.getByText(/Your score stays the same/).waitFor();
  pass("locked criterion links open pricing for the same free result with no new evaluation or checkout");
  const upgrade = page.getByRole("button", { name: "Upgrade to Pro", exact: true }).and(page.locator("button:not([aria-pressed])"));
  await upgrade.waitFor();
  assert.equal(await page.getByRole("button", { name: "Compare Pro options" }).count(), 0);
  await page.getByText("Renews automatically until canceled.", { exact: true }).waitFor();
  const payBox = await upgrade.boundingBox();
  assert.ok(payBox && payBox.y >= 0 && payBox.y + payBox.height <= 844);
  assert.equal(evaluations, 2);
  assert.equal(claims, 2);
  pass("the linked Pro price, renewal terms and checkout button fit the mobile viewport");
  // A fresh document may only have the pending marker, without a preview card.
  await page.evaluate(() => sessionStorage.setItem("rubricheck_pending_trial", "1"));
  failClaim = true;
  await page.goto(base + "/workspace");
  const retryClaim = page.getByRole("alert").getByRole("button", { name: "Open criterion feedback" });
  await retryClaim.click();
  await page.getByText("Only signed-in users see this criterion.").filter({ visible: true }).waitFor();
  assert.equal(await retryClaim.count(), 0);
  assert.deepEqual({ codes, verifications, evaluations, claims }, { codes: 1, verifications: 1, evaluations: 2, claims: 4 });
  pass("a failed pending preview on reload is recoverable even without a guest card");
  const editName = /^(Edit draft|Change file)$/;
  assert.equal(await page.getByRole("button", { name: editName }).count(), 0, "no binding to a restored preview");
  // The length warning offers signup before there is a preview to claim.
  for (const mode of ["blocked-file-store", "stale-text"]) {
    signedIn = used = false;
    const before = claims;
    const tab = await context.newPage();
    tab.on("pageerror", error => errors.push(error.message));
    const uploads = [];
    await tab.route("**/api/evaluate", route => {
      uploads.push(route.request().postDataBuffer().toString());
      return route.fulfill({ status: 400, json: { code: "INVALID_INPUT", message: "Test submission" } });
    });
    await tab.route("**/api/account/logout", route => {
      signedIn = false;
      return route.fulfill({ json: { ok: true } });
    });
    const file = mode === "blocked-file-store";
    if (file) await tab.addInitScript(() => {
      IDBFactory.prototype.open = () => { throw new Error("File storage unavailable"); };
    });
    await tab.goto(base + "/workspace");
    const form = tab.locator("#rubric-checker");
    const text = form.getByPlaceholder("Paste assignment text here");
    const instructions = form.getByPlaceholder("Paste the assignment question or instructions");
    if (file) {
      // setInputFiles bypasses disabled fieldsets. Wait for the same editor a visitor can use.
      await form.locator("fieldset:enabled").first().waitFor();
      await form.locator('input[type="file"][multiple]').first().setInputFiles({
        name: "grading.txt", mimeType: "text/plain", buffer: Buffer.from("Evidence: 70 points. Style: 30 points."),
      });
      await form.getByText("grading.txt", { exact: true }).waitFor();
    } else {
      await form.getByRole("button", { name: "No rubric", exact: true }).click();
    }
    await form.getByRole("button", { name: "Text", exact: true }).last().click();
    if (!file) {
      await text.fill("Earlier version");
      await tab.waitForFunction(() => JSON.parse(sessionStorage.getItem("rubricheck_evaluation_draft_v1") || "{}").assignmentText === "Earlier version");
      await tab.evaluate(() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === "rubricheck_evaluation_draft_v1") throw new Error("Quota exceeded");
          write.call(this, key, value);
        };
      });
      await instructions.fill("Compare two readings.");
    }
    const fullText = "x".repeat(40_000) + "!";
    await text.fill(fullText);
    await form.getByRole("button", { name: "Sign up for 3 free checks", exact: true }).click();
    const login = tab.getByRole("dialog");
    await login.getByLabel("Email", { exact: true }).fill("student@example.com");
    await login.getByRole("button", { name: /Send/ }).click();
    await login.getByPlaceholder("123456").fill("123456");
    await login.getByRole("button", { name: /Verify/ }).click();
    const grade = form.getByRole("button", { name: "Grade my assignment", exact: true });
    await grade.waitFor();
    await tab.getByText("Your graded assignments appear here.", { exact: true }).first().waitFor();
    assert.equal(await text.inputValue() === fullText, true, "preserve the latest text across signup");
    if (file) assert.equal(await form.getByText("grading.txt", { exact: true }).count(), 1, "retain the live rubric file");
    else assert.equal(await instructions.inputValue(), "Compare two readings.");
    assert.equal(uploads.length, 0);
    assert.equal(claims, before);
    await Promise.all([tab.waitForResponse("**/api/evaluate"), grade.click()]);
    assert.equal(uploads.length, 1);
    assert.ok(uploads[0].includes(fullText));
    assert.ok(uploads[0].includes(file ? "Evidence: 70 points. Style: 30 points." : "Compare two readings."));
    await text.fill("Signed-in changes");
    await tab.getByRole("button", { name: "Open account menu" }).click();
    await tab.getByRole("button", { name: "Log out", exact: true }).click();
    await form.getByRole("button", { name: "Get my free summary", exact: true }).waitFor();
    assert.equal(await form.getByText("grading.txt", { exact: true }).count(), 0);
    assert.ok(!await text.count() || (await text.inputValue()) !== "Signed-in changes");
    await tab.close();
    pass("pre-preview signup preserves live inputs and logout isolates edits: " + mode);
  }
  for (const mode of ["text", "file", "changed", "blocked-text", "blocked-file"]) {
    const blocked = mode.startsWith("blocked-");
    const isFile = mode.endsWith("file");
    signedIn = used = false;
    const before = evaluations;
    const tab = await context.newPage();
    let claimedViews = 0;
    // Intercept requests locally. A request alone does not prove that a
    // restored view passed the database's completed-result check.
    await tab.route("**/api/analytics", route => {
      const event = route.request().postDataJSON();
      if (event.name === "evaluation_result_viewed" && event.evaluation === result.evaluation_id) claimedViews++;
      return route.fulfill({ status: 204 });
    });
    tab.on("pageerror", error => errors.push(error.message));
    if (blocked) {
      await tab.addInitScript(() => {
        Storage.prototype.setItem = () => { throw new Error("storage unavailable"); };
      });
    }
    await tab.setViewportSize({ width: 375, height: 667 });
    await tab.goto(base + "/workspace");
    await tab.evaluate(() => { document.documentElement.dataset.growthEnabled = "true"; });
    const form = tab.locator("#rubric-checker");
    const text = tab.getByPlaceholder("Paste assignment text here");
    const rubric = tab.getByPlaceholder("Paste rubric text here");
    if (isFile) {
      await form.locator("fieldset:enabled").first().waitFor();
      const inputs = form.locator('input[type="file"][multiple]');
      for (const [i, name] of ["rubric.txt", "draft.txt"].entries()) {
        await inputs.nth(i).setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("Evidence: 100 points.") });
        await form.getByText(name, { exact: true }).waitFor();
      }
    } else {
      await form.getByRole("button", { name: "Text", exact: true }).first().click();
      await form.getByRole("button", { name: "Text", exact: true }).nth(1).click();
      await rubric.fill("Evidence: 100 points.");
      await text.fill("My first draft");
    }
    await form.getByRole("button", { name: "Get my free summary", exact: true }).click();
    const unlock = tab.getByRole("button", { name: "Sign up to see criterion feedback", exact: true });
    await unlock.waitFor();
    if (mode === "changed") await text.fill("An unrelated draft");
    await unlock.click();
    const login = tab.getByRole("dialog");
    await login.getByLabel("Email", { exact: true }).fill("student@example.com");
    await login.getByRole("button", { name: /Send/ }).click();
    await login.getByPlaceholder("123456").fill("123456");
    await login.getByRole("button", { name: /Verify/ }).click();
    const feedback = tab.getByText("Only signed-in users see this criterion.").filter({ visible: true });
    await feedback.waitFor();
    const edit = tab.getByRole("button", { name: editName });
    const priorities = tab.getByRole("heading", { name: "3 ways to improve this draft" });
    if (mode === "changed") {
      assert.equal(await edit.count(), 0);
      assert.equal(await priorities.count(), 0);
    } else {
      await edit.waitFor();
      await priorities.waitFor();
      if (blocked) {
        const pro = tab.getByRole("link", { name: /View Pro plans/ });
        const credits = tab.getByRole("link", { name: /10 evaluations/ });
        const criterion = tab.getByRole("link", { name: /Compare Pro and credits/ }).first();
        for (const link of [pro, credits, criterion]) {
          assert.equal(await link.getAttribute("target"), "_blank");
          assert.equal(await link.getAttribute("rel"), "noopener");
        }
        const popup = tab.waitForEvent("popup");
        await (isFile ? credits : pro).click();
        const pricing = await popup;
        await pricing.waitForURL(base + "/pricing?tab=" + (isFile ? "topups" : "pro") + "&evaluation_id=" + result.evaluation_id);
        await pricing.close();
        assert.equal(new URL(tab.url()).pathname, "/workspace");
      }
      assert.equal(await form.isVisible(), false);
      assert.ok((await edit.boundingBox()).height >= 44);
      await edit.click();
      await form.waitFor({ state: "visible" });
      assert.equal(new URL(tab.url()).searchParams.has("evaluation_id"), false);
      if (!isFile) {
        assert.equal(await text.inputValue(), "My first draft");
        assert.equal(await rubric.inputValue(), "Evidence: 100 points.");
        await tab.waitForFunction(() => document.activeElement?.getAttribute("aria-labelledby") === "assignment-input-title");
        if (mode === "text") {
          await text.fill("   ");
          await form.getByRole("button", { name: "Grade my assignment", exact: true }).click();
          await form.locator("#assignment-required").waitFor();
          await tab.waitForFunction(() => document.activeElement?.id === "assignment-entry-control");
          assert.ok(await feedback.isVisible(), "local validation keeps the last result in the editor");
          assert.equal(evaluations, before + 1);
        }
        await text.fill("My revised draft");
      } else {
        for (const file of ["rubric.txt", "draft.txt"]) await form.getByText(file, { exact: true }).waitFor();
        await tab.waitForFunction(() => document.activeElement?.textContent?.trim() === "Choose File");
      }
      assert.ok(await feedback.isVisible());
      const plan = tab.getByRole("link", { name: /View Pro plans/ });
      assert.equal(await plan.getAttribute("href"), "/pricing?tab=pro&evaluation_id=" + result.evaluation_id);
      if (!blocked) {
        await plan.click();
        await tab.waitForURL(base + "/pricing?tab=pro&evaluation_id=" + result.evaluation_id);
        await tab.getByText(/Your score stays the same/).waitFor();
      }
      assert.equal(claimedViews, 1, "opening the editor does not count as another result view");
    }
    assert.equal(evaluations, before + 1, "editing never evaluates again");
    await tab.close();
    pass("same-tab preview revision: " + mode);
  }
  {
    signedIn = used = false;
    const tab = await context.newPage();
    tab.on("pageerror", error => errors.push(error.message));
    const requests = [];
    await tab.route("**/api/evaluate", route => {
      requests.push(route.request().postData());
      return route.fulfill({ json: preview });
    });
    await tab.setViewportSize({ width: 320, height: 680 });
    await tab.goto(base + "/workspace");
    const form = tab.locator("#rubric-checker");
    const assignment = form.locator('[aria-labelledby="assignment-input-title"]').first();
    const submit = form.getByRole("button", { name: "Get my free summary", exact: true });
    await submit.click();
    await form.locator("#rubric-required").waitFor();
    await tab.waitForFunction(() => document.activeElement?.id === "rubric-entry-control");
    await form.getByRole("button", { name: "No rubric", exact: true }).click();
    await submit.click();
    await form.locator("#assignment-required").waitFor();
    await tab.waitForFunction(() => document.activeElement?.id === "assignment-entry-control");
    const upload = (name, value) => assignment.locator('input[type="file"][multiple]').setInputFiles({
      name, mimeType: "text/plain", buffer: Buffer.from(value),
    });
    await upload("blank.TXT", " \n\t ");
    await submit.click();
    await form.getByText(/This file is empty/).waitFor();
    await upload("long.txt", "x".repeat(40001));
    await submit.click();
    const shorter = form.getByRole("button", { name: "Paste a shorter section", exact: true });
    await shorter.waitFor();
    assert.equal(await submit.isDisabled(), true);
    assert.ok((await shorter.boundingBox()).height >= 44);
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await shorter.click();
    const editor = assignment.getByPlaceholder("Paste assignment text here");
    await tab.waitForFunction(() => document.activeElement?.id === "assignment-entry-control");
    await assignment.getByText(/Only the pasted text/).waitFor();
    const excerpt = "A short section I chose to check.";
    await editor.fill(excerpt);
    await assignment.getByRole("button", { name: "File", exact: true }).click();
    await assignment.getByText("long.txt", { exact: true }).waitFor();
    assert.equal(await submit.isDisabled(), true);
    await shorter.click();
    assert.equal(await editor.inputValue(), excerpt);
    assert.equal(requests.length, 0, "no automatic checks or uploads while fixing a draft");
    await submit.click();
    await tab.getByText(preview.summary, { exact: true }).first().waitFor();
    assert.equal(requests.length, 1);
    const body = JSON.parse(requests[0]);
    assert.equal(body.assignmentText, excerpt);
    assert.equal(body.rubricSource, "general");
    assert.equal(body.assignment, undefined);
    await tab.close();
    pass("missing fields, blank text file and reversible excerpt with one manual preview");
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }

