<p align="center">
  <img src="./public/rubricheck-logo.svg" alt="RubriCheck logo" width="220" />
</p>

<h1 align="center">RubriCheck</h1>

<p align="center">
  AI rubric grading assistant for students, tutors, and educators.
</p>

<p align="center">
  Turn a rubric and an assignment draft into structured scoring criteria, estimated score ranges, and clear revision priorities.
</p>

<p align="center">
  <a href="https://rubricheck.com"><strong>Visit rubricheck.com</strong></a>
</p>

<p align="center">
  <img src="./public/screenshot/Hero.png" alt="RubriCheck product screenshot" width="1200" />
</p>

## Overview

RubriCheck is a web product that helps users review assignment drafts before final submission.

Instead of manually comparing a paper against a long rubric, users can upload or paste both the rubric and the assignment. RubriCheck then structures the rubric, evaluates the draft criterion by criterion, estimates a score range, and highlights the most important next revisions.

This project was also built as a portfolio piece: not just a UI demo, but an end-to-end AI product with real input handling, rate limits, monetization flows, and production-oriented guardrails.

## Why It Matters

- Rubrics are often long, inconsistent, and difficult to use for self-review.
- Students want fast, actionable feedback before submission.
- Educators and tutors need a lightweight way to preview rubric alignment without manually scoring every draft.

RubriCheck focuses on practical feedback:

- structured rubric criteria
- criterion-level score estimates
- concise feedback per criterion
- top improvement priorities
- optional Pro flows for deeper usage

## Core Experience

### 1. Submit rubric and assignment

Users can:

- upload `PDF`, `DOCX`, `TXT`, `PNG`, `JPG`, or `JPEG`
- paste rubric text directly
- paste assignment text directly

### 2. Convert rubric into structured criteria

The app turns messy rubric text into a machine-readable grading structure so later evaluation can be consistent and predictable.

### 3. Evaluate the draft against the rubric

RubriCheck returns:

- overall estimated score range
- criterion-by-criterion feedback
- evidence-aware reasoning
- top 3 revision priorities

### 4. Share and iterate

Users can review the result, export a shareable summary image, and revise before submitting their real assignment.

## Product Highlights

- AI-assisted rubric structuring and draft evaluation
- Standard mode and Strict mode for different grading expectations
- File parsing pipeline for `PDF`, `DOCX`, `TXT`, and image OCR (`PNG`, `JPG`, `JPEG`)
- Usage limiting with Upstash Redis
- Pro / paid feature surface for rewrite and expanded access
- Stripe checkout and entitlement recovery flow
- Shareable results image generation

## Tech Stack

RubriCheck was designed as a practical SaaS-style AI product rather than a prototype.

- Frontend: `Next.js App Router`, `React 19`, `TypeScript`, `Tailwind CSS 4`
- Backend: `Next.js Route Handlers`
- AI integration: `OpenAI API`
- Validation: `Zod`
- File parsing: `pdf-parse`, `mammoth`, `Google Cloud Vision OCR` (image inputs)
- Billing: `Stripe`
- Rate limiting and lightweight session data: `Upstash Redis`
- Data / billing ledger: `Supabase Postgres`
- Deployment and monitoring: `Vercel Analytics`, `Vercel Speed Insights`

## Environment

- `OPENAI_API_KEY`: API key for rubric structuring, grading, and rewrite suggestions
- `STRUCTURE_MODEL=gpt-6-luna`: rubric structuring, with `reasoning.effort=low`
- `EVALUATION_MODEL=gpt-6-luna`: Standard/Strict grading (including guest previews) and rewrite suggestions, with `reasoning.effort=medium`
- `GOOGLE_CLOUD_VISION_API_KEY`: valid API key for Google Vision OCR; configure it in Vercel as well as locally, and redeploy after changing it
- `GOOGLE_VISION_LANGUAGE_HINTS` (optional): comma-separated OCR language hints (default: `en,ko`)

Set both model variables in `.env.local` and in the deployment environment. Restart
the local server or redeploy after changing them; `.env.local` is not committed.
Reasoning effort is set explicitly by workload in `lib/openai.ts`.

Image OCR failures log `GOOGLE_VISION_OCR_FAILED` with the field, failure category,
HTTP/RPC status, and recognized provider reason (for example `API_KEY_INVALID`).
Keys and provider error messages are excluded. Check deployment configuration when
the reason indicates an invalid key; asking the student to upload another image
will not resolve an authentication failure. See [OCR incident verification](doc/verification/ocr-api-key-failures.md).

Scanned PDF pages also use the existing Google Vision key. Native text is retained,
and OCR requests explicitly cover the remaining pages in batches of at most five.
Rubric deductions and bonuses are calculated separately from the base total and
shown with their reasons. See [October 30 grading repair verification](doc/verification/grading-failures-2026-10-30.md).

## Feedback replies

In `/admin`, open **Feedback inbox**, choose **Reply**, review the recipient,
enter a subject and message, and select **Send reply**. The recipient is the
submitted reply email, falling back to the signed-in account email. Feedback
without either address cannot receive a reply. **Reply history** retains each
message, sender, recipient, reply-to address, timestamp and Resend email ID.
“Sent” means Resend accepted the email for delivery; delivery and bounce status
can be checked in Resend. Customer responses go to the configured reply-to inbox.

Configure these server-only variables locally and in the deployment environment:

- `RESEND_API_KEY`: existing Resend API key with sending permission.
- `FEEDBACK_FROM_EMAIL`: defaults to `RubriCheck Support <support@mail.rubricheck.com>`;
  the sender domain must be verified in Resend.
- `FEEDBACK_REPLY_TO_EMAIL`: a real inbox that receives customer responses (required).
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: existing feedback storage.

Restart the local server or redeploy after configuration changes. These settings
do not change the separate OTP sender. Reply bodies are plain text, so typed HTML
is displayed literally. No email is sent until an administrator selects **Send reply**.

Identical subject/message pairs for a feedback item share a permanent send record
and a Resend idempotency key. Concurrent submissions cannot send the same reply
twice. If a response is lost, choose **Retry same reply**; the stored sender,
recipient and body remain unchanged. A pending or unconfirmed reply blocks new
replies to that feedback. After 23 hours, automatic retry stops before Resend's
24-hour idempotency window expires: check the provider logs before any manual
reconciliation. Failed and unconfirmed attempts remain in the history even after
a reload. A successful provider send followed by a storage failure remains
pending and can be reconciled by retrying the same reply within that window.

References: [sending email](https://resend.com/docs/api-reference/emails/send-email),
[idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys).

## What This Project Demonstrates

As a portfolio project, RubriCheck shows experience across both product thinking and implementation:

- turning an education workflow into a focused SaaS product
- designing AI output around structured, usable results instead of raw generation
- handling real-world edge cases like file validation, usage limits, and entitlement restoration
- connecting product UX with billing, access control, and deployment concerns
- building a clean end-to-end flow from landing page to evaluation result

## System Flow

1. User submits a rubric and assignment draft.
2. The server validates files and input size.
3. The rubric is converted into structured grading criteria.
4. The draft is evaluated against each criterion.
5. The response is normalized into score ranges, feedback, and improvement priorities.
6. The UI renders a result that is easy to review and share.



## Live Product

- Website: https://rubricheck.com

## Pro Lifetime

Pro Lifetime is a USD $99.99 one-time purchase for ongoing Pro access. The pricing
control and checkout API are enabled and use the configured Stripe Price ID.
Checkout validates the amount, currency, one-time pricing, and active status before
opening a payment session. See [Stripe setup and activation](doc/pro-lifetime-stripe-setup.md).

## My rubrics and general criteria

Use **My rubrics** beside the rubric input to reopen recent rubrics, rename them,
or download their original files. Successful signed-in checks save up to 50 recent
rubrics per account in Redis. Original files expire 30 days after the rubric's
last successful check. Saved text and criteria remain available for reuse.

Choose **No rubric** to grade with general criteria. Assignment instructions are
optional. The six existing guide pages, including the essay page, link directly
to these starting options. No new migration or environment variables are needed.

See [storage, behavior, and verification](doc/verification/rubric-library.md).
Run `npm run test:all` and `npm run test:rubrics:browser` for regression coverage.

## Free evaluation usage

For new Supabase databases, apply all files in `supabase/migrations` in order. For existing databases, [reconcile the billing baseline and install paid request deduplication](doc/supabase-billing-verification.md) before deploying the app. See also [free evaluation reservations](doc/free-evaluation-reservations.md).


## Assignment sidebar and projects

The home sidebar lists account-specific projects and recent evaluations. Search (Ctrl/Cmd+K)
finds assignments by title or project name. Projects group successive evaluated drafts; results
can be moved between projects, and deleting a project keeps its assignments in Recents.

History uses the existing Upstash Redis configuration (no SQL migration). Account namespaces
are derived from verified session emails. Results and project metadata have no automatic expiry;
raw rubric/assignment inputs retain the existing 24-hour recovery TTL (extended for checkout).
Only server-generated feedback is archived, with the original feedback access tier enforced.
The metadata hash is separate from result snapshots so listing history does not load full feedback.

New evaluations are archived automatically. A previously saved browser result is imported only
while its account-owned server recovery record is still available. Already expired evaluations
cannot be reconstructed. A history storage failure leaves the successful grading result usable
and displays a notice. Account data deletion must remove the account workspace hash and its
associated result keys in addition to other account data.

Validation: `npm run test:all` and `node scripts/check_assignment_workspace.mjs`.
The browser check uses mocked API responses; set `TEST_BASE_URL` for a local Next server and
`PLAYWRIGHT_MODULE` if Playwright is installed outside this repository.

## Failed grading diagnostics

The admin dashboard's **Grading failures** inbox lists processing failures from the
last seven days. Authorized administrators can open the original text, download
uploaded files, inspect the request ID and failing stage, and delete a record early.
Successful checks and expected authentication, validation and quota rejections do
not create diagnostic archives. The workspace and privacy/retention pages disclose
the collection before submission.

Records use the existing Upstash Redis configuration and are encrypted with a key
derived specifically for diagnostics from `ENTITLEMENT_SESSION_SECRET`. No migration
or additional service is needed. Changing that secret makes existing archives
unreadable. TTLs remove originals after seven days, including interrupted writes.
Up to five failures per account (or guest network) per hour retain originals; later
failures remain listed with metadata only. Archives over 64 MiB of input data also
retain metadata only. Capture runs after the error response and cannot change
usage refunds or the original failure response.

See [implementation and verification](doc/verification/grading-failure-retention.md).
Run `npm run test:all` and `node scripts/check_grading_failures.mjs` against a local
server started with `ADMIN_SECRET=local-grading-failures-test` (or set matching
`TEST_ADMIN_SECRET` for the browser script). Browser APIs are mocked.

## Product feedback

The home and pricing Feedback buttons open an in-app form for guests and signed-in users.
Messages are stored in the existing Upstash Redis instance (no migration or new environment variables).
The admin dashboard has a Feedback inbox with newest-first pages of 25, refresh, and retry.
Only existing admin sessions or the configured admin secret can read `/api/admin/feedback`.
Submission accepts up to 5,000 characters and an optional reply email; verified account identity
comes from the server session. Limits allow five messages per hour per account, or IP for guests.
The inbox key is `rubricheck:{feedback}:inbox`; messages have no automatic expiry. Account data
deletion must also remove matching feedback records. Query strings and raw IPs are not stored.
`NEXT_PUBLIC_FEEDBACK_URL` is no longer used.

Validation: `npm run test:all` and `node scripts/check_feedback_navigation.mjs` against a local
Next server (supports `TEST_BASE_URL` and `PLAYWRIGHT_MODULE`). Browser checks mock API responses.

## Guest samples and assignment previews

The home page offers a prepared sample (no AI request or quota use) and one guest
assignment preview. Guests can upload the existing supported file formats or paste
text, with a 20,000-character limit for each parsed input and Standard mode only.
The response includes only the Evaluation Summary; criterion feedback stays on the server.

Guest access requires the existing Upstash Redis configuration. No migration or new
environment variable is needed. Atomic reservations prevent concurrent checks,
release on failures, and fail closed when storage is unavailable. A random HttpOnly
cookie enforces one successful preview per browser for up to one year; a hashed IP
marker also limits the same network to one preview per 24 hours. Deploy behind a
trusted proxy that sets the client IP headers, as with the existing usage limits.
Shared-network visitors who reach this limit can sign up for their account checks.

Inputs and results expire after 24 hours. After email verification, the same browser
can claim the saved evaluation and view the existing Free-tier criterion feedback
without another model call or consuming account checks. The original Free/Top-up/Pro
detail restrictions still apply. Claiming is bound to one verified account and
supports retries. Account free usage, paid credits, and project evaluations keep
their existing billing paths.

Validation: `npm run test:all`, `npm run test:trial:browser`, and the existing
workspace, recovery, and feedback browser scripts. Browser tests use mocked API
responses; set `TEST_BASE_URL` for a local Next server and `PLAYWRIGHT_MODULE`
if Playwright is installed outside this repository.

## Admin subscriber pagination

Before deploying the paginated admin dashboard, apply [supabase/admin_dashboard.sql](supabase/admin_dashboard.sql). See [deployment and verification](doc/admin-subscriber-pagination.md).

## Languages

English (`en`), Korean (`ko`) and Malay for Malaysia (`ms`) are available in the
sidebar account menu. Site language and the language used for new grading feedback
are saved independently to the authenticated account. Changing the language at the
top right of an existing result translates its visible feedback without changing
the original scores, saved result, usage balance or account preferences.

The existing Upstash Redis and OpenAI configuration is sufficient; there is no new
environment variable or database migration. Account defaults use
`rubricheck:preferences:<hashed-email>` without an expiry. Result translations are
cached per owner, original result and language for 24 hours, with up to 30 uncached
translation attempts per owner per hour. Include the preference key in account
data deletion procedures; transient translation keys expire automatically.

Public pages use the English canonical path, `/ko` and `/ms`, with server-rendered
translations, localized metadata, reciprocal hreflang links and sitemap entries.
Explicit public URLs keep their language even when the account or browser has a
different saved default. The neutral home URL (`/`) restores the saved site language;
the grading language is restored independently. Changing only the grading language
preserves the saved site default.
Add languages in `src/i18n`; English messages are the fallback. Grading evidence
quotes and user-supplied rubric names retain their original wording.

Validation: `npm run test:all`, `npm run build`, `npm run test:seo`, and
`npm run test:i18n:browser` against a local server. The browser test uses mocked
account and model responses and saves screenshots in `doc/verification/i18n`.
See [verification results](doc/verification/i18n/verification.json) and
[language-flow checks](doc/verification/i18n/results.json). Live model translation
quality and production account persistence require a deployment smoke test; the
automated runs isolate external services with fixtures and module mocks.

## Private study quizzes

The **New Quiz** sidebar entry opens `/quizzes?view=create`, switching to the teal
quiz workspace. **My quizzes** inside that workspace opens the saved quiz library.
**Create a review Quiz** beside Evaluation Summary starts with that assignment attached.
Verified users can create four-option multiple-choice and O/X questions from an
exact graded assignment version, PDF, DOCX, PPTX, TXT, or PNG/JPG.
Sources can be previewed and selected by page, slide, or paragraph. Guest users
see prepared samples and return to their chosen creation flow after login.
Creation starts with materials and a question count (10, capped at the remaining
free balance); title, language, difficulty, project and purpose are in Advanced settings.
The public `/ai-quiz-generator` page and private screens support all seven site languages.

Free and credit-only accounts share **10 generated questions for the account's
lifetime**, across both creation paths. Monthly, annual and lifetime Pro have no
monthly question limit. Each request allows 1–20 questions (up to the free balance),
five sources, 20 MiB per file, 50 MiB total, 50 selected pages/slides/images, and
50,000 selected characters. Grading credits are independent. Only successfully
saved questions count; deleting a quiz does not restore usage. Practice is free.

The existing Upstash Redis, OpenAI and Google Vision OCR configuration is sufficient;
there is no SQL migration or new service. Generation runs after the HTTP response,
with persistent job status, atomic quota reservation, idempotent completion and a
five-minute lease. Interrupted jobs release reservations when the library or next
request checks them. A second model pass rejects unsupported or ambiguous questions.

New extracted sources expire after 24 hours. Assignment sources preserve their
existing recovery deadline. Saved questions and attempts persist independently.
Deleting a project detaches quizzes; deleting a quiz removes its questions, attempts
and reports. The existing support-driven account erasure process must call
`deleteQuizAccountData(email)` from `src/lib/quizStore.ts` after stopping account
access, alongside existing account cleanup. This removes the account's quiz hash,
sources, incomplete uploads and locks. It is not exposed as a public deletion API.

The admin **Quiz activity** panel summarizes stored quiz users, quizzes, questions,
practice/review sessions and generation statuses through the admin-only
`GET /api/admin/quizzes`. It also provides a searchable, paginated quiz library via
`?view=list` and loads a selected quiz's questions, answers, explanations, and source
references via `?view=detail&owner=...&id=...`. Deleted quizzes and sessions are
excluded; completed generation jobs can remain after quiz deletion. Reads are
bounded, and partial snapshots display minimum counts instead of apparent global
totals. Storage failures show an error rather than zero. Metrics use a 15-second
in-process cache; **Refresh quizzes** bypasses it. Quiz list and detail responses are
uncached and remain admin-only. No migration is required.

See [quiz implementation and verification](doc/verification/quiz/README.md).
Run `npm run test:all`, `npm run build`, and `npm run test:quiz:browser`.
The browser script uses a local production server on port 3217 with
`ENTITLEMENT_SESSION_SECRET=local-quiz-browser-test-only`; override `TEST_BASE_URL`
and `PLAYWRIGHT_MODULE` if needed. Its private APIs use fixtures. Opt-in integration
scripts exercise real Redis and the configured model with isolated synthetic
accounts and remove their data in `finally`:

```powershell
$env:QUIZ_REDIS_TEST='1'
node --env-file=.env.local --import ./scripts/register-test-resolver.mjs --experimental-strip-types scripts/test_quiz_redis.ts
$env:QUIZ_GENERATION_TEST='1'
node --env-file=.env.local --import ./scripts/register-test-resolver.mjs --experimental-strip-types scripts/test_quiz_generation.ts
```

## Revenue and conversion measurement

See the [October 22 revenue audit and growth handoff](doc/growth/2026-10-22-revenue-growth.md)
for verified baseline figures, privacy-aware funnel measurement, the reversible
Credits/Pro comparison, SEO priorities, local verification, and the 7/14/30-day review plan.
First-party collection defaults off. The additive migration, daily retention job,
server configuration and production rollout require approval before enabling it.
