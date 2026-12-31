import Link from "next/link";
import { EXPLAIN_EVIDENCE_POST, REVERSE_OUTLINE_POST } from "../../src/config/blog";
import { paragraphRubric } from "../../src/config/practiceRubrics";
import styles from "./blog.module.css";

export function ParagraphRubricArticle() {
  return <>
    <p className={styles.lead}>Your essay is twelve pages long, but the part you’re worried about is four sentences. Can you check just that paragraph? Yes, if you use criteria a reader can judge from those four sentences. Here’s a four-point practice rubric you can copy, plus a paragraph to score before you try your own.</p>

    <section aria-labelledby="paragraph-rubric">
      <h2 id="paragraph-rubric">A four-point rubric for one body paragraph</h2>
      <p>Pick a paragraph where you use evidence to make a point. If the first sentence starts with “This change,” try naming the change in your practice copy so a reader can follow it on its own. Keep the full draft open for the final edit.</p>
      <blockquote className={styles.example}>
        <p id="paragraph-rubric-text" style={{ whiteSpace: "pre-line" }}>{paragraphRubric}</p>
      </blockquote>
      <p>The two reasoning points make it possible to distinguish spotting a detail from explaining why it matters. These are practice weights. Keep your instructor’s rubric intact for the full assignment.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="paragraph-cta">
      <h2 id="paragraph-cta">Try it on your paragraph</h2>
      <p>Open an empty workspace with the practice rubric above and paste your paragraph under <strong>Assignment</strong>. Before you run the check, underline the sentence you think earns the second reasoning point.</p>
      <p className={styles.note}>If RubriCheck restores a draft or result, you’ll see your existing work instead. You can copy the five rubric lines above for later. Opening the workspace won’t submit anything.</p>
      <Link data-practice="paragraph" href="/workspace?start=practice-paragraph&amp;from=blog-paragraph-rubric#rubric-checker" className={styles.button}>Use this practice rubric →</Link>
    </aside>

    <section aria-labelledby="paragraph-example">
      <h2 id="paragraph-example">How would you score this paragraph?</h2>
      <p>Imagine a museum has rewritten a label beside an old factory gate. The assignment asks how the new wording changes the story visitors hear. Here’s a student’s first draft.</p>
      <blockquote className={styles.example}><p>The new label holds the mill owner responsible for closing the gate. The old label read, “The gate was locked at six.” The new label reads, “At six the mill owner locked the gate.” The change makes responsibility much clearer.</p></blockquote>
      <p>Cover the last sentence. What did you lose? The first sentence already told you who the writer holds responsible. The last sentence gives you the same judgment again.</p>
      <figure className={styles.evidenceFlow}>
        <ol className={styles.evidenceFlowList}>
          <li><strong>Claim · 1/1</strong><span>The writer takes a position on who bears responsibility.</span></li>
          <li><strong>Evidence · 1/1</strong><span>We can compare both labels word for word.</span></li>
          <li><strong>Reasoning · 0/2</strong><span>We still need to find the words doing the work and explain their effect.</span></li>
          <li><strong>Total · 2/4</strong><span>Keep the opening and both quotations. Replace the ending.</span></li>
        </ol>
        <figcaption>My practice score gives credit for quoting the labels. To earn the reasoning points, the writer needs to show what a visitor can learn from the change in wording.</figcaption>
      </figure>
      <p>You might give the writer one reasoning point for naming the mill owner in the opening. Try settling that disagreement by asking which exact words the writer singled out for discussion. Here’s one way to earn that point explicitly.</p>
      <blockquote className={styles.example}><p>The new label puts “the mill owner” in front of the verb “locked.”</p></blockquote>
      <p>That observation would bring my score to 3/4. Now finish the thought. What question can a visitor answer after reading the second label?</p>
      <blockquote className={styles.example}><p>The new label puts “the mill owner” in front of the verb “locked.” <strong>A visitor reading the old label could picture a guard turning the key. The new wording tells visitors that the owner did it personally.</strong></p></blockquote>
      <p>I’d give the revised paragraph 4/4. The reader can now see how one phrase rules out another plausible reading. The label still leaves us guessing about the owner’s motive. To argue that the owner wanted to keep workers inside, you’d need more evidence.</p>
    </section>

    <section aria-labelledby="paragraph-feedback">
      <h2 id="paragraph-feedback">What if the feedback disagrees with your score?</h2>
      <p>Compare the passage the feedback discusses with the sentence you underlined. If the feedback credits a quotation as analysis, try covering the quotation. Can you still find your own words <Link href={EXPLAIN_EVIDENCE_POST.path}>explaining the evidence</Link>? If a comment asks for a conclusion to the entire essay, set it aside until you read the whole draft.</p>
      <p>Put the revised paragraph back between its neighbors. Read the end of the previous paragraph and the start of the next one. Remove any context you added just for the exercise if it now sounds repetitive. A <Link href={REVERSE_OUTLINE_POST.path}>reverse outline</Link> can help you check how the paragraphs fit together.</p>
      <p>A 2/4 on this exercise gives you a sentence to work on. It tells you nothing about the percentage you’ll earn for the whole paper.</p>
    </section>

    <section className={styles.sources} aria-labelledby="paragraph-sources">
      <h2 id="paragraph-sources">Further reading</h2>
      <p>The <a href="https://writingcenter.fas.harvard.edu/anatomy-body-paragraph">Harvard College Writing Center’s guide to body paragraphs</a> shows how a writer uses evidence and analysis to develop a point. The museum labels, draft, practice rubric and scores here were created for this exercise.</p>
    </section>
  </>;
}
