import { sameGrowthOrigin } from "../../../../src/lib/growth";
import { growthConsent, growthEnabled } from "../../../../src/lib/growthServer";
import { getCreditEmailFromCookie } from "../../../../src/lib/creditSession";
import { touchRenewal, verifyReceipt } from "../../../../src/lib/renewalMetrics";

export async function POST(request: Request) {
  const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
  if (!sameGrowthOrigin(request) || !growthEnabled() || !growthConsent(request)) return done();
  const email = getCreditEmailFromCookie(request);
  if (!email) return done();
  const key = verifyReceipt(request.headers.get("x-renewal-receipt"), email);
  if (key) await touchRenewal(key, request.headers.get("x-grading-block") === "1" ? "blocked" : "shown");
  return done();
}
