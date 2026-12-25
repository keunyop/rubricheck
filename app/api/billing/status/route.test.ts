import assert from "node:assert/strict";
import { mock, test } from "node:test";

let statuses: string[] = [];
mock.module("../../../../src/lib/creditSession.ts", { namedExports: {
  getCreditEmailFromCookie: () => "billing@example.invalid",
} });
mock.module("../../../../src/lib/accountEntitlements.ts", { namedExports: {
  getAccountEntitlementByEmail: async () => null,
} });
mock.module("../../../../src/lib/stripeServer.ts", { namedExports: {
  findCustomerIdsByEmail: async () => ["cus_fixture"],
  getStripeClient: () => ({ subscriptions: { list: async () => ({
    data: statuses.map((status, i) => ({
      id: "sub_" + i, status, cancel_at_period_end: false,
      items: { data: [{ price: { lookup_key: "pro_monthly" }, current_period_end: 2000000000 - i }] },
    })),
  }) } }),
} });
const { GET } = await import("./route");

test("a past-due renewal remains manageable without claiming active Pro access", async () => {
  for (const [subscriptions, expected, active] of [
    [["canceled", "past_due"], "past_due", false],
    [["past_due", "active"], "active", true],
    [["past_due", "trialing"], "active", true],
    [["canceled"], "canceled", false],
    [[], "none", false],
  ] as const) {
    statuses = [...subscriptions];
    const response = await GET(new Request("https://example.invalid/api/billing/status"));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.status, expected);
    assert.equal(data.hasProSubscription, active);
  }
});
