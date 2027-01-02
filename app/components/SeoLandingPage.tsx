import { localizeSeoGuide } from "../../src/i18n/seoGuides";
import { getTranslator, getLocale } from "../../src/i18n/server";
import { localizedPath } from "../../src/i18n/config";
import Link from "next/link";
import type { SeoLandingPageContent } from "../../src/config/seoPages";
import { FREE_TRIAL_LIMIT } from "../../src/config/plans";
import { buildBreadcrumbSchema, buildWebPageSchema } from "../../src/lib/seo";
import { JsonLd } from "./JsonLd";
import { BLOG_POST, CRITICAL_ANALYSIS_POST, REFLECTIVE_WRITING_POST, LAB_DISCUSSION_POST, RUBRIC_CALCULATOR_POST } from "../../src/config/blog";

export async function SeoLandingPage({ page }: { page: SeoLandingPageContent }) {
  const t = await getTranslator();
  const locale = await getLocale();
  page = localizeSeoGuide(page, locale);
  const href = (path: string) => localizedPath(path, locale);
  const breadcrumbItems = [
    { name: t("Home"), path: href("/") },
    { name: page.h1, path: href(page.path) },
  ];

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-slate-50 px-4 py-6 md:py-10 text-slate-900">
      <JsonLd data={buildWebPageSchema({ title: page.title, description: page.description, path: page.path, locale })} />
      <JsonLd data={buildBreadcrumbSchema(breadcrumbItems)} />
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 md:p-8">
          <nav aria-label={t("Breadcrumb")} className="text-sm text-slate-600">
            <ol className="flex flex-wrap items-center gap-2">
              <li><Link href={href("/")} className="underline underline-offset-4">{t("Home")}</Link></li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">{page.h1}</li>
            </ol>
          </nav>
          <div className="mt-5 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-700">{page.eyebrow}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">{page.h1}</h1>
            <p className="mt-4 text-base leading-7 text-slate-700 md:text-lg">{page.intro}</p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href={href(page.ctaHref)} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[var(--rc-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--rc-accent-hover)] sm:w-auto">{page.ctaLabel}</Link>
            <Link href={href(`/workspace?start=general&from=${page.slug}#rubric-checker`)} className="inline-flex min-h-11 items-center text-sm font-medium text-indigo-800 underline decoration-indigo-300 underline-offset-4 hover:decoration-current">{t("Check without a rubric")}</Link>
            <Link href={href(`/workspace?start=library&from=${page.slug}#rubric-checker`)} className="inline-flex min-h-11 items-center text-sm font-medium text-indigo-800 underline decoration-indigo-300 underline-offset-4 hover:decoration-current">{t("Use a saved rubric")}</Link>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {t("Try a free preview, or sign up for {count} free checks.", { count: FREE_TRIAL_LIMIT })}
          </p>
        </section>

        <section aria-label={t("Review guide")} className="grid gap-4 md:grid-cols-2">
          {locale === "en" && ["/ai-rubric-grader", "/rubric-checker"].includes(page.path) && (
            <p className="text-sm leading-6 text-slate-700 md:col-span-2">
              Already have scores for each criterion? Use the <Link href={RUBRIC_CALCULATOR_POST.path} className="font-medium text-indigo-700 underline underline-offset-4">free rubric score calculator</Link> to convert points or weights into a percentage.
            </p>
          )}
          {page.sections.map((section) => (
            <article key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{section.title}</h2>
              <p className="mt-3 text-sm leading-7 text-slate-700 md:text-[15px]">{section.body}</p>
            </article>
          ))}
        </section>

        <section aria-labelledby="worked-example" className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm md:p-8">
          <h2 id="worked-example" className="text-2xl font-semibold">{page.example.title}</h2>
          <p className="mt-3 leading-7 text-slate-700">{page.example.description}</p>
          <div role="region" aria-label={page.example.title} tabIndex={0} className="mt-5 overflow-x-auto rounded-xl border border-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-600">
            <table className="w-full min-w-[36rem] border-collapse text-start text-sm">
              <caption className="sr-only">{page.example.title}</caption>
              <thead className="bg-indigo-50">
                <tr>{page.example.columns.map((column) => <th key={column} scope="col" className="p-4 text-start font-semibold">{column}</th>)}</tr>
              </thead>
              <tbody>
                {page.example.rows.map((row) => (
                  <tr key={row[0]} className="border-t border-slate-200 align-top">
                    <th scope="row" className="p-4 text-start font-medium">{row[0]}</th>
                    <td className="p-4 leading-6 text-slate-700">{row[1]}</td>
                    <td className="p-4 leading-6 text-slate-700">{row[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-500">{page.example.note}</p>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-2xl font-semibold">{t("Frequently asked questions")}</h2>
          <div className="mt-5 space-y-3">
            {page.faqItems.map((item) => (
              <details key={item.question} className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                <summary className="cursor-pointer text-sm font-semibold">{item.question}</summary>
                <p className="mt-3 text-sm leading-7 text-slate-700">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-2xl font-semibold">{t("More ways to review your draft")}</h2>
          <p className="mt-3 text-sm leading-6 text-slate-700">{t("Find guidance for your assignment type or learn how to apply the feedback.")}</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <Link href={href("/ai-quiz-generator")} className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 transition hover:border-teal-400 hover:shadow-md">
              <h3 className="text-base font-semibold text-teal-800">{t("Quiz generator")}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{t("Create a review Quiz")}</p>
            </Link>
            {page.relatedLinks.map((link) => (
              <Link key={link.href} href={href(link.href)} className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 hover:shadow-md">
                <h3 className="text-base font-semibold">{link.label}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{link.description}</p>
              </Link>
            ))}
          </div>
        </section>
        {locale === "en" && ["/assignment-rubric-checker", "/essay-rubric-checker", "/how-to-use-a-rubric-to-check-an-assignment", "/rubric-feedback-tool"].includes(page.path) && <aside className="rounded-2xl border border-indigo-100 bg-white p-6">
          <h2 className="text-lg font-semibold">Have you covered every requirement?</h2>
          <p className="mt-3 leading-7">Use <Link href={BLOG_POST.path} className="text-indigo-700 underline underline-offset-4">our assignment requirements checklist</Link> to turn your instructions into a final review, with a worked example.</p>
          <p className="mt-3 leading-7">If your feedback says your essay is too descriptive, try <Link href={CRITICAL_ANALYSIS_POST.path} className="text-indigo-700 underline underline-offset-4">this critical analysis revision exercise</Link>.</p>
          {["/assignment-rubric-checker", "/rubric-feedback-tool"].includes(page.path) && <p className="mt-3 leading-7">Writing a science or engineering report? Use our <Link href={LAB_DISCUSSION_POST.path} className="text-indigo-700 underline underline-offset-4">lab report discussion example</Link> to connect measurements, interpretation and limitations.</p>}
          {["/essay-rubric-checker", "/rubric-feedback-tool"].includes(page.path) && <p className="mt-3 leading-7">Writing about your own experience? Move from the event to its meaning and a specific next action with our <Link href={REFLECTIVE_WRITING_POST.path} className="text-indigo-700 underline underline-offset-4">worked reflective writing example</Link>.</p>}
        </aside>}
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={href(page.ctaHref)} className="rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white">{page.ctaLabel}</Link>
          <Link href={href(`/workspace?start=general&from=${page.slug}#rubric-checker`)} className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">{t("Check without a rubric")}</Link>
        </div>
      </div>
    </main>
  );
}
