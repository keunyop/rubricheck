import Link from "next/link";
import { RUBRIC_POINTS_POST, RUBRIC_SELF_ASSESSMENT_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function AnalyticHolisticRubricArticle() {
  return <>
    <p className={styles.lead}>An analytic rubric rates each criterion separately. A holistic rubric selects one description for the work as a whole. The quickest way to tell them apart: check whether the instructions ask you to choose one level per row or one level for the entire assignment.</p>

    <section aria-labelledby="rubric-comparison-task">
      <h2 id="rubric-comparison-task">One draft, two scoring methods</h2>
      <p>Imagine a one-paragraph proposal for a campus study room. It cites occupancy records but does not say that they cover only exam week. Its recommendation comes in the last sentence: pilot a 10 p.m. closing time on weekdays during exams.</p>
      <figure className={styles.figure}>
        <div className={`${styles.tableWrap} ${styles.scrollTable}`} role="region" aria-label="Analytic rubric example, scroll horizontally for all columns" tabIndex={0}>
          <table>
            <caption>Analytic example: rate each criterion from 0 to 2</caption>
            <thead><tr><th scope="col">Criterion</th><th scope="col">2</th><th scope="col">1</th><th scope="col">0</th></tr></thead>
            <tbody>
              <tr><th scope="row">Claim</th><td>Names action and scope.</td><td>Names action but not scope.</td><td>Gives no recommendation.</td></tr>
              <tr><th scope="row">Evidence</th><td>Connects evidence to the claim and addresses a limit.</td><td>Uses relevant evidence without addressing a limit.</td><td>Offers no relevant evidence.</td></tr>
              <tr><th scope="row">Organization</th><td>Leads with a claim and develops it logically.</td><td>Claim is identifiable but buried.</td><td>Reasoning cannot be followed.</td></tr>
            </tbody>
          </table>
        </div>
        <figcaption>The draft names a specific change and when it applies, so the worked scores are Claim 2, Evidence 1, and Organization 1. This example calls for adding the rows, for a total of 4/6.</figcaption>
      </figure>
      <div className={styles.example}>
        <p><strong>Holistic example: choose one overall description.</strong></p>
        <ul>
          <li><strong>Strong:</strong> The recommendation is easy to find, and the paragraph explains what the evidence supports and where it stops.</li>
          <li><strong>Developing:</strong> The paragraph has a defensible recommendation and relevant support, but a gap in explanation or organization weakens the case.</li>
          <li><strong>Not yet meeting:</strong> The recommendation or relevant support is missing, so the reader cannot assess the case.</li>
        </ul>
      </div>
      <p>The same draft fits <strong>Developing</strong>. The label is the overall judgment, not an average of made-up row scores. An instructor may still leave comments on individual strengths and gaps.</p>
    </section>

    <section aria-labelledby="rubric-comparison-revision">
      <h2 id="rubric-comparison-revision">Choose a revision that fits the rubric you have</h2>
      <ol className={styles.checklist}>
        <li><strong>Analytic:</strong> Find the exact phrase that separates your current level from the next one. Here, add a limitation: “The records cover only exam week, so they support a short trial, not later hours year-round.”</li>
        <li><strong>Holistic:</strong> Read the next overall description and check what is still missing. Here, place the recommendation first, then explain why the records support a trial rather than a permanent change.</li>
        <li><strong>Either:</strong> Keep the supplied levels and any printed weighting rule. If the rubric gives a single overall level or does not specify weights, do not invent a conversion. Use the <Link href={RUBRIC_POINTS_POST.path}>points and weights guide</Link> if the written total is unclear.</li>
      </ol>
      <p>For a short written reflection, point to the sentence you revised and say which part of the rubric it addresses. See an example in the <Link href={RUBRIC_SELF_ASSESSMENT_POST.path}>rubric self-assessment guide</Link>.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="rubric-comparison-cta">
      <h2 id="rubric-comparison-cta">Review your draft against the original rubric</h2>
      <p>Bring the complete instructions and rubric to the workspace. Compare any suggested edit with the descriptions your instructor gave you. AI feedback is guidance, not your official grade; follow your course rules before sharing work.</p>
      <Link href="/workspace?from=blog-rubric-comparison#rubric-checker" className={styles.button}>Open my rubric workspace →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="rubric-comparison-source">
      <h2 id="rubric-comparison-source">Further reading</h2>
      <p>The study-room draft and both rubrics were created for this guide. See <a href="https://www.queensu.ca/ctl/resources/graduate-student-post-doctoral-and-ta/teaching-assistant-toolkit/assignments-and-exams">Queen’s University on analytic and holistic grading</a> and <a href="https://www.cmu.edu/teaching/assessment/assesslearning/rubrics.html">Carnegie Mellon’s rubric examples</a>.</p>
    </section>
  </>;
}
