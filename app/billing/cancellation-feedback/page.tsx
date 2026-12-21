import { cookies, headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCreditEmailFromCookie } from "../../../src/lib/creditSession";
import { CANCEL_SURVEY_COOKIE, canShowCancellationSurvey } from "../../../src/lib/cancellationSurveyServer";
import { buildNoIndexMetadata } from "../../../src/lib/seo";
import { CANCELLATION_REASONS } from "../../../src/lib/cancellationSurveyPolicy";

export const metadata = buildNoIndexMetadata("Subscription feedback", "Optional feedback after a confirmed subscription cancellation.");
const copy = {
  no_current_need: "I don’t need it right now",
  price: "The price was too high",
  feedback: "The grading feedback didn’t meet my expectations",
  other: "Something else",
};

export default async function CancellationFeedbackPage() {
  const h = await headers();
  const email = getCreditEmailFromCookie(new Request("https://rubricheck.com", { headers: h }));
  const token = (await cookies()).get(CANCEL_SURVEY_COOKIE)?.value;
  if (!email || !await canShowCancellationSurvey(email, token).catch(() => false)) redirect("/pricing");

  return (
    <main className="mx-auto max-w-xl px-5 py-12 sm:py-20">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <p className="text-sm font-semibold text-emerald-800">Cancellation confirmed</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">What made you cancel?</h1>
        <p className="mt-2 text-sm text-slate-600">Your cancellation is already confirmed. This question is optional.</p>
        <form method="post" action="/billing/cancellation-feedback/answer" className="mt-5">
          <fieldset className="space-y-2">
            <legend className="sr-only">Choose one reason</legend>
            {CANCELLATION_REASONS.map((reason) => (
              <label key={reason} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900">
                <input name="reason" type="radio" value={reason} required /> {copy[reason]}
              </label>
            ))}
          </fieldset>
          <button type="submit" className="mt-5 min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Send feedback</button>
        </form>
        <form method="post" action="/billing/cancellation-feedback/answer" className="mt-2">
          <button name="reason" value="skip" type="submit" className="min-h-11 rounded-lg px-2 text-sm font-medium text-slate-700 underline">Skip</button>
        </form>
        <Link href="/billing/manage" className="mt-2 inline-flex min-h-11 items-center text-sm text-slate-600 underline">Back to billing</Link>
      </div>
    </main>
  );
}
