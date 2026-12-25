import Link from "next/link";
import { COMPARE_DRAFTS_POST, SINGLE_POINT_RUBRIC_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function RubricLevelsArticle() {
  return <>
    <p className={styles.lead}>“Meets expectations” means your work shows the skill the rubric asks for. “Exceeds expectations” means it also shows the extra quality described in the higher level. Read both descriptions in the same row and underline the words that change. What would a reader need to see in your draft to underline those same words there?</p>

    <section aria-labelledby="levels-example">
      <h2 id="levels-example">Two levels for one recommendation</h2>
      <p>Imagine your campus poetry club is holding an open mic. Your assignment is to recommend the venue that will raise the most money for the club. The student lounge seats 40 and costs $120 to rent. The theater seats 60 and costs $180. Tickets are $5 each, and the club expects 35 buyers. Assume rent is the only expense.</p>
      <p>Here are two descriptions from the fictional rubric’s “Justification” row.</p>
      <ul className={styles.bulletList}>
        <li><strong>Meets expectations.</strong> Compare both options using the expected ticket sales and justify a choice.</li>
        <li><strong>Exceeds expectations.</strong> Compare both options using the expected ticket sales, justify a choice and <strong>show when the other option would raise more money</strong>.</li>
      </ul>
      <p>Your first draft makes a sound recommendation.</p>
      <blockquote className={styles.example}><p>Book the lounge. Selling 35 tickets brings in $175. After rent, the club would keep $55 in the lounge and lose $5 in the theater.</p></blockquote>
      <p>That answers the first description. Now try adding “The theater has 20 more seats.” It’s accurate, but a reader still has to work out how many of those seats the club needs to sell to justify the higher rent.</p>
    </section>

    <section aria-labelledby="levels-revision">
      <h2 id="levels-revision">Find the point where the answer changes</h2>
      <figure className={styles.evidenceFlow}>
        <ol className={styles.evidenceFlowList}>
          <li><strong>40 buyers</strong><span>The lounge sells out. The club keeps $200 − $120 = $80.</span></li>
          <li><strong>41 buyers</strong><span>The theater can sell one more ticket. It still leaves just $25 after rent.</span></li>
          <li><strong>52 buyers</strong><span>The theater brings in $260. After rent, both options leave $80.</span></li>
          <li><strong>53 buyers</strong><span>The theater leaves $85. The lounge still tops out at $80.</span></li>
        </ol>
        <figcaption>The theater costs $60 more. Twelve extra tickets cover that difference. The thirteenth puts the theater ahead.</figcaption>
      </figure>
      <p>Keep the original calculation and add the condition that would change your advice. Here is the revised recommendation.</p>
      <blockquote className={styles.example}><p>Book the lounge. Selling 35 tickets brings in $175. After rent, the club would keep $55 in the lounge and lose $5 in the theater. <strong>I’d switch to the theater if we expected at least 53 buyers. At 52 sales the theater would match the $80 we could raise in a full lounge. The next ticket would put us $5 ahead.</strong></p></blockquote>
      <p>Why keep the sentence about 52 sales? It lets the reader check the word “more” in the rubric. A tie would be one ticket too early.</p>
    </section>

    <section aria-labelledby="levels-check">
      <h2 id="levels-check">Try the same check on your draft</h2>
      <blockquote className={styles.example}><p>My draft already shows ___ in paragraph ___. The next level asks me to ___. A reader can check that change in the sentence “___.”</p></blockquote>
      <p>Read the sentence you picked in context. If you cut the original evidence to make room for the edit, can the reader still follow your first claim? <Link href={COMPARE_DRAFTS_POST.path}>Compare both drafts with the same rubric</Link> to check what survived.</p>
      <p>If the only difference is “good” versus “excellent,” ask your instructor for a specific example. For this assignment, you might ask, “Would an example of a sold-out night be enough, or should I find the first ticket sale that changes my recommendation?” If your sheet lists just one standard, use the <Link href={SINGLE_POINT_RUBRIC_POST.path}>single-point rubric example</Link>. Check your course grading guide before converting any label to a letter grade.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="levels-cta">
      <h2 id="levels-cta">Check the row you revised</h2>
      <p>Bring your course rubric and revised draft into RubriCheck. Read the feedback for the row you chose, then find the passage that supports it. Your instructor decides how the rubric applies to your work.</p>
      <Link href="/workspace?from=blog-rubric-levels#rubric-checker" className={styles.button}>Check my draft against my rubric →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="levels-sources">
      <h2 id="levels-sources">Further reading</h2>
      <p><a href="https://teaching.berkeley.edu/teaching-strategies/assessing-learning/assessment-rubrics">UC Berkeley’s guide to assessment rubrics</a> explains how criteria distinguish levels of performance. <a href="https://www.cmu.edu/teaching/designteach/teach/rubrics.html">Carnegie Mellon’s rubric guide</a> includes examples from several subjects. The poetry club, prices, rubric row and drafts here are fictional.</p>
    </section>
  </>;
}
