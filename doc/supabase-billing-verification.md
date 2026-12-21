# Supabase billing verification

## Database setup

Use an empty, disposable Supabase branch with data copying disabled. Confirm its project reference differs from the parent before running anything. Apply the files in `supabase/migrations/` in filename order. On a branch that automatically ran the migrations, compare its migration history before applying any missing steps. Run `supabase/idempotent_credit_reservations.test.sql` on the branch. The transaction rolls back.

**Existing installations** may already have the two baseline scripts installed manually. Compare schema, function bodies, RLS and grants first. Do not replay the old credit baseline over a newer free usage counter. Reconcile any differences in a reviewed forward migration. Only after verifying equivalence, mark the matching baseline versions as applied in the target's migration history. The versions are `20260227100332` and `20260915205427`. Apply `20261221182436_idempotent_credit_reservations.sql` before deploying the updated app. Older clients can still call the two-argument function.

The new overload serializes requests per billing owner and evaluation key. The grade API hashes the client's `Idempotency-Key` with the parsed inputs. Keep the key stable across retries. Requests without a key receive a new identifier. A duplicate charge is blocked while the first reservation exists. A refund releases the key. The Redis-only fallback is unchanged.

## Repeating the integration check

1. Use a local checkout of the app with a test Stripe key, matching test price IDs and a fresh signing secret from `stripe listen`. Forward only `checkout.session.completed,invoice.payment_succeeded,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted` to the local webhook route. Restrict delivery to the synthetic customer. Verify test mode and the checkout currency, amount and return host before paying. Use a dedicated Redis database or scope every Redis command to a fresh test prefix.
2. Connect only to the disposable Supabase branch. For this run the branch had a short-lived `billing-qa` Edge Function. It verified the branch URL, allowed POST requests to named billing and growth RPCs only, checked a random 32-byte key against an expiring SHA-256 digest and forwarded the RPC with the branch service credential. Reject anonymous requests. Never install this gateway in production.
3. To include test receipts in the separate analytics ledger, use a local test process with `NODE_ENV=test`, no `VERCEL`, `BILLING_TEST_BRANCH_REF=<branch-ref>`, `SUPABASE_URL=https://<branch-ref>.supabase.co/functions/v1/billing-qa` and the temporary gateway key in `SUPABASE_SERVICE_ROLE_KEY`. Enable growth analytics and use fresh session and hash secrets. Deployed analytics continue to ignore Stripe test events.
4. Sign in a synthetic account and use the app's credit checkout for pack 10 with Stripe's test card. Check the webhook effects **before** calling checkout confirmation. Repeat confirmation twice. Set the test account's confirmed free usage to the trial limit. Simulate a failed evaluation, then send a real general-rubric assignment and repeat it with the same key. Verify the response tier, breakdown, credit lot and net allocations.
5. Start a monthly Pro checkout on the same account. Verify the initial paid invoice and active entitlement before confirmation. Repeat confirmation, check duplicate checkout protection, then evaluate a distinct assignment. Immediately cancel only the subscription created by the test. Verify the deletion event, entitlement, remaining credits and ledger.
6. Stop the Stripe listener, clear the isolated Redis prefix and remove local temporary credentials. Delete the disposable branch and verify its absence from the parent branch list. Retain only sanitized counts. The test Stripe account retains its payment history.

## Observations on 2026-12-21 UTC

The empty branch initially failed automatic setup because the credit and trial scripts were outside the migrations directory. The corrected baseline was applied in order to the empty branch, followed by the request-key migration. A second automatic branch creation was not tested. Branch creation and deletion were confirmed at approximately 18:12 and 18:34 UTC.

The local API handlers used a synthetic signed-in session. Stripe-hosted Checkout ran in a browser with a test card. Stripe CLI delivered signed test events directly to the local webhook handler. Login by email, a deployed webhook URL and live payments were outside this run. The synthetic account's free usage was seeded to three. A simulated model failure returned HTTP 500 and released the debit. The local test invoked the handler outside Next.js, so its post-response failure archive did not run.

| Step | Observed application and database result |
| --- | --- |
| USD 4.99 pack | One paid checkout, one payment intent, one credit lot of 10. Two confirmation retries added zero. |
| Identical key before fix | Two reservations reduced the balance to 8. Both were released. |
| Identical key after fix | Only one reservation succeeded. A real detailed evaluation left 9. Repeating the request returned HTTP 409 without a second model call. |
| First USD 7.99 monthly checkout | The Stripe customer differed from the credit owner. The app showed 0, while the database retained 9. A Pro evaluation did not debit the lot. Cancellation restored free status with the same display defect. |
| Corrected monthly checkout | A new test subscription reused the original credit customer. The app and database showed 9. Both confirmation retries were safe. Another checkout was rejected with HTTP 409. Detailed Pro feedback left 9. |
| Immediate cancellation | Signed deletion event returned HTTP 200. No active Pro entitlement remained. The account returned to top-up access with 9 credits. |
| Evaluation after cancellation | Detailed feedback consumed one credit, leaving 8. Four real model calls in total, including the two Pro evaluations. |

The final ledger contained one credit pack, two separate monthly purchases and their two zero-value cancellations. Each subscription was intentionally purchased once and canceled immediately. Six debit reservations minus four releases left two net credits used. No webhook failure rows were present. All 14 public tables had RLS enabled and none allowed direct reads by anonymous or authenticated clients. Both reservation SQL tests passed.

The recurring checkout now uses matching Stripe customers for the verified email and prefers the largest existing credit balance. It does not merge historical customers, transfer or sum separate credit lots, or modify production records. Review pre-existing split accounts individually before any data repair.

Cleanup verification found no keys left under the test Redis prefix after removing 21 entries. The Supabase branch list contained only the default branch after deletion.
