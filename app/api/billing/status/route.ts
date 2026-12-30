import { createRequestContext, errorResponse, successJson } from "../../../../src/lib/apiError";
import { findProBillingMatch, getBillingStatus, openRenewalInvoice } from "../../../../src/lib/proBilling";
import { getCreditEmailFromCookie } from "../../../../src/lib/creditSession";
import { findCustomerIdsByEmail, getStripeClient } from "../../../../src/lib/stripeServer";
import { getAccountEntitlementByEmail } from "../../../../src/lib/accountEntitlements";
import { isLifetimeEntitlement } from "../../../../src/lib/proLifetimePolicy";
import { sameGrowthOrigin } from "../../../../src/lib/growth";
import { noticeReceipt, recordInvoiceOpen } from "../../../../src/lib/renewalMetrics";

export const runtime = "nodejs";
const privateHeaders = { "Cache-Control": "private, no-store" };

async function billing(request: Request, openInvoice: boolean, form = false) {
  const context = createRequestContext(request);
  const signedInEmail = getCreditEmailFromCookie(request);

  if (!signedInEmail) {
    return errorResponse(context, 401, "AUTH_REQUIRED", "Log in before viewing billing status.");
  }

  if (openInvoice) {
    // A second tab could have signed into a different account.
    const owner = form
      ? (await request.formData().catch(() => null))?.get("email")
      : (await request.json().catch(() => null))?.email;
    if (owner !== signedInEmail) {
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
      if (!renewal || !bestMatch?.latestInvoiceId) {
        return errorResponse(context, 409, "NO_RENEWAL", "Refresh billing to check the latest invoice.");
      }
      await recordInvoiceOpen(request, bestMatch.latestInvoiceId).catch(() => undefined);
      if (form) return new Response(null, {
        status: 303, headers: { ...privateHeaders, Location: renewal.url, "Referrer-Policy": "no-referrer" },
      });
      return successJson(context, { url: renewal.url }, privateHeaders);
    }

    return successJson(context, {
      status: billingStatus,
      renewalAction: renewal?.action ?? null,
      renewalReceipt: renewal && bestMatch?.latestInvoiceId
        ? noticeReceipt(request, signedInEmail, bestMatch.latestInvoiceId) : null,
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
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return billing(request, true);
  }
  if (!sameGrowthOrigin(request)) return new Response(null, { status: 403 });
  // Native form navigation keeps files and unsaved edits in the original tab.
  const response = await billing(request, true, true);
  if (response.status === 303) return response;
  return new Response(null, { status: 303, headers: {
    ...privateHeaders, Location: new URL("/billing/manage", request.url).href,
  } });
}
