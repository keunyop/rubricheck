import Link from "next/link";
import { ANALYTIC_HOLISTIC_POST, RUBRIC_SELF_ASSESSMENT_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function SinglePointRubricArticle() {
  return <>
    <p className={styles.lead}>A single-point rubric describes one target level for each criterion. Keep those descriptions fixed while you read the draft. Use the surrounding columns to record evidence of what is working and what still needs revision.</p>

    <section aria-labelledby="single-point-example">
      <h2 id="single-point-example">A single-point rubric for an instruction sheet</h2>
      <p>Imagine you wrote a short guide that helps a first-time reader join a campus workshop. Your draft says, “Open the events calendar, find the repair workshop, and register.” A peer follows the draft as written and records these observations.</p>
      <figure className={styles.figure}>
        <div className={`${styles.tableWrap} ${styles.scrollTable}`} role="region" aria-label="Single-point rubric example, scroll horizontally for all columns" tabIndex={0}>
          <table>
            <caption>Peer review of a campus workshop guide</caption>
            <thead>
              <tr><th scope="col">Needs work</th><th scope="col">Target standard</th><th scope="col">Evidence of strength</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>The reader has to guess which listing to choose when two workshops have similar titles.</td>
                <th scope="row"><strong>Find the event.</strong> Give the exact listing name and an identifying detail.</th>
                <td>The draft names the events calendar as the starting point.</td>
              </tr>
              <tr>
                <td>The draft ends at registration. The reader cannot tell whether it went through.</td>
                <th scope="row"><strong>Confirm the booking.</strong> Describe a sign that registration succeeded.</th>
                <td>The sequence puts registration after finding the listing.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <figcaption>The center column states the expectations. The other columns record observations about this particular draft.</figcaption>
      </figure>
    </section>

    <section aria-labelledby="single-point-revise">
      <h2 id="single-point-revise">Turn an observation into a testable revision</h2>
      <p>Start with the first place the reader got stuck. In this fictional guide, replace “find the repair workshop” with “Select <em>Bike Repair Basics</em>, the listing for Thursday at 4 p.m.” After checking what a successful booking looks like, add “Check that the event appears under <em>My registrations</em>.”</p>
      <p>Ask a second reader to follow the revised guide without help. If they choose the right listing and identify the confirmation, record what they saw. Use the same method for a <Link href={RUBRIC_SELF_ASSESSMENT_POST.path}>rubric self-assessment</Link> by pointing to the exact sentence that now meets the target.</p>
      <p>If your instructor supplies weights or a separate marking rule, keep those with the rubric. The feedback columns themselves do not specify a score. For more detail on when to score rows or make one overall judgment, see the <Link href={ANALYTIC_HOLISTIC_POST.path}>analytic and holistic rubric examples</Link>.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="single-point-cta">
      <h2 id="single-point-cta">Review a draft against your criteria</h2>
      <p>In the workspace, paste the target descriptions and any scoring instructions in the rubric field. Add your draft separately. Compare each suggestion with the original rubric before choosing your next edit.</p>
      <Link href="/workspace?from=blog-single-point-rubric#rubric-checker" className={styles.button}>Open my rubric workspace →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="single-point-source">
      <h2 id="single-point-source">Further reading</h2>
      <p>The instruction sheet and comments were created for this guide. See the <a href="https://cetl.uconn.edu/designing-a-rubric/">University of Connecticut guide to rubric design</a> for single-point rubrics and other formats.</p>
    </section>
  </>;
}
