import { FREE_TRIAL_LIMIT } from "../../../../src/config/plans";
import { createRequestContext, errorResponse, successJson } from "../../../../src/lib/apiError";
import { getCreditEmailFromCookie } from "../../../../src/lib/creditSession";
import { getCreditBalanceForRequest } from "../../../../src/lib/credits";
import { getFreeEvaluateUsageCount } from "../../../../src/lib/freeUsage";
import { resolveAccountFeatureTier } from "../../../../src/lib/accountFeatureAccess";
import {
  getAccountEntitlementByEmail,
  hasAccountEntitlementStore,
  isAccountEntitlementStoreUnavailableError,
  isActiveProAccountEntitlement,
} from "../../../../src/lib/accountEntitlements";

export const runtime = "nodejs";

async function subscriptionFor(email: string | null, requestId: string): Promise<"free" | "pro"> {
  if (!email || !hasAccountEntitlementStore()) return "free";
  try {
    const entitlement = await getAccountEntitlementByEmail(email);
    return isActiveProAccountEntitlement(entitlement) ? "pro" : "free";
  } catch (lookupError) {
    if (!isAccountEntitlementStoreUnavailableError(lookupError)) {
      console.error("ACCOUNT_SUMMARY_ENTITLEMENT_LOOKUP_FAILED", { requestId, lookupError });
    }
    return "free";
  }
}

export async function GET(request: Request) {
  const context = createRequestContext(request);

  try {
    const email = getCreditEmailFromCookie(request) ?? null;
    // Preview recovery waits for this response. These independent reads can
    // overlap without adding a usage query for Pro accounts.
    const [creditsBalance, subscriptionPlan] = await Promise.all([
      getCreditBalanceForRequest(request),
      subscriptionFor(email, context.requestId),
    ]);
    const normalizedCreditsBalance =
      typeof creditsBalance === "number" && Number.isFinite(creditsBalance) ? Math.max(0, creditsBalance) : null;
    if (!email) {
      return successJson(context, {
        signedIn: false,
        email: null,
        plan: "free",
        remainingEvaluations: null,
        creditsBalance: normalizedCreditsBalance,
      });
    }

    let usageCount: number | null = null;
    if (subscriptionPlan === "free") {
      try {
        usageCount = await getFreeEvaluateUsageCount(email);
      } catch (lookupError) {
        console.error("ACCOUNT_SUMMARY_FREE_USAGE_LOOKUP_FAILED", {
          requestId: context.requestId,
          lookupError,
        });
      }
    }
    const remainingByPlan = usageCount === null ? null : Math.max(0, FREE_TRIAL_LIMIT - usageCount);
    const plan = resolveAccountFeatureTier({
      plan: subscriptionPlan,
      creditsBalance: normalizedCreditsBalance,
    });

    const remainingEvaluations =
      plan === "pro"
        ? remainingByPlan
        : remainingByPlan === null
          ? normalizedCreditsBalance
          : remainingByPlan + Math.max(0, normalizedCreditsBalance ?? 0);

    return successJson(context, {
      signedIn: true,
      email,
      plan,
      remainingEvaluations,
      creditsBalance: normalizedCreditsBalance,
    });
  } catch (error) {
    console.error("ACCOUNT_SUMMARY_FETCH_FAILED", { requestId: context.requestId, error });
    return errorResponse(context, 500, "ACCOUNT_SUMMARY_FETCH_FAILED", "Unable to load account summary right now.");
  }
}
