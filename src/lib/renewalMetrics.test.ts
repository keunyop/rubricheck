import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type Stripe from "stripe";

const email = "renewal@example.invalid";
let owner = email;
let available = true;
const sets = new Map<string, Map<string, number>>();
const redis = {
  async eval(_script: string, keys: string[], [member, step, at]: [string, number, number]) {
    if (!available) throw new Error("offline");
    for (const key of keys) if (!sets.has(key)) sets.set(key, new Map());
    const shown = sets.get(keys[0])!;
    if (step === 4 && !shown.has(member)) return 0;
    if (!shown.has(member)) shown.set(member, at);
    const map = sets.get(keys[step - 1])!;
    if (!map.has(member)) map.set(member, at);
    return 1;
  },
  async zrange(key: string) {
    if (!available) throw new Error("offline");
    return Array.from(sets.get(key) ?? []).flat();
  },
};
mock.module("@upstash/redis", { namedExports: { Redis: { fromEnv: () => redis } } });
mock.module("./creditSession.ts", { namedExports: { getCreditEmailFromCookie: () => owner } });
const { noticeReceipt, verifyReceipt, recordInvoiceOpen, recordRestoredRenewal, readRenewalMetrics, summarizeRenewals } = await import("./renewalMetrics");
const { POST } = await import("../../app/api/billing/notice/route");
const request = (headers = {}) => new Request("https://example.invalid/api/billing/notice", {
  method: "POST", headers: { origin: "https://example.invalid", ...headers },
});

test("measurement respects consent and account binding, deduplicates and requires matching paid and active renewal", async t => {
  const old = process.env;
  process.env = { ...old, GROWTH_ANALYTICS_ENABLED: "true", GROWTH_HASH_SECRET: "test-only",
    SUPABASE_URL: "https://example.invalid", SUPABASE_SERVICE_ROLE_KEY: "dummy" };
  t.after(() => { process.env = old; });
  const receipt = noticeReceipt(request(), email, "in_synthetic")!;
  assert.ok(receipt);
  assert.doesNotMatch(receipt, /synthetic|@/);
  assert.equal(verifyReceipt(receipt, "wrong"), null);
  assert.equal(verifyReceipt(receipt + "0", email), null);
  assert.equal(noticeReceipt(request({ dnt: "1" }), email, "in_synthetic"), null);
  const view = { "x-renewal-receipt": receipt, "x-grading-block": "1" };
  await POST(request({ ...view, origin: "https://other.invalid" }));
  await POST(request({ ...view, "sec-gpc": "1" }));
  await POST(request({ ...view, cookie: "rubricheck_analytics=denied" }));
  owner = "other@example.invalid";
  await POST(request(view));
  owner = email;
  assert.equal(sets.size, 0);
  await POST(request(view));
  await POST(request(view));
  await recordInvoiceOpen(request(), "in_synthetic");
  const now = Date.now();
  const invoice = { id: "in_synthetic", billing_reason: "subscription_cycle", status: "paid", amount_paid: 1,
    status_transitions: { paid_at: Math.floor(now / 1000) + 1 } } as Stripe.Invoice;
  const sub = { latest_invoice: invoice.id, status: "active" } as Stripe.Subscription;
  const report = () => readRenewalMetrics(now - 60000, now + 10000);
  await recordRestoredRenewal(invoice, { ...sub, status: "past_due" });
  await recordRestoredRenewal(invoice, { ...sub, latest_invoice: "in_new" });
  await recordRestoredRenewal({ ...invoice, billing_reason: "subscription_create" }, sub);
  await recordRestoredRenewal({ ...invoice, status: "open" }, sub);
  assert.equal((await report())?.all.restored, 0);
  await recordRestoredRenewal(invoice, sub);
  await recordRestoredRenewal(invoice, sub);
  const result = await report();
  assert.deepEqual(result?.grading, { shown: 1, opened: 1, restored: 1, restoredAfterOpen: 1, rate: 1 });
  assert.deepEqual(result?.all, result?.grading);
  available = false;
  await recordInvoiceOpen(request(), invoice.id!);
  assert.equal(await report(), null);
});

test("time windows, automatic retries, unpaid notices and separate grading cohorts", () => {
  const result = summarizeRenewals([
    ["a", 5000, null, null, 9000],
    ["b", 7000, 8000, 8100, null],
    ["c", 3000, 7500, 8100, 9100],
    ["d", 5000, 6000, 7000, 1000],
  ], 4000, 10000);
  assert.deepEqual(result.all, { shown: 2, opened: 1, restored: 1, restoredAfterOpen: 0, rate: 0.5 });
  assert.deepEqual(result.grading, { shown: 2, opened: 2, restored: 1, restoredAfterOpen: 1, rate: 0.5 });
  assert.equal(summarizeRenewals([], 0, 10000).all.rate, null);
});
