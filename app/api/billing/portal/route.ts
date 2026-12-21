import { createRequestContext, errorResponse, successJson } from "../../../../src/lib/apiError";
import { getCreditEmailFromCookie } from "../../../../src/lib/creditSession";
import { findManageableProCustomerIdByEmail, getStripeClient } from "../../../../src/lib/stripeServer";

import { beginCancellationSurvey, CANCEL_SURVEY_COOKIE, CANCEL_SURVEY_TTL } from "../../../../src/lib/cancellationSurveyServer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const context = createRequestContext(request);
  const signedInEmail = getCreditEmailFromCookie(request);

  if (!signedInEmail) {
    return errorResponse(context, 401, "AUTH_REQUIRED", "Log in before managing billing.");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl) {
    return errorResponse(context, 500, "APP_URL_MISSING", "Billing portal is not configured.");
  }

  try {
    const customerId = await findManageableProCustomerIdByEmail(signedInEmail);
    if (!customerId) {
      return errorResponse(context, 404, "BILLING_CUSTOMER_NOT_FOUND", "No billing customer was found for this account.");
    }

    // Feedback tracking is best-effort. Unavailable or disabled tracking keeps the
    // original Stripe portal and pricing return, with no change to cancellation itself.
    const surveyToken = await beginCancellationSurvey(signedInEmail, customerId).catch(() => null);
    const session = await getStripeClient().billingPortal.sessions.create({
      customer: customerId,
      return_url: surveyToken ? `${appUrl}/billing/cancellation-feedback` : `${appUrl}/pricing`,
    });

    if (!session.url) {
      return errorResponse(context, 500, "BILLING_PORTAL_URL_MISSING", "Billing portal is unavailable right now.");
    }

    const response = successJson(context, { url: session.url }, { "Cache-Control": "no-store" });
    if (surveyToken) response.cookies.set(CANCEL_SURVEY_COOKIE, surveyToken, {
      httpOnly: true, secure: new URL(appUrl).protocol === "https:", sameSite: "lax",
      path: "/billing/cancellation-feedback", maxAge: CANCEL_SURVEY_TTL,
    });
    return response;
  } catch (error) {
    console.error("BILLING_PORTAL_SESSION_FAILED", {
      requestId: context.requestId,
      error,
    });
    return errorResponse(context, 500, "BILLING_PORTAL_SESSION_FAILED", "Unable to open billing management right now.");
  }
}
