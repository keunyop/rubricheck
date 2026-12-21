import assert from "node:assert/strict";
import { test } from "node:test";
import { buildProCheckoutSessionParams, selectProCustomer } from "./proCheckoutSession.ts";

const input = {
  email: "verified@example.com", priceId: "price_test", appUrl: "https://example.com", evaluationId: null,
};

test("recurring checkout preserves the Stripe customer who holds the credits", async () => {
  const id = await selectProCustomer(["cus_new", "cus_original"], async customer =>
    customer === "cus_original" ? 9 : 0);
  assert.equal(id, "cus_original");
  for (const plan of ["monthly", "annual"] as const) {
    const params = buildProCheckoutSessionParams({ ...input, plan, customerId: id });
    assert.equal(params.customer, "cus_original");
    assert.equal(params.customer_email, undefined);
    assert.equal(params.customer_creation, undefined);
  }
});

test("first checkout uses verified email and lifetime retains its own customer", async () => {
  const unexpected = async () => { throw new Error("unnecessary balance request"); };
  assert.equal(await selectProCustomer([], unexpected), null);
  assert.equal(await selectProCustomer(["cus_only"], unexpected), "cus_only");
  const first = buildProCheckoutSessionParams({ ...input, plan: "monthly" });
  assert.equal(first.customer_email, input.email);
  assert.equal(first.customer, undefined);
  const lifetime = buildProCheckoutSessionParams({ ...input, plan: "lifetime", customerId: "cus_original" });
  assert.equal(lifetime.customer_creation, "always");
  assert.equal(lifetime.customer_email, input.email);
  assert.equal(lifetime.customer, undefined);
});
