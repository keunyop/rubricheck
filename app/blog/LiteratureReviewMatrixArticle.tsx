import Link from "next/link";
import { ANNOTATED_BIBLIOGRAPHY_POST, SOURCE_EVALUATION_POST, SYNTHESIS_PARAGRAPH_POST } from "../../src/config/blog";
import { LiteratureReviewMatrixFigure } from "./_components/LiteratureReviewMatrixFigure";
import styles from "./blog.module.css";

export function LiteratureReviewMatrixArticle() {
  return <>
    <p className={styles.lead}>A literature review matrix is a table for comparing sources before you draft. Give each source a row, choose columns that reflect your research question, and record what each source contributes to those questions. Then read across sources to identify relationships your review needs to explain.</p>
    <p>The example below uses three fictional notes about student project logs. It shows how to keep methods and limitations visible, distinguish a proposal from a reported finding, and turn the table into a paragraph plan. The matrix helps organize your reading; it does not replace reading or evaluating the sources.</p>

    <section aria-labelledby="matrix-purpose">
      <h2 id="matrix-purpose">Use the table to compare, not just collect</h2>
      <p><a href="https://guides.library.jhu.edu/lit-review/synthesize">Johns Hopkins University&apos;s literature review guide</a> describes a synthesis matrix as a way to record source points and their relationships through themes or variables. A useful column gives you a question to ask of every source, rather than a space to paste an entire summary.</p>
      <p>A bibliography identifies sources. An annotation explains an individual source. A review matrix makes selected details comparable across sources. You may use your <Link href={ANNOTATED_BIBLIOGRAPHY_POST.path}>annotated bibliography notes</Link> to fill it, but you still need to decide what the sources have in common and where they differ.</p>
      <p>Choose columns for the task. A review of empirical studies may need population, design, and outcome columns. A comparison of interpretations may need concepts, claims, and textual evidence. Keep full citations and page or section references with your notes, even when the visible table uses short labels.</p>
    </section>

    <section aria-labelledby="matrix-example">
      <h2 id="matrix-example">Worked example: compare three notes about project logs</h2>
      <p className={styles.note}>Fictional practice exercise. The question, source notes, matrix, and draft paragraph were created for this article. They are not published studies, actual student work, research findings, or a RubriCheck evaluation.</p>
      <p><strong>Practice question:</strong> What do the supplied sources suggest about making work and decisions visible in student project logs, and what remains untested?</p>
      <div className={styles.practice}>
        <h3>Supplied source notes</h3>
        <p><strong>Note A, section 1 — interview brief:</strong> Volunteers from one student design group said a shared task log helped them see pending actions. The brief records their accounts without inspecting the logs or measuring project outcomes. It does not discuss records of decision reasons.</p>
        <p><strong>Note B, section 2 — document analysis:</strong> An analyst compared logs from one class. Some entries recorded the reason for a design change; others listed only the action. The analysis did not interview team members, measure whether they noticed updates, or compare project outcomes.</p>
        <p><strong>Note C, section 3 — design proposal:</strong> A proposal recommends alerts to draw members&apos; attention to new log entries. It supplies no user testing and does not discuss whether entries explain decision reasons.</p>
      </div>
      <p>These notes have different purposes and evidence. A volunteer&apos;s reported experience, a document feature, and a recommendation are not interchangeable results. Keep that distinction in the matrix.</p>

      <div className={`${styles.tableWrap} ${styles.scrollTable}`} role="region" aria-label="Literature review matrix; scroll horizontally on small screens" tabIndex={0}>
        <table>
          <caption>Original practice matrix: source rows compared against common questions</caption>
          <thead><tr><th scope="col">Source and evidence</th><th scope="col">Noticing work or updates</th><th scope="col">Understanding decision reasons</th><th scope="col">Important limit</th></tr></thead>
          <tbody>
            <tr><th scope="row">A: interview accounts (§1)</th><td>Volunteers reported seeing pending actions.</td><td>Not addressed.</td><td>One group; no log inspection or outcome measure.</td></tr>
            <tr><th scope="row">B: document analysis (§2)</th><td>Whether members noticed updates was not measured.</td><td>Some entries recorded reasons; others listed actions only.</td><td>One class; no member interviews or outcome comparison.</td></tr>
            <tr><th scope="row">C: design proposal (§3)</th><td>Recommends alerts for new entries.</td><td>Not addressed.</td><td>No user testing; an intended function is not a finding.</td></tr>
          </tbody>
        </table>
      </div>
      <p>&quot;Not addressed&quot; means the supplied source does not discuss that question. It does not mean the feature is ineffective or that no research exists elsewhere. If you have not checked the relevant part of a real source yet, label the cell &quot;not checked&quot; instead.</p>
      <LiteratureReviewMatrixFigure />
    </section>

    <section aria-labelledby="matrix-relationships">
      <h2 id="matrix-relationships">Read a column across sources before naming a pattern</h2>
      <p>In the noticing column, Note A offers reported experience and Note C offers a proposed design. Both concern awareness of work, but C does not independently confirm A&apos;s account. In the reasons column, B identifies differences in what entries contain. Neither A nor C addresses that feature.</p>
      <p>A weak reading would be: &quot;All three sources prove that logs improve project performance.&quot; None measures that outcome. Counting rows with positive-sounding words cannot establish agreement about a result the sources did not investigate.</p>
      <p>A more defensible relationship is that visibility of an action and explanation of its reason are different questions. Your review can organize a discussion around that distinction while preserving the evidence behind each contribution.</p>
      <p>For real material, check that apparently similar terms mean the same thing. Two studies may both use &quot;engagement&quot; while measuring different behavior. Record the definition or measure rather than merging the findings under a convenient heading. The <Link href={SOURCE_EVALUATION_POST.path}>source evaluation example</Link> shows how to match evidence to the claim you want to make.</p>
    </section>

    <section aria-labelledby="matrix-paragraph">
      <h2 id="matrix-paragraph">Turn the relationship into a paragraph plan</h2>
      <p><a href="https://owl.purdue.edu/owl/research_and_citation/conducting_research/writing_a_literature_review.html">Purdue OWL&apos;s literature review guidance</a> explains that reviews synthesize sources and may organize them thematically or by method. Use the matrix to select a relationship to discuss, then return to the originals to draft and cite it accurately.</p>
      <p>For this exercise, a plan could be: introduce the distinction between noticing entries and explaining decisions; compare A&apos;s account with C&apos;s proposed alerts; use B to examine the information entries contain; finish by identifying the unmeasured project outcomes.</p>
      <h3>A paragraph developed from the matrix</h3>
      <blockquote className={styles.example}><p>The supplied notes distinguish awareness of logged work from explanation of decisions. Volunteers describe seeing pending actions in their task log (Note A, §1), while the alert proposal aims to draw attention to new entries without testing whether it does so (Note C, §3). Neither addresses whether the entries explain why a change was made. The document analysis takes up that separate question: some entries record a reason, whereas others name only an action (Note B, §2). Together, the notes identify different aspects of a log to investigate, but they do not establish that a particular design improves project outcomes.</p></blockquote>
      <p>The paragraph is organized around a distinction, rather than presenting three unrelated summaries. Its source labels are exercise pointers, not complete citations in a named style. Replace them with real references in your assignment; never cite these invented notes as research.</p>
      <p>The <Link href={SYNTHESIS_PARAGRAPH_POST.path}>synthesis paragraph example</Link> develops the writing step further. A completed matrix is still planning material: the prose must explain the relationship and why it matters for your review question.</p>
    </section>

    <section aria-labelledby="matrix-check">
      <h2 id="matrix-check">Check the table for hidden assumptions</h2>
      <ol className={styles.checklist}>
        <li><strong>Keep evidence and interpretation distinct.</strong> Label a source&apos;s reported finding separately from your proposed explanation of it.</li>
        <li><strong>Retain methods and scope.</strong> Do not turn an interview account, conceptual argument, or recommendation into an experimental result.</li>
        <li><strong>Make missing cells honest.</strong> Distinguish material not addressed by the source from material you have not checked.</li>
        <li><strong>Keep locations traceable.</strong> Record the page, section, or other useful location with each important note.</li>
        <li><strong>Revisit the question.</strong> Change columns or seek further sources when the table does not address the task you need to answer.</li>
      </ol>
      <p>A blank column can prompt another search, but it does not establish a field-wide research gap. It may reflect the limits of the sources you selected. Check the wider literature and your assignment requirements before making a larger claim.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="matrix-cta">
      <p className={styles.eyebrow}>REVIEW THE DRAFT YOU BUILD</p>
      <h2 id="matrix-cta">Check the reasoning after organizing your sources</h2>
      <p>Build and verify the matrix yourself, then add your review draft and assignment instructions to RubriCheck. Start with No rubric for general criteria, or add a course rubric you are permitted to share. Compare suggestions with your paragraph, source notes, and actual readings.</p>
      <p>General criteria do not reproduce your instructor&apos;s marking scheme. AI feedback and estimated scores can be wrong, do not verify sources, and do not guarantee a grade. Follow your course&apos;s AI policy, remove unnecessary personal information, and upload only permitted material. See the <Link href="/legal/privacy">privacy policy</Link>.</p>
      <Link href="/workspace?start=general&amp;from=blog-literature-review-matrix#rubric-checker" className={styles.button}>Review my literature review draft &rarr;</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="matrix-sources">
      <h2 id="matrix-sources">Writing guidance and example notes</h2>
      <ul>
        <li><a href="https://guides.library.jhu.edu/lit-review/synthesize">Johns Hopkins University Libraries: Write a Literature Review — Synthesize</a>: using a matrix to compare source contributions by theme or variable.</li>
        <li><a href="https://owl.purdue.edu/owl/research_and_citation/conducting_research/writing_a_literature_review.html">Purdue OWL: Writing a Literature Review</a>: synthesis, critical evaluation, and organizational choices.</li>
      </ul>
      <p>Source bodies checked 6 December 2026. The project-log notes, matrix, diagram, and paragraph are original fictional teaching materials. The universities do not endorse RubriCheck or verify its feedback.</p>
    </section>
  </>;
}
