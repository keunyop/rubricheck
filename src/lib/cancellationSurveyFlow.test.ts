import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { NextRequest } from "next/server";
import { CREDIT_SESSION_COOKIE_NAME, createCreditSessionToken } from "./creditSession";

const entries = new Map<string, unknown>();
let redisOffline = false;
let customer = "cus_synthetic";
let returnUrl = "";
let state: Record<string, unknown>;
const identity = "cancel-fixture@example.invalid";
const prorationFixture = {
  id: "sub_synthetic", customer: "cus_synthetic", status: "trialing",
  items: { data: [{ price: { lookup_key: "pro_monthly_usd_v1" } }] },
  cancel_at: null, canceled_at: null, cancel_at_period_end: false,
};
function reset() {
  entries.clear();
  redisOffline = false;
  customer = "cus_synthetic";
  returnUrl = "";
  state = { ...prorationFixture };
  process.env.ENTITLEMENT_SESSION_SECRET = "isolated-local-cancel-survey";
  process.env.BILLING_CANCEL_SURVEY_ENABLED = "1";
  process.env.NEXT_PUBLIC_APP_URL = "https://rubricheck.test";
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
}
mock.module("@upstash/redis", { namedExports: { Redis: class {
  constructor() { if (redisOffline) throw new Error("test-store-unavailable"); }
  async get(key: string) { return entries.get(key) ?? null; }
  async set(key: string, value: unknown, options: { nx?: boolean }) {
    if (options.nx && entries.has(key)) return null;
    entries.set(key, value);
    return "OK";
  }
  async exists(key: string) { return Number(entries.has(key)); }
} } });
mock.module("./stripeServer.ts", { namedExports: {
  findManageableProCustomerIdByEmail: async () => customer,
  getStripeClient: () => ({
    subscriptions: { list: async () => ({ data: [state], has_more: false }), retrieve: async () => state },
    billingPortal: { sessions: { create: async (args: { return_url: string }) => {
      returnUrl = args.return_url; return { url: "https://billing.stripe.com/p/session/test-fixture" };
    } } },
  }),
} });
const { beginCancellationSurvey, canShowCancellationSurvey, CANCEL_SURVEY_COOKIE } = await import("./cancellationSurveyServer");
const { POST: answer } = await import("../../app/billing/cancellation-feedback/answer/route");
const { POST: portal } = await import("../../app/api/billing/portal/route");

function confirm(override: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  state = { ...state, canceled_at: now, cancel_at: now + 600, cancellation_details: { reason: "cancellation_requested" }, ...override };
}
function accountCookie(email = identity) {
  return CREDIT_SESSION_COOKIE_NAME + "=" + createCreditSessionToken({ email });
}
function submit(body: string, token?: string | null, email = identity, site = "same-origin") {
  return new NextRequest("https://rubricheck.test/billing/cancellation-feedback/answer", {
    method: "POST", body,
    headers: { cookie: accountCookie(email) + (token ? "; " + CANCEL_SURVEY_COOKIE + "=" + token : ""), "sec-fetch-site": site,
      "content-type": "application/x-www-form-urlencoded" },
  });
}

test("portal works unchanged without flag or feedback storage; otherwise it sets a scoped, HttpOnly return cookie", async () => {
  reset();
  const req = new Request("https://rubricheck.test/api/billing/portal", { method: "POST", headers: { cookie: accountCookie() } });
  process.env.BILLING_CANCEL_SURVEY_ENABLED = "0";
  let response = await portal(req);
  assert.equal(response.status, 200);
  assert.equal(returnUrl, "https://rubricheck.test/pricing");
  assert.equal(response.headers.get("set-cookie"), null);
  process.env.BILLING_CANCEL_SURVEY_ENABLED = "1";
  redisOffline = true;
  response = await portal(req);
  assert.equal(response.status, 200);
  assert.equal(returnUrl, "https://rubricheck.test/pricing");
  redisOffline = false;
  response = await portal(req);
  assert.equal(response.status, 200);
  assert.equal(returnUrl, "https://rubricheck.test/billing/cancellation-feedback");
  assert.match(response.headers.get("set-cookie") ?? "", /Path=\/billing\/cancellation-feedback.*Secure.*HttpOnly.*SameSite=lax/i);
});
test("abandonment, no token, changed account, changed Stripe owner and hosted response are excluded", async () => {
  reset();
  const token = await beginCancellationSurvey(identity, customer);
  assert.ok(token);
  assert.equal(await canShowCancellationSurvey(identity, token), false);
  confirm();
  assert.equal(await canShowCancellationSurvey(identity), false);
  assert.equal(await canShowCancellationSurvey("different@example.invalid", token), false);
  assert.equal(await canShowCancellationSurvey(identity, token), true);
  state.customer = "cus_wrong";
  assert.equal(await canShowCancellationSurvey(identity, token), false);
  state.customer = customer;
  state.cancellation_details = { reason: "cancellation_requested", feedback: "too_expensive" };
  assert.equal(await canShowCancellationSurvey(identity, token), false);
});
test("only a valid answer is stored once; cross-site submission rejected, replay holds the first answer", async () => {
  reset();
  const token = await beginCancellationSurvey(identity, customer);
  assert.ok(token);
  confirm();
  assert.equal((await answer(submit("reason=price", token, identity, "cross-site"))).status, 403);
  assert.equal((await answer(submit("reason=price", null))).status, 401);
  assert.equal((await answer(submit("reason=price&reason=other", token))).status, 400);
  assert.equal((await answer(submit("reason=" + "x".repeat(300), token))).status, 400);
  const response = await answer(submit("reason=price", token));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/pricing");
  assert.equal((await answer(submit("reason=other", token))).status, 303);
  const rows = [...entries.entries()].filter(([key]) => key.includes(":response:"));
  assert.equal(rows.length, 1);
  assert.equal((rows[0][1] as { reason: string }).reason, "price");
  assert.equal(await canShowCancellationSurvey(identity, token), false);
});
test("skip and a temporary feedback-store failure never re-open cancellation", async () => {
  reset();
  const token = await beginCancellationSurvey(identity, customer);
  assert.ok(token);
  confirm();
  redisOffline = true;
  assert.equal((await answer(submit("reason=price", token))).status, 303);
  redisOffline = false;
  assert.equal((await answer(submit("reason=skip", token))).status, 303);
  const rows = [...entries.entries()].filter(([key]) => key.includes(":response:"));
  assert.equal(rows.length, 1);
  assert.equal((rows[0][1] as { reason: null }).reason, null);
  assert.equal(await canShowCancellationSurvey(identity, token), false);
});
