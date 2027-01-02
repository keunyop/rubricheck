import Link from "next/link";
import { RUBRIC_POINTS_POST, RUBRIC_SELF_ASSESSMENT_POST } from "../../src/config/blog";
import { RubricScoreCalculator } from "./_components/RubricScoreCalculator";
import styles from "./blog.module.css";

const workspace = "/workspace?from=blog-rubric-score-calculator#rubric-checker";

export function RubricCalculatorArticle() {
  return <>
    <p>Replace the example scores with your own. Choose <strong>Total points</strong> if your instructor adds the rows, or <strong>Weighted</strong> if each row has a separate percentage.</p>
    <p>Still working on a draft? <Link href={workspace}>Check it against your rubric</Link> for a free estimated score range and summary.</p>

    <RubricScoreCalculator />

    <section aria-labelledby="score-example">
      <h2 id="score-example">Why the same rubric can give you 75% or 76.92%</h2>
      <p>Imagine an essay with a clear structure but thin evidence. You give the argument 3 out of 4, the evidence 3 out of 5 and the clarity 4 out of 4. Which score belongs on your revision plan?</p>
      <p><strong>If the rows are worth points,</strong> divide the points earned by the points available. Your 10 out of 13 gives you 76.92%. The evidence row accounts for 5 of those 13 points.</p>
      <p><strong>If evidence is worth half the grade,</strong> the calculation changes. Divide each score by its maximum, multiply by that row’s percentage weight and add the contributions.</p>
      <figure className={styles.figure}>
        <ol className={styles.steps} aria-label="Three contributions to the weighted score">
          <li><span>15</span><strong>Argument</strong><p>3 ÷ 4 × 20 = 15</p></li>
          <li><span>30</span><strong>Evidence</strong><p>3 ÷ 5 × 50 = 30</p></li>
          <li><span>30</span><strong>Clarity</strong><p>4 ÷ 4 × 30 = 30</p></li>
        </ol>
        <figcaption>Weighted example with fictional scores. Together the three rows contribute 15 + 30 + 30 = 75 percentage points out of 100.</figcaption>
      </figure>
      <p>If the rows already have maximum scores of 20, 50 and 30, those points carry the weights. Use Total points to avoid counting the weights twice. <Link href={RUBRIC_POINTS_POST.path}>Check how your rubric assigns points</Link> if the headings are unclear.</p>
    </section>

    <section aria-labelledby="score-revise">
      <h2 id="score-revise">Which edit would change the score most?</h2>
      <p>In the weighted example, one extra evidence point adds 10 percentage points. One extra argument point adds 5. Look at the next evidence descriptor before spending another hour polishing sentences.</p>
      <p>Suppose the next level asks you to explain how a source supports your claim. After a quotation, name the finding that matters and explain how it changes your conclusion. Then <Link href={RUBRIC_SELF_ASSESSMENT_POST.path}>check that passage against the descriptor</Link>. Try changing Evidence from 3 to 4 above. The example rises to 85%.</p>
      <p>Use the point values in your course guide. A level called “3” might describe performance without awarding 3 points. Ask your instructor how levels map to marks if the rubric leaves that open. The calculator assumes a linear points scale and rounds only the displayed result.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="calculate-next">
      <h2 id="calculate-next">Need help scoring your draft?</h2>
      <p>Bring the full rubric and your draft to the editor. RubriCheck can estimate a range and suggest a revision. You can preview one summary without signing up. Your instructor decides the final grade.</p>
      <Link href={workspace} className={styles.button}>Check my draft with my rubric →</Link>
      <p className={styles.note}>The scores you entered here stay separate from your draft. Only upload work your course permits you to share.</p>
    </aside>
    <section className={styles.sources} aria-labelledby="score-guidance">
      <h2 id="score-guidance">More on scoring</h2>
      <p><a href="https://facultydae.waubonsee.edu/instruction/assessment/creating-rubrics">Waubonsee Community College’s guide to creating rubrics</a> explains how weights and performance levels affect the conversion to grades. The essay example and calculator above are RubriCheck’s own.</p>
    </section>
  </>;
}
