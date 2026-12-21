import type Stripe from "stripe";
import { CHECKOUT_CURRENCY } from "../config/billing.ts";
import type { ProCheckoutPlan } from "../config/proCheckout";
import { evaluationCheckoutFields } from "./evaluationCheckout";

// Candidates must come from Stripe for the signed-in, verified email.
// Older checkouts sometimes created a second customer without the user's credits.
export async function selectProCustomer(
  customerIds: string[],
  readBalance: (id: string) => Promise<number>,
): Promise<string | null> {
  if (customerIds.length < 2) return customerIds[0] ?? null;
  const balances = await Promise.all(customerIds.map(readBalance));
  return customerIds[balances.indexOf(Math.max(...balances))];
}

export function buildProCheckoutSessionParams(params: {
  plan: ProCheckoutPlan;
  priceId: string;
  email: string;
  customerId?: string | null;
  appUrl: string;
  evaluationId: string | null;
}): Stripe.Checkout.SessionCreateParams {
  const lifetime = params.plan === "lifetime";
  return {
    mode: lifetime ? "payment" : "subscription",
    currency: CHECKOUT_CURRENCY,
    adaptive_pricing: { enabled: false },
    // Keep lifetime payments on a separate customer so an older recurring
    // subscription's cancellation can never replace the lifetime entitlement.
    ...(lifetime ? { customer_creation: "always" } : {}),
    line_items: [{ price: params.priceId, quantity: 1 }],
    ...(!lifetime && params.customerId ? { customer: params.customerId } : { customer_email: params.email }),
    ...evaluationCheckoutFields(params.appUrl, params.evaluationId),
    metadata: { pro_plan: params.plan, ...(params.evaluationId ? { evaluation_id: params.evaluationId } : {}) },
  };
}
