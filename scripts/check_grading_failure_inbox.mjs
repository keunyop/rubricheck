// Run against a local admin server configured with ADMIN_SECRET=local-inbox-test-only.
// Browser requests to all /api paths are synthetic; no real account, grade or store.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const url = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:38271");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol === "http:");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true });
const faults = [], offsets = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("pageerror", error => faults.push(error.message));
  const row = { id:"11111111-1111-4111-8111-111111111111", stage:"rubric_structuring", code:"RUBRIC_TOTAL_MISMATCH",
    mode:"standard", createdAt: Date.UTC(2026,0,1), expiresAt: Date.UTC(2026,0,8), captureStatus:"metadata_only", review:null };
  let phase="partial";
  await context.route("**/*", async route => {
    const req = route.request(), target = new URL(req.url());
    if (target.origin !== url.origin) return route.abort();
    if (!target.pathname.startsWith("/api/")) return route.continue();
    if (req.method() !== "GET") { faults.push("Unexpected non-GET"); return route.abort(); }
    if (target.pathname === "/api/admin/grading-failures") {
      const offset = target.searchParams.get("offset");
      if (offset === null || [...target.searchParams].length !== 1) { faults.push("Unexpected non-list read"); return route.abort(); }
      offsets.push(offset);
      if (phase === "error") return route.fulfill({ status:503, json:{message:"Synthetic list unavailable."} });
      return route.fulfill({json: phase === "partial" && offset === "0" ? {items:[], nextOffset:20}
        : {items:phase === "empty" ? [] : [row], nextOffset:null}});
    }
    const stubs = {
      "/api/admin/dashboard":{summary:{},subscribers:[],pagination:{page:1,pageSize:25,total:0,totalPages:1}},
      "/api/admin/feedback":{items:[],nextOffset:null},
      "/api/admin/quizzes":target.searchParams.has("view") ? {items:[],total:0,limit:20,offset:0}:{totals:{},generation:{}},
      "/api/account/summary":{signedIn:false,email:null,plan:"free",remainingEvaluations:3,creditsBalance:0},
      "/api/account/preferences":{preferences:null},
    };
    return route.fulfill({json:stubs[target.pathname] ?? {}});
  });
  await context.addCookies([{name:"admin_secret",value:"local-inbox-test-only",url:url.origin}]);
  await page.goto(url.origin+"/admin");
  const panel = page.getByRole("region",{name:"Grading failures",exact:true});
  const older=panel.getByRole("button",{name:"Load older failures"}), select=panel.getByRole("combobox",{name:"Show reviews"});
  await older.waitFor();
  const before = await panel.innerText();
  const check=(predicate, name)=>{console.log((predicate?"PASS ":"FAIL ")+name);if(!predicate)faults.push(name);};
  check(!before.includes("No grading failures in the last 7 days.") && /older pages|older failures to check/i.test(before), "empty partial page never asserts no failures before later pages");
  const mounts=[...offsets]; // React Strict Mode may mount twice in next dev.
  assert.ok(mounts.length >= 1 && mounts.every(offset => offset === "0"), "no automatic pagination");
  await older.focus(); await page.keyboard.press("Enter"); await panel.getByText("RUBRIC_TOTAL_MISMATCH",{exact:true}).waitFor();
  assert.deepEqual(offsets,[...mounts,"20"]);
  await select.selectOption("closed"); await panel.getByText(/No closed reviews/i).waitFor();
  check(!/older pages may contain/i.test(await panel.innerText()),"exhausted filter does not suggest unavailable pages");
  phase="error";
  await panel.getByRole("button",{name:"Refresh failures"}).click(); await panel.getByRole("alert").waitFor();
  check(!/No closed reviews/i.test(await panel.innerText()),"failed refresh shows alert without stale no-match claim");
  phase="empty";
  await panel.getByRole("button",{name:"Retry loading failures"}).click();
  await panel.getByRole("alert").waitFor({state:"hidden"});
  check(/no retained grading failure records/i.test(await panel.innerText()),"successful empty list is described as retained records, not lifetime incidents");
  check(await older.count()===0,"no pager once exhausted");
  assert.deepEqual(offsets,[...mounts,"20","0","0"],"only explicit load, refresh and retry read metadata");
  assert.deepEqual(faults,[]);
} finally { await browser.close(); }
