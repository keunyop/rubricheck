"use client";

import { LandingEntry } from "./LandingEntry";
import { HomeResources } from "./HomeResources";
import { QuizSample } from "./QuizSample";
import { useQuizDiscovery } from "./useQuizDiscovery";
import { trackQuiz } from "../../src/lib/quizAnalytics";
import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "./LanguageProvider";
import { SAMPLE_EVALUATION as sample } from "../../src/config/sampleEvaluation";
import { FREE_TRIAL_LIMIT } from "../../src/config/plans";
import styles from "./product.module.css";

const steps = [
  ["Bring your draft", "Upload your assignment and rubric, or paste the text. No rubric? Start with general criteria."],
  ["Find the gaps", "Review estimated scores against the criteria and see where your draft needs attention."],
  ["Revise with a plan", "Start with the leading improvement priority, make your edits, and check your next version."],
];

function Arrow() {
  return <svg className={styles.arrow} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h16m-7-7 7 7-7 7" />
  </svg>;
}

export function ProductOverview({ home = false }: { home?: boolean }) {
  const { t, href } = useLanguage();
  const [selected, setSelected] = useState(1);
  const [mode, setMode] = useState<"assignment" | "quiz">("assignment");
  const quizEntry = useQuizDiscovery<HTMLButtonElement>("tab");
  function selectMode(value: "assignment" | "quiz") {
    if (value === "quiz" && mode !== "quiz") trackQuiz("quiz_mode_selected", "tab");
    setMode(value);
  }
  const criterion = sample.rubric[selected];
  return <main id="main-content" tabIndex={-1} className={styles.page}>
    <div className={styles.container}>
      <LandingEntry home={home} />
      <section className={styles.heroSection} data-mode={mode} aria-labelledby="product-title">
        <div className={styles.modeTabs} role="tablist" aria-label={t("Product")}>
          {(["assignment", "quiz"] as const).map(value => <button
            key={value} id={`product-tab-${value}`} type="button" role="tab"
            ref={value === "quiz" ? quizEntry : undefined}
            aria-selected={mode === value} aria-controls="product-panel"
            tabIndex={mode === value ? 0 : -1} data-mode={value}
            onClick={() => selectMode(value)}
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "assignment" : event.key === "End" ? "quiz" : mode === "assignment" ? "quiz" : "assignment";
              selectMode(next);
              document.getElementById(`product-tab-${next}`)?.focus();
            }}
          ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" width="18" height="18" aria-hidden="true">
            {value === "assignment" ? <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M8 13h8m-8 4h5" /> : <path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 5 1.5 1.5L11 8m2 1h4M7 15h2m4 0h4" />}
          </svg>{t(value === "assignment" ? "Assignment" : "Quiz generator")}</button>)}
        </div>
        <div className={styles.hero} id="product-panel" role="tabpanel" aria-labelledby={`product-tab-${mode}`} tabIndex={0}>
        <div className={styles.heroCopy}>
          <h1 id="product-title">
            {mode === "quiz" ? t("Turn your study materials into quizzes") : home
              ? t("Check your draft against your rubric")
              : <>{t("Know what to improve.")} {t("Before you submit.")}</>}
          </h1>
          <p className={styles.intro}>{mode === "quiz"
            ? t("Create multiple-choice and true/false questions from assignments, PDFs, slides and notes.")
            : home
              ? t("Paste or upload your essay or assignment to see an estimated score range. No rubric? Use general criteria.")
              : t("Paste or upload your draft. Use your rubric or start with general criteria.")}</p>
          <div className={styles.actions}>
            <Link href={href(mode === "assignment" ? "/workspace" : "/quizzes?view=create")} className={styles.primary} onClick={() => { if (mode === "quiz") trackQuiz("quiz_create_clicked", "hero"); }}>{t(mode === "assignment" ? "Check my draft for free" : "Create a quiz")} <Arrow /></Link>
          </div>
          <p className={styles.note}>{t(mode === "assignment" ? "One free summary. No sign-up." : "Sign up for 10 free questions in total.")}</p>
          {mode === "quiz" && <Link href={href("/ai-quiz-generator")} className={styles.textLink}>{t("Explore the quiz generator")} <Arrow /></Link>}
        </div>
        {mode === "assignment" ? <section id="sample-feedback" className={styles.preview} aria-labelledby="preview-title">
          <div id={home ? "how-it-works" : undefined} className={styles.previewTop}>
            <div>
              <p className={styles.sampleLabel}>
                <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
                  <path d="M4 18h4L20 6a2.8 2.8 0 0 0-4-4L4 14v4Zm10-14 4 4M4 22h16" />
                </svg>
                {t("Sample evaluation")}
              </p>
              <h2 id="preview-title">{t(sample.title)}</h2>
            </div>
            <div className={styles.scoreRow}>
              <p>{t("Estimated Score Range")}</p>
              <strong dir="ltr">{sample.overallRange}<small> / 100</small></strong>
            </div>
          </div>
          <p className={styles.previewHint} id="sample-hint">{t("Explore a criterion to see the feedback.")}</p>
          <div className={styles.criteria} role="group" aria-label={t("Sample rubric")} aria-describedby="sample-hint">
            {sample.rubric.map((item, index) => <button type="button" key={item.name} aria-pressed={selected === index} aria-controls="sample-criterion-feedback" onClick={() => setSelected(index)}>
              <span>{t(item.name)}</span>
              <span className={styles.track} aria-hidden="true">
                <span style={{ width: `${item.range[0] / item.max * 100}%` }} />
                <span style={{ width: `${(item.range[1] - item.range[0]) / item.max * 100}%` }} />
              </span>
              <span dir="ltr">{item.range.join("–")} <small>/ {item.max}</small></span>
            </button>)}
          </div>
          <div id="sample-criterion-feedback" className={styles.feedback} aria-live="polite" aria-atomic="true">
            <p>{t(criterion.name)}</p>
            <p>{t(criterion.feedback)}</p>
          </div>
          <p className={styles.sampleNote}>{t("Prepared example. No check is used. AI estimates are not official grades.")}</p>
        </section> : <QuizSample showCreateAction />}
        </div>
      </section>

      {home ? <HomeResources /> : <ProductDetails />}
    </div>
  </main>;
}

// Keep the full tour on /product. The home page leads straight to the sample and common questions.
function ProductDetails() {
  const { t, href } = useLanguage();
  return <>
      <section id="how-it-works" className={styles.section} aria-labelledby="steps-title">
        <div className={styles.sectionHeading}><h2 id="steps-title">{t("Your rubric. Your draft. Your next step.")}</h2></div>
        <ol className={styles.steps}>{steps.map(([title, description], index) => <li key={title}><span className={styles.stepNumber}>0{index + 1}</span><h3>{t(title)}</h3><p>{t(description)}</p></li>)}</ol>
      </section>

      <section className={styles.workflow} aria-labelledby="workflow-title">
        <div><h2 id="workflow-title">{t("Give your revisions a home.")}</h2><p>{t("Sign in to keep your work organized, return to previous feedback, and reuse the rubrics you already added.")}</p><Link href={href("/help")} className={styles.textLink}>{t("Explore the help center")} <Arrow /></Link></div>
        <div className={styles.featureList}>
          {[["01", "Assignment history", "Return to saved evaluations from Recents without uploading the same work again."], ["02", "Projects & versions", "Keep related drafts in a project so each version has its own feedback."], ["03", "Reusable rubrics", "Open My rubrics to use a saved rubric for your next assignment."]].map(([number, title, description]) => <article key={title}><span aria-hidden="true">{number}</span><div><h3>{t(title)}</h3><p>{t(description)}</p></div></article>)}
        </div>
      </section>

      <section className={styles.trust} aria-labelledby="trust-title">
        <h2 id="trust-title">{t("Useful feedback. Informed decisions.")}</h2>
        <div className={styles.trustGrid}>
          <article><h3>{t("You stay in control")}</h3><p>{t("Review suggestions against your rubric and follow your institution’s rules. Your instructor determines the official grade.")}</p><Link href={href("/legal/ai-disclaimer")}>{t("AI feedback limitations")} <Arrow /></Link></article>
          <article><h3>{t("Understand your data")}</h3><p>{t("Read what is processed, how saved work is retained, and how to request deletion before uploading sensitive information.")}</p><Link href={href("/legal/data-retention")}>{t("Data Retention")} <Arrow /></Link></article>
          <article><h3>{t("Start with what you need")}</h3><p>{t("Try a preview, then sign up for {count} free checks. Credits and Pro unlock more feedback; rewrite suggestions require Pro.", { count: FREE_TRIAL_LIMIT })}</p><Link href={href("/pricing")}>{t("Compare plans")} <Arrow /></Link></article>
        </div>
      </section>
      <section className={styles.cta} aria-labelledby="cta-title"><div><h2 id="cta-title">{t("Start with the draft you have.")}</h2><p>{t("Bring your own rubric or use general criteria to get started.")}</p></div><Link href={href("/workspace")} className={styles.primary}>{t("Check my draft for free")} <Arrow /></Link></section>
  </>;
}
