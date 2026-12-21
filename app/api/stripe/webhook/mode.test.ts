import assert from "node:assert/strict";
import { test } from "node:test";
import Stripe from "stripe";
import { POST } from "./route.ts";

test("a valid signature cannot mix live and sandbox fulfillment", async (t) => {
  const saved = { ...process.env };
  t.after(() => {
    for (const key of ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  const secret = "whsec_test_fixture";
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  for (const livemode of [false, true]) {
    process.env.STRIPE_SECRET_KEY = livemode ? "sk_test_fixture" : "rk_live_fixture";
    const payload = JSON.stringify({
      id: "evt_fixture", type: "checkout.session.completed", livemode, data: { object: {} },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    const response = await POST(new Request("https://example.com/api/stripe/webhook", {
      method: "POST", body: payload, headers: { "stripe-signature": signature },
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { received: true, ignored: "mode_mismatch" });
  }
});
