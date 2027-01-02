import Link from "next/link";
import { BLOG_POST, RUBRIC_FEEDBACK_REVISION_POST } from "../../src/config/blog";
import { RubricSelfAssessmentFigure } from "./_components/RubricSelfAssessmentFigure";
import styles from "./blog.module.css";

export function RubricSelfAssessmentArticle() {
  return <>
    <p className={styles.lead}>A rubric self-assessment explains how your draft meets a criterion, using evidence a reader can locate. Name the requirement, point to a passage, judge what that passage demonstrates, and acknowledge any gap. If revision is still possible, finish with a specific next step.</p>
    <p>This guide is for assignments that ask you to evaluate your own work or submit a short commentary beside it. The worked example replaces &quot;I met the rubric&quot; with a supported judgment. Your instructor&apos;s instructions decide the format, length, and whether a rating is required.</p>

    <section aria-labelledby="self-assessment-purpose">
      <h2 id="self-assessment-purpose">Assess the work against the descriptor</h2>
      <p><a href="https://www.cmu.edu/teaching/designteach/teach/rubrics.html">Carnegie Mellon University&apos;s rubric guide</a> explains how performance descriptions communicate expectations and help students monitor their progress. Use the actual description supplied for your task rather than deciding what &quot;good writing&quot; means in general.</p>
      <p>A criterion name such as &quot;analysis&quot; is only a label. Its descriptor might ask you to compare alternatives, evaluate a source, explain a limitation, or connect a concept to a case. Read the full row before evaluating your draft. If you must select a level, compare the neighboring descriptions too.</p>
      <p>Separate effort from demonstrated performance. &quot;I spent several hours researching&quot; describes your process, but does not show that the essay evaluates sources. Point to the evaluation itself. If the assignment also asks about your process, address that requirement separately.</p>
    </section>

    <section aria-labelledby="self-assessment-example">
      <h2 id="self-assessment-example">Worked example: evaluate a glossary recommendation</h2>
      <p className={styles.note}>Fictional practice exercise. The task, glossary options, rubric descriptor, draft, and self-assessments were created for this article.</p>
      <p><strong>Practice task:</strong> Recommend an organization for a course glossary using the supplied outlines. Explain the choice and a trade-off.</p>
      <div className={styles.practice}>
        <h3>Supplied options</h3>
        <p><strong>Option A:</strong> All terms appear in one alphabetical list.</p>
        <p><strong>Option B:</strong> Terms appear in thematic groups. Terms are alphabetical within each group, but there is no overall alphabetical index.</p>
        <h3>Illustrative criterion</h3>
        <p>Compare both options, justify your recommendation using features of the supplied outlines, and explain one trade-off that affects the choice.</p>
        <h3>Draft passage</h3>
        <p>Option A lists terms alphabetically, while Option B groups them by theme. I recommend Option B because it is a better way to organize the material.</p>
      </div>
      <p>The draft identifies a difference and makes a recommendation. It has not explained why grouping serves the intended use, or what is lost without an overall index. The self-assessment should acknowledge both the work present and the work missing.</p>

      <h3>An unsupported self-assessment</h3>
      <blockquote className={styles.example}><p>I fully meet the comparison criterion because I discuss both options and make a clear recommendation. My paragraph is detailed and shows strong analysis.</p></blockquote>
      <p>This treats naming two options as satisfying the whole descriptor. &quot;Detailed&quot; and &quot;strong&quot; are judgments without evidence. The statement overlooks the missing justification and trade-off.</p>

      <h3>A self-assessment supported by the draft</h3>
      <blockquote className={styles.example}><p>I partially meet the criterion in the recommendation paragraph. Its opening sentence compares the alphabetical list with thematic grouping, and the second sentence selects Option B. However, describing B as &quot;a better way&quot; does not justify the choice using a specific feature. I also omit the trade-off created by its lack of an overall alphabetical index. My next edit is to explain what grouping related terms would allow a reader to compare, then acknowledge that locating a term without knowing its theme could require checking several groups.</p></blockquote>
      <p>This commentary names a location, identifies what it contains, and checks all three parts of the descriptor. &quot;Partially&quot; describes the evidence in the passage. The proposed revision follows from the supplied outlines.</p>
      <RubricSelfAssessmentFigure />
    </section>

    <section aria-labelledby="self-assessment-writing">
      <h2 id="self-assessment-writing">Write a judgment another reader can check</h2>
      <p>Use four connected statements as a drafting aid: identify the criterion, name the relevant passage, explain what that evidence demonstrates, and acknowledge what remains unresolved. Finish with a revision or question if the submission format allows it.</p>
      <p>For example: &quot;Under the evidence criterion, paragraph four uses both assigned readings. It identifies their different explanations, but does not yet explain why the difference matters for my recommendation. I need to add that reasoning after the comparison.&quot; Replace these locations and claims with details from your own draft.</p>
      <p>Keep the judgment proportional to the evidence. A citation does not establish that a source was interpreted accurately. Mentioning a limitation does not necessarily explain how it changes the conclusion. Show the relationship the descriptor asks for rather than counting surface features.</p>
      <p>If the rubric covers several criteria, assess them separately before writing an overall judgment. One convincing section cannot show that every requirement is met. The <Link href={BLOG_POST.path}>assignment requirements checklist</Link> covers submission instructions alongside the quality criteria.</p>
    </section>

    <section aria-labelledby="self-assessment-score">
      <h2 id="self-assessment-score">What if you must choose a level or score?</h2>
      <p>Follow the scoring rules provided with the assignment. Support a required rating with the descriptor and evidence from your draft. Do not invent point values or assume every row has the same weight.</p>
      <p>When your work fits some parts of a level but not others, explain the mismatch. Your instructor may have rules for deciding between levels. Record a genuine question rather than presenting a guess as an official marking rule.</p>
      <p>When you receive feedback, compare both judgments with the same passage and descriptor. The <Link href={RUBRIC_FEEDBACK_REVISION_POST.path}>rubric feedback revision example</Link> can help turn that comparison into an edit.</p>
    </section>

    <section className={styles.practice} aria-labelledby="self-assessment-checklist">
      <h2 id="self-assessment-checklist">Check before submitting the commentary</h2>
      <ol className={styles.checklist}>
        <li><strong>Use the assigned criterion.</strong> Does your judgment address the complete descriptor?</li>
        <li><strong>Locate the evidence.</strong> Can a reader find the paragraph, figure, or other feature you mention?</li>
        <li><strong>Explain the match.</strong> How does that evidence meet the requirement?</li>
        <li><strong>Acknowledge the gap.</strong> Distinguish missing work from work that is present but unclear.</li>
        <li><strong>Follow the format.</strong> Include a rating, reflection, or next action as the assignment requires or permits.</li>
      </ol>
      <p>Keep the commentary in your own voice and based on your actual work. A qualified judgment can be useful when it identifies precisely what remains unresolved.</p>
    </section>

    <p>If your self-assessment includes marks, <Link href="/blog/rubric-score-calculator">calculate your weighted rubric score</Link> to see which criterion leaves the most room for improvement.</p>

    <aside className={styles.cta} aria-labelledby="self-assessment-cta">
      <h2 id="self-assessment-cta">Review the draft before judging the feedback</h2>
      <p>If your course permits AI feedback, add a draft and rubric you may share to RubriCheck. Compare suggestions with your criterion, passage, and judgment. Without a rubric, start with general criteria; those do not reproduce your instructor&apos;s marking scheme.</p>
      <p>A guest can start with a free summary preview. A free account provides brief feedback on each criterion. Detailed breakdowns require credits or Pro. Check AI suggestions against your rubric and sources. Your instructor determines the official grade. Follow your course&apos;s AI policy, remove unnecessary personal information, and share only permitted material. See the <Link href="/legal/privacy">privacy policy</Link>.</p>
      <Link href="/workspace?from=blog-rubric-self-assessment#rubric-checker" className={styles.button}>Review my draft before self-assessing &rarr;</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="self-assessment-sources">
      <h2 id="self-assessment-sources">Rubric guidance and example notes</h2>
      <ul><li><a href="https://www.cmu.edu/teaching/designteach/teach/rubrics.html">Carnegie Mellon University: Grading and Performance Rubrics</a>: performance descriptions and students&apos; use of rubrics to monitor progress.</li></ul>
      <p>Source checked 2 December 2026. The glossary exercise, diagram, and self-assessments are original fictional teaching materials.</p>
    </section>
  </>;
}
