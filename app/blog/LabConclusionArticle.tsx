import Link from "next/link";
import { LAB_DISCUSSION_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

const conclusionRubric = `Criterion | Max points | Description
Answer | 1 | State whether the results support the specific prediction.
Evidence | 1 | Compare the measured result with the target using the correct units.
Scope | 1 | Explain what one limitation leaves uncertain.
Total | 3 |`;

export function LabConclusionArticle() {
  return <>
    <p className={styles.lead}>To turn a lab report discussion into a short conclusion, go back to the question you tested. <strong>Answer it, give the comparison that supports your answer and say how far the finding applies.</strong> If you predicted a change of a particular size, even a result in the right direction can fall short.</p>

    <section aria-labelledby="lab-conclusion-example">
      <h2 id="lab-conclusion-example">Did a felt mat cut the stopping distance in half?</h2>
      <p>In this fictional lab, a student released a toy car from the same point on a ramp. They measured how far it rolled from the bottom of the ramp before stopping. They predicted that covering the wooden track with felt would reduce the mean stopping distance by at least half.</p>
      <p>Here’s a three-sentence conclusion for that report.</p>
      <blockquote className={styles.example}>
        <p>The car rolled a shorter distance on felt, but the results did not support the predicted reduction of at least 50%. The mean stopping distance fell from 84 cm on bare wood to 50 cm on felt, still 8 cm beyond the 42 cm target. We tested one car, so whether other cars would show a similar reduction remains uncertain.</p>
      </blockquote>
      <p>Why keep the third number, 42 cm? Try reading the paragraph with just the two means. You can see which surface gave the shorter distance. To judge the prediction, you still have to work out how short the distance needed to be.</p>
      <figure className={styles.evidenceFlow}>
        <ol className={styles.evidenceFlowList}>
          <li><strong>Bare wood</strong><span>82, 84 and 86 cm<br />Mean of 84 cm</span></li>
          <li><strong>Target</strong><span>84 ÷ 2 = 42 cm<br />42 cm or less would meet the prediction.</span></li>
          <li><strong>Felt</strong><span>48, 50 and 52 cm<br />Mean of 50 cm</span></li>
          <li><strong>Verdict</strong><span>50 − 42 = 8 cm<br />The car rolled 8 cm too far on average.</span></li>
        </ol>
        <figcaption>The six invented measurements belong in the results. The conclusion keeps the two means and the target so the reader can check the answer.</figcaption>
      </figure>
    </section>

    <section aria-labelledby="lab-conclusion-edit">
      <h2 id="lab-conclusion-edit">What can you cut from the discussion?</h2>
      <p>Suppose you’ve already written this passage in your <Link href={LAB_DISCUSSION_POST.path}>lab report discussion</Link>.</p>
      <blockquote className={styles.example}>
        <p>All three distances on felt were shorter than any distance on bare wood. The mean distance dropped by 34 cm. A reduction of half would have brought the mean down to 42 cm, yet even the shortest run on felt reached 48 cm. We used the same car for every run. Repeating the comparison with cars of different masses would help us check whether the pattern holds more broadly.</p>
      </blockquote>
      <ol className={styles.checklist}>
        <li><strong>Keep the comparison that answers the question.</strong> The prediction concerns the mean. You can leave the shortest run in the discussion and compare the mean on felt directly with the target.</li>
        <li><strong>Choose the difference your reader needs.</strong> The 34 cm tells you how much shorter the distance was. The 8 cm tells you how far the car missed the target. In a tight word limit, use the second figure to explain your verdict.</li>
        <li><strong>Check the rubric before cutting the follow-up.</strong> Here the task asks for a limitation. If your instructor also wants a next step, keep the proposal to test other cars and explain what it would tell you.</li>
      </ol>
      <p>If your course combines Discussion and Conclusion, you can finish the discussion with a single sentence that ties the comparison back to your aim.</p>
      <blockquote className={styles.example}><p>For this car, the mean stopping distance on felt was 50 cm, missing the target of 42 cm or less by 8 cm.</p></blockquote>
    </section>

    <section className={styles.practice} aria-labelledby="lab-conclusion-practice">
      <h2 id="lab-conclusion-practice">Change the prediction, keep the data</h2>
      <p>Imagine the original prediction had been “Felt will reduce the mean stopping distance by at least 30 cm.” Would you change the first sentence of the conclusion?</p>
      <details>
        <summary>Compare your answer</summary>
        <p>Yes. “For this car, the results supported the prediction that felt would reduce the mean stopping distance by at least 30 cm. The mean fell from 84 cm to 50 cm, a decrease of 34 cm.”</p>
        <p>The same measurements answer two different questions. In your own report, keep the prediction you made before collecting the data, even when the result surprises you.</p>
      </details>
    </section>

    <aside className={styles.cta} aria-labelledby="lab-conclusion-check">
      <h2 id="lab-conclusion-check">Check your own conclusion</h2>
      <p>Copy this three-point practice rubric for a paragraph that tests a numerical prediction. In RubriCheck, select <strong>Text</strong> under both headings. Paste the criteria under <strong>Rubric</strong> and your conclusion under <strong>Assignment</strong>.</p>
      <p id="lab-conclusion-rubric" style={{ whiteSpace: "pre-line", userSelect: "all" }}>{conclusionRubric}</p>
      <p className={styles.note}>For a course submission, follow your instructor’s rubric and rules on AI assistance. Verify each number against your own results. RubriCheck can review your writing but cannot verify the experiment.</p>
      <Link href="/workspace?from=blog-lab-conclusion#rubric-checker" className={styles.button}>Check my conclusion →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="lab-conclusion-sources">
      <h2 id="lab-conclusion-sources">University writing guides</h2>
      <p><a href="https://www.monash.edu/student-academic-success/excel-at-writing/annotated-assessment-samples/engineering/engineering-lab-report">Monash University’s engineering lab report guide</a> explains how to select key values and relate them to the aim. <a href="https://libguides.shu.ac.uk/labreports/discussion">Sheffield Hallam University’s guide to discussion and conclusion sections</a> covers interpreting findings and revisiting the hypothesis. The toy car exercise and practice rubric were written for this guide.</p>
    </section>
  </>;
}
