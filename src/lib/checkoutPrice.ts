import type Stripe from "stripe";
import { CHECKOUT_CURRENCY } from "../config/billing.ts";
import { PRO_ANNUAL_PRICE_CENTS, PRO_LIFETIME_PRICE_CENTS, PRO_MONTHLY_PRICE_CENTS, type ProCheckoutPlan } from "../config/proCheckout.ts";

export const planAmounts: Record<ProCheckoutPlan, number> = {
  monthly: PRO_MONTHLY_PRICE_CENTS,
  annual: PRO_ANNUAL_PRICE_CENTS,
  lifetime: PRO_LIFETIME_PRICE_CENTS,
};

export function matchesPrice(price: Stripe.Price, cents: number, interval?: "month" | "year") {
  if (!price.active || price.currency !== CHECKOUT_CURRENCY || price.unit_amount !== cents) return false;
  if (interval) {
    return price.type === "recurring" && price.recurring?.interval === interval &&
      price.recurring.interval_count === 1 && price.recurring.usage_type === "licensed";
  }
  return price.type === "one_time";
}
