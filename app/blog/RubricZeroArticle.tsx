import Link from "next/link";
import { COPY_RUBRIC_TABLE_POST, RUBRIC_POINTS_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function RubricZeroArticle() {
  return <>
    <p className={styles.lead}>“0 points: No evidence” in a list of possible ratings does not mean you earned a zero. Look for the rating your instructor selected or the number in the earned points column. A recorded 0/6 means something quite different from a blank.</p>

    <section aria-labelledby="zero-example">
      <h2 id="zero-example">Why the score is 3 out of 10, not 3 out of 4</h2>
      <p>Imagine a short report on whether a campus library should stay open later. The instructor adds points from two rows and asks for a source list as a separate, unscored requirement. Here is one marked draft.</p>
      <figure className={styles.evidenceFlow}>
        <ol className={styles.evidenceFlowList}>
          <li><strong>Claim: 3/4</strong><span>The draft proposes later hours but does not say which days.</span></li>
          <li><strong>Evidence: 0/6</strong><span>The draft gives no data to support the proposal.</span></li>
          <li><strong>Points earned</strong><span>3 + 0 = 3. Keep the zero in the sum.</span></li>
          <li><strong>Points possible</strong><span>4 + 6 = 10. The evidence row still counts.</span></li>
        </ol>
        <figcaption>The score is 3 out of 10. Dropping the evidence row would turn it into 3 out of 4 and erase the very skill the draft needs to show.</figcaption>
      </figure>
      <p>The source list has no points of its own in this example. You still have to include it. If your course applies a penalty or a separate pass requirement, check that rule before calculating a final mark. For weighted rows, see <Link href={RUBRIC_POINTS_POST.path}>how points and weights differ</Link>.</p>
    </section>

    <section aria-labelledby="zero-revise">
      <h2 id="zero-revise">What if the score is blank?</h2>
      <p>Look back at the original rubric. A selection can disappear when you <Link href={COPY_RUBRIC_TABLE_POST.path}>copy a table from a PDF</Link>. If the original is also unclear, ask a specific question: “I see six points available for evidence but no selected rating. Has that row been assessed yet?” Until you know, leave the total open.</p>
      <h2>What would fix the evidence gap?</h2>
      <p>“Students want longer hours” repeats the claim. Suppose a fictional head count found 43 of 48 study seats occupied ten minutes before closing on three consecutive Tuesdays. Report the counts and their source, then propose a Tuesday trial. Crowded seats suggest demand near closing, but they do not tell you how many people would stay another hour. Explain how the trial would measure that.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="zero-cta">
      <h2 id="zero-cta">Check the revised paragraph</h2>
      <p>Paste the original criteria and scoring instructions in the rubric field, then add your revised draft separately. Compare the feedback with the evidence row. An estimate cannot resolve a missing instructor score.</p>
      <Link href="/workspace?from=blog-rubric-zero#rubric-checker" className={styles.button}>Review my draft against the rubric →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="zero-sources">
      <h2 id="zero-sources">Further reading</h2>
      <p><a href="https://www.cmu.edu/teaching/designteach/teach/rubrics.html">Carnegie Mellon University</a> explains how rubrics describe levels of performance. The <a href="https://community.instructure.com/en/instructure/kb/articles/661232-how-do-i-view-rubric-results-for-my-assignment">Canvas guide to rubric results</a> shows where to find ratings and scores, including an example with the points column removed. The library report and its scores are fictional.</p>
    </section>
  </>;
}
