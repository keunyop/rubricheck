# 2026-12-25 first-minute review

## Evidence

Split the [signup review](2026-12-25-signup.md) pricing cohort by elapsed time since verification in 15-second increments. Separately follow equal signup windows through the second minute, five minutes and one day. Check guest preview timing, navigation, ordered checkout and initial subscriptions. The verification event precedes the authenticated account read. Guest preview view tracking does not establish that the authenticated result was displayed. Historical server errors were outside the available log window. A reproducible recovery failure does not establish the cause of past departures.

## Intervention and checks

The authenticated summary previously failed back to a signup prompt on a transient read error. After verification the preview now shows progress, retries a transient read once and offers a manual retry. Session rejection still requires authentication. Failed pending claims can be retried after reload. The credit and subscription lookups run concurrently with the same entitlement checks. No new tracking, payment, usage or free access rules.

The production build and automated tests passed. Scoped lint retained existing home warnings. Local fixtures verified guest recovery, authenticated access, single verification, reload recovery, no extra grading, and the route to pricing. No live code or payment was requested. Check public routes and deployment logs separately. [Release](https://github.com/keunyop/rubricheck/commit/dfc98540abf92644b987e6c5d8ea16603359ab5c) · [Deployment](https://vercel.com/kevins-projects-e2dcc34c/rubricheck/75pY3zCRGMaRsZ7veesxJa9pfnwQ).

## Review

Check recent account and preview errors within available retention. Revert for wrong account access, extra verification or grading, changed balances, or missing feedback. Evaluate first paid subscriptions per preview signup with full follow-up on Jan 2 and Jan 24. Include timing and one-time purchases. Avoid attributing differences to an individual change released on the same day.
