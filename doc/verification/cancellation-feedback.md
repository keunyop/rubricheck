# Optional post-cancellation feedback

Deployment gate: BILLING_CANCEL_SURVEY_ENABLED is off by default. Enable only in an
isolated app test environment first, with a verified Stripe sandbox, test session
identity, recognized sandbox test Pro lookup key, and isolated Redis. Never use
customer accounts, live Stripe credentials, or the production data store for testing.

- Start from Manage Billing → Manage or cancel subscription. Authentication, normal
  Stripe portal, subscriptions, renewals, credits, prices and webhooks are unchanged.
- Fully confirm cancellation, leave Stripe via its link back to RubriCheck. The app
  must ask once, voluntarily; access through the end of a scheduled term is untouched.
- From a different synthetic subscription, leave without confirming. The same return
  page must silently redirect to pricing. Check the actual Stripe test state in both.
- Test an active period-end cancellation, the known trial case with cancel_at and
  cancel_at_period_end=false, and immediate cancellation if available in a separate
  test-only configuration. Confirm that a supplied Stripe cancellation reason
  suppresses the app question. Do not change Portal settings in production.
- Repeat with Skip, submission, refresh or replay, signed-out/mismatched session,
  and unavailable survey storage; the subscription management path must still work.
- Ship only after tests and this end-to-end exercise; production smoke should
  confirm the released routes and sign-in boundary without canceling a customer.

The app stores a short-lived (1 hour) cancellation intent bound to the signed-in
session identity; the return URL does not grant survey eligibility. A reason is
saved once per confirmed cancellation as an allowlisted code plus UTC day under a
hashed subscription/event key, with 90-day expiry. Skips use a null reason. For
retention analysis, count only the four answer codes, report skips separately, and
do not interpret a missing or skipped answer as a seasonal reason.
