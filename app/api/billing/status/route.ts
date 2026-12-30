import { createRequestContext, errorResponse, successJson } from "../../../../src/lib/apiError";
import { findProBillingMatch, getBillingStatus, openRenewalInvoice } from "../../../../src/lib/proBilling";
import { getCreditEmailFromCookie } from "../../../../src/lib/creditSession";
import { findCustomerIdsByEmail, getStripeClient } from "../../../../src/lib/stripeServer";
import { getAccountEntitlementByEmail } from "../../../../src/lib/accountEntitlements";
import { isLifetimeEntitlement } from "../../../../src/lib/proLifetimePolicy";

export const runtime = "nodejs";
const privateHeaders = { "Cache-Control": "private, no-store" };

async function billing(request: Request, openInvoice: boolean) {
  const context = createRequestContext(request);
  const signedInEmail = getCreditEmailFromCookie(request);

  if (!signedInEmail) {
    return errorResponse(context, 401, "AUTH_REQUIRED", "Log in before viewing billing status.");
  }

  if (openInvoice) {
    // A second tab could have signed into a different account.
    const body = await request.json().catch(() => null);
    if (body?.email !== signedInEmail) {
      return errorResponse(context, 409, "SESSION_CHANGED", "Refresh billing before continuing.");
    }
  }

  try {
    const entitlement = await getAccountEntitlementByEmail(signedInEmail);
    if (entitlement && isLifetimeEntitlement(entitlement)) {
      if (openInvoice) return errorResponse(context, 409, "NO_RENEWAL", "No renewal is due.");
      return successJson(context, { status: "lifetime", hasProSubscription: false, hasLifetimeAccess: true,
        cancelAtPeriodEnd: false, currentPeriodEnd: null, customerId: entitlement.customerId, subscriptionId: null }, privateHeaders);
    }
    const stripe = getStripeClient();
    const customerIds = await findCustomerIdsByEmail(signedInEmail);
    const bestMatch = await findProBillingMatch(stripe, customerIds);
    const billingStatus = getBillingStatus(bestMatch);
    // A missing invoice or failed expansion should never hide the regular portal.
    const renewal = await openRenewalInvoice(stripe, bestMatch, !openInvoice).catch(() => {
      console.warn("RENEWAL_INVOICE_UNAVAILABLE", { requestId: context.requestId });
      return null;
    });
    if (openInvoice) {
      return renewal
        ? successJson(context, { url: renewal.url }, privateHeaders)
        : errorResponse(context, 409, "NO_RENEWAL", "Refresh billing to check the latest invoice.");
    }

    return successJson(context, {
      status: billingStatus,
      renewalAction: renewal?.action ?? null,
      hasProSubscription: billingStatus === "active" || billingStatus === "canceling",
      cancelAtPeriodEnd: bestMatch?.cancelAtPeriodEnd ?? false,
      currentPeriodEnd: bestMatch?.currentPeriodEnd ?? null,
      customerId: bestMatch?.customerId ?? null,
      subscriptionId: bestMatch?.subscriptionId ?? null,
    }, privateHeaders);
  } catch (error) {
    console.error("BILLING_STATUS_FETCH_FAILED", { requestId: context.requestId, type: error instanceof Error ? error.name : "unknown" });
    return errorResponse(context, 500, "BILLING_STATUS_FETCH_FAILED", "Unable to load billing status right now.");
  }
}

export function GET(request: Request) {
  return billing(request, false);
}

// Only a deliberate click requests the short-lived Stripe URL. No charge or retry.
export function POST(request: Request) {
  return billing(request, true);
}
