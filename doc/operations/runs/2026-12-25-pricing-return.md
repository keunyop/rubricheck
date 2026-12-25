# 2026-12-25 pricing return

## Evidence and hypothesis

Use the [signup windows](2026-12-25-resume-draft.md) to order the first signed-in pricing view, checkout, initial payment and subsequent evaluation start. Separate starts from completed results. An automatic paid upgrade does not call the evaluation-start handler. Also review observed third free completions followed by another attempt across sources. An access category includes authentication and rate-limit errors, so it cannot prove the quota dialog was shown.

The previous limit warning had a generic pricing link. For a final free evaluation with confirmed zero balance, add an optional comparison near the editor. The confirmed quota dialog displays plan prices, billing types and links to the corresponding tabs for the next submission. Keep existing pricing and limits. A new attempt does not upgrade an older result. For linked pricing, keep one valid evaluation ID on a signed-in return, preserve the editor, retain server ownership checks and omit unrelated parameters. The old generic route could show an unrelated cached report. The existing behavior predates the comparison and does not establish causation.

## Review

Verify production build, lint, unit tests, browser coverage for both choices, no automatic checkout, stale-cache recovery and account-specific result handling. Revert if drafts are lost, controls misstate entitlement, links target the wrong report, or grading or checkout runs without explicit choice. [Code](https://github.com/keunyop/rubricheck/commit/d587cacfdf71c48ffc65621848df8770b6361b66) · [Deployment](https://vercel.com/kevins-projects-e2dcc34c/rubricheck/43uZx3GYMDQgpSSnzCGdAGjWrubZ).

Check confirmed free-usage cases separately over Nov 27–Dec 24 and Dec 26–Jan 22. Use distinct free result IDs, exclude prior payments in available data and compare initial subscriptions and credit purchases within a day. Keep a fixed baseline because events expire. Check safety on Jan 2. On Jan 24 compare Nov 27–Dec 23 to Dec 26–Jan 21 with one day of follow-up per signup. The primary outcome is a paid initial subscription within 24 hours per preview signup. Review a two percentage point increase alongside higher absolute subscription volume and stable or better all-product conversion. Check credit purchases, refunds, revenue by currency and the original organic homepage segment. Small counts, seasonality and same-day releases prevent isolated attribution. If evidence is inconclusive, report that explicitly.
