# 2026-12-25 conversion review

Compared Oct 30–Nov 26 with Nov 27–Dec 24 at UTC−07. Reconciled paid subscription creation invoices against Stripe Checkout, counting distinct account keys separately from sessions. Excluded renewals, trials and credit purchases from new subscriptions. Checked currency and evaluation linkage separately. The private analysis is in the ignored owner folder. The [earlier daily](2026-12-25-daily.md) is a separate release.

For the preview cohort, link a guest preview within 24 hours before signup by visitor ID. After verification use the account key because the browser ID rotates. Count unique accounts with a subsequent price view, recurring checkout and paid first subscription in order. Compare five-minute price views separately. For a full 24-hour window omit the last local date from each period. First-party analytics can miss customers. Small counts, acquisition mix and time of year prevent causal attribution.

## Reproduction and change

On a long synthetic draft, the mobile browser kept the signup scroll position when it replaced the form with the result. The first new feedback and both plan links were outside the viewport. After a successful claim the owner sees the free improvement first. Focus is applied once and scoped to the claimed evaluation. The result links distinguish monthly Pro with rewrites from the one-time pack. An explicit selection leads straight to its pricing options, with both tabs and comparison still available. No checkout is submitted on navigation. Expired links still require an explicit choice.

The production build, TypeScript check, full tests, scoped lint with existing home warnings, guest signup and checkout recovery browser checks passed. Local browser tests use synthetic records and mocked APIs. No new telemetry, dependency, price, free quota, entitlement or subscription change. [Release](https://github.com/keunyop/rubricheck/commit/eee16ed97941138acb809fb069052a2181ff24c2) · [Deployment](https://vercel.com/kevins-projects-e2dcc34c/rubricheck/FUrqqH9SgwptFuBDxBAVuAnjedhE).

## Review

On Jan 2, review accounts with a completed day of follow-up. On Jan 24, compare the full Dec 26–Jan 22 signup cohort after 24 hours. Primary outcomes are first paid conversion and paid subscription count. Track pack purchases, revenue by currency, feedback access and restoration failures as guardrails. Do not infer revenue growth from clicks alone. Revert for missing free feedback, broken purchase linkage or hidden renewal terms. This is a before-and-after comparison without random assignment.
