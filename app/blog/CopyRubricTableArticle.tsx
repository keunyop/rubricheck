import Link from "next/link";
import { RUBRIC_POINTS_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function CopyRubricTableArticle() {
  return <>
    <p className={styles.lead}>After you paste a rubric from a PDF, pick one description in the middle. Can you tell which criterion it belongs to and how many points it carries? If you need to guess, put the PDF beside your copy and trace one row at a time.</p>

    <section aria-labelledby="rubric-grid">
      <h2 id="rubric-grid">Find the row and column for one phrase</h2>
      <p>Imagine your instructor gives you this short rubric for a photo caption. The sheet says to choose one level per row and gives a maximum of four points for the assignment.</p>
      <figure className={styles.figure}>
        <div className={`${styles.tableWrap} ${styles.scrollTable}`} role="region" aria-label="Photo caption rubric, scroll horizontally to read all levels" tabIndex={0}>
          <table>
            <caption>Practice rubric for a photo caption</caption>
            <thead><tr><th scope="col">Criterion</th><th scope="col">Complete (2)</th><th scope="col">Partial (1)</th><th scope="col">Absent (0)</th></tr></thead>
            <tbody>
              <tr><th scope="row">Place</th><td>Names the exact site.</td><td>Names only the city.</td><td>Gives no location.</td></tr>
              <tr><th scope="row">Action</th><td>Identifies what the subject is doing.</td><td>Names only the subject.</td><td>Gives no subject or action.</td></tr>
            </tbody>
          </table>
        </div>
        <figcaption>Trace “Names only the city” left to Place and up to Partial (1). The phrase describes the one-point level for Place. The Action row has its own one-point description.</figcaption>
      </figure>
      <p>A paste that reads “Place Action Names the exact site Identifies what the subject is doing” has grouped the row labels together. Reading straight across that line would attach an action description to the place criterion. Keep the original open while you rebuild the associations.</p>
    </section>

    <section aria-labelledby="rubric-copy">
      <h2 id="rubric-copy">Write one complete criterion at a time</h2>
      <p>When columns disappear in a text box, repeat their labels inside each row. Here is a plain-text version of the whole practice rubric. The level wording, point values and scoring instruction survive the change of layout.</p>
      <div className={styles.example}>
        <p>Choose one level per row. Maximum for the assignment is 4 points.</p>
        <p><strong>Place</strong><br />Complete (2) — Names the exact site.<br />Partial (1) — Names only the city.<br />Absent (0) — Gives no location.</p>
        <p><strong>Action</strong><br />Complete (2) — Identifies what the subject is doing.<br />Partial (1) — Names only the subject.<br />Absent (0) — Gives no subject or action.</p>
      </div>
      <p>Check the copy in reverse. Find “Names only the subject” and trace it back to the Partial cell in the Action row of the PDF. The two similar phrases are a good test because swapping them would leave every number unchanged.</p>
    </section>

    <section aria-labelledby="rubric-missing">
      <h2 id="rubric-missing">When a cell or page is missing</h2>
      <p>Check the first and last rows against the original, including any rule below the table about choosing rows, bonuses or caps. A repeated header at the top of page two can interrupt a criterion that started on page one. Follow the description across the break before starting another row.</p>
      <p>If a cell is cut off, use a complete permitted copy of the rubric or request an accessible version from your instructor. An empty cell alone does not give you a zero-point rule. When the written total still disagrees with the criteria, keep both as printed and use the <Link href={RUBRIC_POINTS_POST.path}>rubric points and weights example</Link> to identify the question to ask.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="rubric-copy-cta">
      <h2 id="rubric-copy-cta">Review a draft with your checked rubric</h2>
      <p>In the workspace, choose <strong>Text</strong> under <strong>Rubric</strong> for a checked transcription, or <strong>File</strong> for the complete rubric. Add your draft in the separate assignment field. Share only materials your course permits and remove names or private comments. Compare the resulting feedback with the original row descriptions.</p>
      <Link href="/workspace?from=blog-copy-rubric-table#rubric-checker" className={styles.button}>Open my rubric workspace →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="rubric-source">
      <h2 id="rubric-source">About the example</h2>
      <p>The photo-caption rubric is an original practice exercise. For educators checking the source file, Adobe explains how to inspect the reading order and see whether individual table cells were recognized. <a href="https://helpx.adobe.com/acrobat/desktop/make-pdfs-accessible/fix-tags-and-reading-order/touch-reading-order-tool-pdfs.html">Adobe’s PDF reading order guide</a></p>
    </section>
  </>;
}
