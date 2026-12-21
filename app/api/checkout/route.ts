import { findEvaluationCheckout, createEvaluationCheckout, validateCheckoutEvaluation } from "../../../src/lib/evaluationCheckout";
import Stripe from "stripe";
import {
  getLookupKeyForProCheckoutPlan,
  includesProLookupKey,
  isProCheckoutPlanAvailable,
  PRO_LIFETIME_STRIPE_PRICE_ID,
  SANDBOX_MONTHLY_LOOKUP_KEY,
  resolveProCheckoutPlan,
} from "../../../src/config/proCheckout";
import { matchesPrice, planAmounts } from "../../../src/lib/checkoutPrice";
import { createRequestContext, errorResponse, successJson } from "../../../src/lib/apiError";
import {
  getPayloadSizeApprox,
  hashEmail,
  recordAbuseTelemetry,
  shouldEnforceForSuspicious,
} from "../../../src/lib/abuseTelemetry";
import { getCreditEmailFromCookie } from "../../../src/lib/creditSession";
import { getAccountEntitlementByEmail, isActiveProAccountEntitlement, hasAccountEntitlementStore } from "../../../src/lib/accountEntitlements";
import { resolveActiveEntitlementByVerifiedEmail } from "../../../src/lib/entitlementRestore";
import { isLifetimePrice } from "../../../src/lib/proLifetimePolicy";
import { buildProCheckoutSessionParams, selectProCustomer } from "../../../src/lib/proCheckoutSession";
import { getCreditBalanceForTarget } from "../../../src/lib/credits";
import { growthCheckoutMetadata, recordGrowthCheckout } from "../../../src/lib/growthServer";

export const runtime = "nodejs";

type CheckoutRequestBody = {
  evaluationId?: unknown;
  plan?: unknown;
  priceId?: unknown;
  email?: unknown;
};

let stripeClient: Stripe | null = null;

function getStripeClient(): Stripe {
  if (stripeClient) return stripeClient;
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY_MISSING");
  stripeClient = new Stripe(secretKey);
  return stripeClient;
}

function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escapeStripeSearchValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function getSubscriptionLookupKeys(subscription: Stripe.Subscription): string[] {
  return subscription.items.data
    .map((item) => {
      const price = item.price;
      if (!price || typeof price === "string") {
        return null;
      }

      return typeof price.lookup_key === "string" ? price.lookup_key.trim() : null;
    })
    .filter((value): value is string => Boolean(value));
}

function isActiveProSubscription(subscription: Stripe.Subscription): boolean {
  const isPro = includesProLookupKey(getSubscriptionLookupKeys(subscription));
  if (!isPro) {
    return false;
  }

  return subscription.status === "active" || subscription.status === "trialing";
}

async function findCustomerIdsByEmail(email: string): Promise<string[]> {
  const stripe = getStripeClient();
  // Listing by exact email also sees a customer created by a recent credit checkout.
  const customers = await stripe.customers.list({ email, limit: 10 }).catch(() =>
    stripe.customers.search({ query: `email:'${escapeStripeSearchValue(email)}'`, limit: 10 }),
  );
  return customers.data
    .filter((customer) => normalizeEmail(customer.email) === email)
    .map((customer) => customer.id.trim())
    .filter(Boolean);
}

async function hasActiveProSubscription(customerIds: string[]): Promise<boolean> {
  const stripe = getStripeClient();
  for (const customerId of customerIds) {
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 20,
      expand: ["data.items.data.price"],
    });

    if (subscriptions.data.some((subscription) => isActiveProSubscription(subscription))) {
      return true;
    }
  }

  return false;
}

export async function POST(request: Request) {
  const context = createRequestContext(request);
  const startedAt = Date.now();
  let requestEmail = "";

  const respond = async (response: Response, outcome: "success" | "error") => {
    const telemetry = await recordAbuseTelemetry({
      requestId: context.requestId,
      endpoint: "checkout_session",
      request,
      outcome,
      email: requestEmail,
      latencyMs: Date.now() - startedAt,
      payloadSizeApprox: getPayloadSizeApprox(request),
    });

    if (shouldEnforceForSuspicious(telemetry.suspicious)) {
      return errorResponse(context, 429, "ABUSE_BLOCKED", "Request blocked by abuse controls.");
    }

    return response;
  };

  try {
    const body = (await request.json()) as CheckoutRequestBody;
    const requestedPlan = resolveProCheckoutPlan({ plan: body.plan, priceId: body.priceId });
    const bodyEmail = normalizeEmail(body.email);
    const signedInEmail = getCreditEmailFromCookie(request);
    requestEmail = signedInEmail ?? bodyEmail;

    if (!requestedPlan) return respond(errorResponse(context, 400, "INVALID_PLAN", "Selected plan is invalid."), "error");
    if (!isProCheckoutPlanAvailable(requestedPlan)) {
      return respond(errorResponse(context, 409, "PLAN_UNAVAILABLE", "Pro Lifetime is coming soon."), "error");
    }
    if (!signedInEmail) {
      return respond(errorResponse(context, 401, "AUTH_REQUIRED", "Log in before starting checkout."), "error");
    }
    if (bodyEmail && bodyEmail !== signedInEmail) {
      return respond(
        errorResponse(context, 409, "CHECKOUT_EMAIL_MISMATCH", "Checkout email must match the signed-in account."),
        "error",
      );
    }
    if (!isValidEmail(signedInEmail)) {
      return respond(errorResponse(context, 409, "SESSION_EMAIL_INVALID", "Signed-in email is invalid."), "error");
    }
    requestEmail = signedInEmail;
    if (requestedPlan === "lifetime" && !hasAccountEntitlementStore()) {
      return respond(errorResponse(context, 503, "LIFETIME_NOT_CONFIGURED", "Lifetime checkout is not configured."), "error");
    }
    const evaluationId = await validateCheckoutEvaluation(body.evaluationId, requestEmail);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!appUrl) return respond(errorResponse(context, 500, "APP_URL_MISSING", "Checkout is not configured."), "error");

    const existingCheckout = await findEvaluationCheckout(getStripeClient(), requestEmail, evaluationId);
    // Recover a paid result even after a price change. Open sessions must go
    // through the active subscription and line-item checks below.
    if (existingCheckout?.status === "complete") {
      const url = appUrl + "/?checkout_session_id=" + existingCheckout.id + "&evaluation_id=" + evaluationId;
      return respond(successJson(context, { url }), "success");
    }
    const accountEntitlement = await getAccountEntitlementByEmail(requestEmail);
    const alreadyActivePro = isActiveProAccountEntitlement(accountEntitlement) ||
      Boolean(await resolveActiveEntitlementByVerifiedEmail(requestEmail));
    const customerIds = alreadyActivePro ? [] : await findCustomerIdsByEmail(requestEmail);
    if (alreadyActivePro || await hasActiveProSubscription(customerIds)) {
      return respond(
        errorResponse(
          context,
          409,
          "ALREADY_PRO_ACTIVE",
          "This email already has an active Pro subscription. Please log in instead of purchasing again.",
        ),
        "error",
      );
    }

    let price = requestedPlan === "lifetime"
      ? await getStripeClient().prices.retrieve(PRO_LIFETIME_STRIPE_PRICE_ID, { expand: ["product"] })
      : (await getStripeClient().prices.list({ lookup_keys: [getLookupKeyForProCheckoutPlan(requestedPlan)], active: true, limit: 1 })).data[0];
    // Older sandboxes may reserve the original key for a zero-dollar QA subscription.
    if (requestedPlan === "monthly" && /^[sr]k_test_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "") &&
        (!price || !matchesPrice(price, planAmounts.monthly, "month"))) {
      price = (await getStripeClient().prices.list({ lookup_keys: [SANDBOX_MONTHLY_LOOKUP_KEY], active: true, limit: 1 })).data[0];
    }
    const stripePriceId = price?.id;
    if (!stripePriceId) return respond(errorResponse(context, 500, "STRIPE_PRICE_NOT_FOUND", "Checkout price is unavailable."), "error");
    if (requestedPlan !== "lifetime" && !matchesPrice(price, planAmounts[requestedPlan], requestedPlan === "monthly" ? "month" : "year")) {
      return respond(errorResponse(context, 503, "PRO_PRICE_INVALID", "Pro pricing is temporarily unavailable."), "error");
    }
    if (requestedPlan === "lifetime" && (!price.active || !isLifetimePrice(price) ||
      (typeof price.product !== "string" && (!("active" in price.product) || !price.product.active)))) {
      return respond(errorResponse(context, 503, "LIFETIME_PRICE_INVALID", "Lifetime checkout price is not configured correctly."), "error");
    }

    const checkoutParams = buildProCheckoutSessionParams({
      plan: requestedPlan, priceId: stripePriceId, email: requestEmail, appUrl, evaluationId,
      customerId: requestedPlan === "lifetime" ? null : await selectProCustomer(customerIds,
        (customerId) => getCreditBalanceForTarget({ type: "customer", customerId })),
    });
    const growthMetadata = await growthCheckoutMetadata(request);
    checkoutParams.metadata = { ...checkoutParams.metadata, ...growthMetadata };
    if (requestedPlan === "lifetime") checkoutParams.payment_intent_data = { metadata: checkoutParams.metadata };
    else checkoutParams.subscription_data = { metadata: checkoutParams.metadata };
    const session = await createEvaluationCheckout(getStripeClient(), checkoutParams, requestEmail, evaluationId);

    if (session.status === "complete" && evaluationId) {
      return respond(successJson(context, { url: appUrl + "/?checkout_session_id=" + session.id + "&evaluation_id=" + evaluationId }), "success");
    }
    if (!session.url) {
      return respond(errorResponse(context, 500, "CHECKOUT_SESSION_URL_MISSING", "Checkout session is unavailable."), "error");
    }

    await recordGrowthCheckout(request, session.id, `pro_${requestedPlan}`);
    return respond(successJson(context, { url: session.url, plan: requestedPlan }), "success");
  } catch (error) {
    if (error instanceof Error && error.message === "EVALUATION_EXPIRED") return respond(errorResponse(context, 410, "EVALUATION_EXPIRED", "Your saved result has expired. Return home before purchasing."), "error");
    if (error instanceof SyntaxError) return respond(errorResponse(context, 400, "INVALID_JSON", "Request body must be valid JSON."), "error");
    console.error("CHECKOUT_SESSION_FAILED", { requestId: context.requestId, error, emailHash: hashEmail(requestEmail) });
    return respond(errorResponse(context, 500, "CHECKOUT_SESSION_FAILED", "Unable to start checkout right now."), "error");
  }
}
