import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const email = "verified@example.invalid";
const invoiceUrl = "https://invoice.stripe.com/i/test-fixture";
let session: string | null;
let lifetime: boolean;
let status: string;
let outcome: string;
let error: Record<string, string>;
let overrides: Record<string, unknown>;
let failLookup: boolean;
let invoiceReads: number;
let chargeReads: number;
const stripe = {
  subscriptions: { list: async ({ customer }: { customer: string }) => ({
    data: [{
      id: "sub_" + customer, status: customer === "older" ? "canceled" : status,
      latest_invoice: "in_" + customer,
      items: { data: [{ price: { lookup_key: "pro_monthly" }, current_period_end: 2000000000 }] },
    }],
  }) },
  invoices: { retrieve: async (id: string, params: { expand?: string[] }) => {
    invoiceReads++;
    assert.equal(id, "in_current");
    if (failLookup) throw new Error("network error");
    return {
      id, status: "open", amount_remaining: 100, customer: "current", hosted_invoice_url: invoiceUrl,
      billing_reason: "subscription_cycle", collection_method: "charge_automatically",
      parent: { subscription_details: { subscription: "sub_current" } },
      payments: params.expand?.includes("payments.data.payment.payment_intent") ? {
        data: [{ is_default: true, status: "open", payment: { payment_intent: {
          id: "pi_test", latest_charge: "ch_latest", status: "requires_payment_method",
          last_payment_error: { ...error, message: "private error message" },
        } } }],
      } : undefined,
      ...overrides,
    };
  } },
  charges: { retrieve: async (id: string) => {
    chargeReads++;
    assert.equal(id, "ch_latest");
    if (outcome === "unavailable") throw new Error("charge unavailable");
    return { customer: "current", payment_intent: "pi_test", outcome: { reason: outcome } };
  } },
};

mock.module("../../../../src/lib/creditSession.ts", { namedExports: { getCreditEmailFromCookie: () => session } });
mock.module("../../../../src/lib/accountEntitlements.ts", { namedExports: {
  getAccountEntitlementByEmail: async () => lifetime ? { status: "active", currentPeriodEnd: 253402300799 } : null,
} });
mock.module("../../../../src/lib/stripeServer.ts", { namedExports: {
  findCustomerIdsByEmail: async (value: string) => {
    assert.equal(value, email);
    return ["older", "current"];
  },
  getStripeClient: () => stripe,
} });

const { GET, POST } = await import("./route");
const url = "https://example.invalid/api/billing/status";
const read = () => GET(new Request(url));
const open = (owner = email) => POST(new Request(url, {
  method: "POST", body: JSON.stringify({ email: owner, customer: "older", invoiceId: "in_older" }),
}));
beforeEach(() => {
  session = email;
  lifetime = false;
  status = "past_due";
  outcome = "";
  error = {};
  overrides = {};
  failLookup = false;
  invoiceReads = 0;
  chargeReads = 0;
});

test("renewal guidance distinguishes provider failures without disclosing raw errors, codes or payment links", async () => {
  for (const [decline, reason, action] of [
    ["generic_decline", "previously_declined_do_not_retry", "replace"],
    ["invalid_account", "", "replace"],
    ["insufficient_funds", "", "funds"],
    ["generic_decline", "payment_intent_generic_payment_failed", "review"],
    ["generic_decline", "unavailable", "review"],
    ["authentication_required", "", "authenticate"],
    ["lost_card", "", "review"],
  ]) {
    error = { decline_code: decline };
    outcome = reason;
    const response = await read();
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const info = await response.json();
    assert.equal(info.status, "past_due");
    assert.equal(info.hasProSubscription, false);
    assert.equal(info.renewalAction, action);
    assert.equal(info.customerId, "current");
    assert.doesNotMatch(JSON.stringify(info), /private error|stripe\.com|pi_test|lost_card|decline/);
  }
  assert.equal(chargeReads, 3);
  const visit = await open();
  assert.deepEqual(await visit.json(), { url: invoiceUrl });
  assert.match(visit.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(chargeReads, 3);
});

test("recheck rejects switched sessions, ended subscriptions, paid recoveries and lifetime before reading an invoice", async () => {
  session = null;
  assert.equal((await read()).status, 401);
  assert.equal((await open()).status, 401);
  session = email;
  assert.equal((await open("different@example.invalid")).status, 409);
  for (status of ["canceled", "active", "trialing", "unpaid", "incomplete_expired"]) {
    assert.equal((await open()).status, 409);
  }
  lifetime = true;
  status = "past_due";
  assert.equal((await open()).status, 409);
  assert.equal(invoiceReads, 0);
});

test("grading form opens the verified invoice with a GET redirect and preserves the billing fallback", async () => {
  const submit = (owner = email, origin = "https://example.invalid") => POST(new Request(url, {
    method: "POST", headers: { origin }, body: new URLSearchParams({ email: owner, invoice: "in_older" }),
  }));
  assert.equal((await submit(email, "https://other.invalid")).status, 403);
  const fallback = "https://example.invalid/billing/manage";
  assert.equal((await submit("other@example.invalid")).headers.get("location"), fallback);
  assert.equal(invoiceReads, 0);
  const response = await submit();
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), invoiceUrl);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  overrides = { status: "paid" };
  assert.equal((await submit()).headers.get("location"), fallback);
  overrides = {};
  status = "canceled";
  assert.equal((await submit()).headers.get("location"), fallback);
  session = null;
  assert.equal((await submit()).headers.get("location"), fallback);
});

test("an invoice must still be payable and belong to the verified customer and selected Pro renewal", async () => {
  assert.equal((await (await read()).json()).renewalAction, "review");
  for (overrides of [
    { customer: "different" }, { id: "in_old" }, { parent: { subscription_details: { subscription: "sub_other" } } },
    { status: "paid" }, { status: "void" }, { amount_remaining: 0 }, { billing_reason: "manual" },
    { collection_method: "send_invoice" }, { hosted_invoice_url: "https://invoice.stripe.com.example.invalid/" },
    { hosted_invoice_url: null },
  ]) {
    const response = await open();
    assert.equal(response.status, 409);
    assert.equal((await response.json()).url, undefined);
  }
  failLookup = true;
  const info = await (await read()).json();
  assert.equal(info.status, "past_due");
  assert.equal(info.renewalAction, null);
  assert.equal((await open()).status, 409);
});
