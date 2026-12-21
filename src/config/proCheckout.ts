import { CHECKOUT_CURRENCY } from "./billing.ts";

export const PRO_MONTHLY_LOOKUP_KEY = "pro_monthly_usd_v1";
export const SANDBOX_MONTHLY_LOOKUP_KEY = "pro_monthly_usd_sandbox_v1";
export const PRO_ANNUAL_LOOKUP_KEY = "pro_annual_usd_v1";
export const PRO_LIFETIME_LOOKUP_KEY = "pro_lifetime_usd_v1";
export const PRO_LIFETIME_PRICE_CENTS = 9999;
export const PRO_LIFETIME_CURRENCY = CHECKOUT_CURRENCY;
export const PRO_LIFETIME_STRIPE_PRICE_ID = "price_1UXvmdBUXk6e3lrd6EY1cfMR";
// Stripe revalidates the configured one-time price before opening checkout.
export const PRO_LIFETIME_CHECKOUT_ENABLED = true;

export const PRO_CHECKOUT_PLANS = ["monthly", "annual", "lifetime"] as const;

export type ProCheckoutPlan = (typeof PRO_CHECKOUT_PLANS)[number];
export type ProPriceLookupKey = typeof PRO_MONTHLY_LOOKUP_KEY | typeof PRO_ANNUAL_LOOKUP_KEY | typeof PRO_LIFETIME_LOOKUP_KEY;

export function isProCheckoutPlanAvailable(plan: ProCheckoutPlan): boolean {
  return plan !== "lifetime" || PRO_LIFETIME_CHECKOUT_ENABLED;
}

export const PRO_MONTHLY_PRICE_CENTS = 799;
export const PRO_ANNUAL_PRICE_CENTS = 5999;

function formatPriceLabel(amountCents: number): string {
  return `$${(amountCents / 100).toFixed(2)}`;
}

export function buildAnnualSaveNote(monthlyPriceCents: number, annualPriceCents: number): string {
  const monthlyAnnualTotal = monthlyPriceCents * 12;
  if (monthlyAnnualTotal <= 0) {
    return "Save vs monthly";
  }

  const savingsRatio = ((monthlyAnnualTotal - annualPriceCents) / monthlyAnnualTotal) * 100;
  return `Save ~${Math.round(savingsRatio)}% vs monthly`;
}

export const PRO_CHECKOUT_DISPLAY: Record<
  ProCheckoutPlan,
  {
    price: string;
    periodLabel: string;
    saveNote?: string;
  }
> = {
  monthly: {
    price: formatPriceLabel(PRO_MONTHLY_PRICE_CENTS),
    periodLabel: "/month",
  },
  annual: {
    price: formatPriceLabel(PRO_ANNUAL_PRICE_CENTS),
    periodLabel: "/year",
    saveNote: buildAnnualSaveNote(PRO_MONTHLY_PRICE_CENTS, PRO_ANNUAL_PRICE_CENTS),
  },
  lifetime: {
    price: formatPriceLabel(PRO_LIFETIME_PRICE_CENTS),
    periodLabel: "One-time payment",
  },
};

const PLAN_TO_LOOKUP_KEY: Record<ProCheckoutPlan, ProPriceLookupKey> = {
  monthly: PRO_MONTHLY_LOOKUP_KEY,
  annual: PRO_ANNUAL_LOOKUP_KEY,
  lifetime: PRO_LIFETIME_LOOKUP_KEY,
};

export function normalizeProCheckoutPlan(value: unknown): ProCheckoutPlan | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  return PRO_CHECKOUT_PLANS.includes(normalized as ProCheckoutPlan)
    ? (normalized as ProCheckoutPlan)
    : null;
}

export function getLookupKeyForProCheckoutPlan(plan: ProCheckoutPlan): ProPriceLookupKey {
  return PLAN_TO_LOOKUP_KEY[plan];
}

function normalizeProLookupKey(value: unknown): ProPriceLookupKey | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === PRO_MONTHLY_LOOKUP_KEY || normalized === PRO_ANNUAL_LOOKUP_KEY || normalized === PRO_LIFETIME_LOOKUP_KEY) {
    return normalized;
  }

  return null;
}

export function resolveProCheckoutPlan(input: {
  plan?: unknown;
  priceId?: unknown;
}): ProCheckoutPlan | null {
  const fromPlan = normalizeProCheckoutPlan(input.plan);
  if (fromPlan) {
    return fromPlan;
  }

  const fromLegacyPriceId = normalizeProLookupKey(input.priceId);
  if (fromLegacyPriceId === PRO_MONTHLY_LOOKUP_KEY) {
    return "monthly";
  }
  if (fromLegacyPriceId === PRO_ANNUAL_LOOKUP_KEY) {
    return "annual";
  }
  if (fromLegacyPriceId === PRO_LIFETIME_LOOKUP_KEY) {
    return "lifetime";
  }

  return null;
}

export function includesProLookupKey(lookupKeys: readonly string[]): boolean {
  return lookupKeys.some((key) => {
    const normalized = key.trim().toLowerCase();
    // Recognize prior subscriptions for restoration and lifecycle webhooks only.
    // New checkout always resolves the USD keys above.
    return normalized === PRO_MONTHLY_LOOKUP_KEY || normalized === PRO_ANNUAL_LOOKUP_KEY ||
      (normalized === SANDBOX_MONTHLY_LOOKUP_KEY && /^[sr]k_test_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "")) ||
      normalized === "pro_monthly" || normalized === "pro_annual";
  });
}
