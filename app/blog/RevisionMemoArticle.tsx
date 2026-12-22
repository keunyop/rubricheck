import Link from "next/link";
import { COMPARE_DRAFTS_POST, RUBRIC_FEEDBACK_REVISION_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function RevisionMemoArticle() {
  return <>
    <p className={styles.lead}>A revision memo is a short note to your instructor explaining what you changed in a draft and why. Start with one decision a reader can check. “I improved my analysis” leaves the reader hunting. “In paragraph two, I changed my reading of the last line after a classmate asked who could hear the apology” gives them a place to look and a reason to look there.</p>

    <section aria-labelledby="memo-drafts">
      <h2 id="memo-drafts">Find a change worth explaining</h2>
      <p>Suppose your assignment asks you to interpret the ending of a short story. The rubric rewards a claim supported by close attention to specific words. Here are the last two sentences of a fictional story written for this exercise.</p>
      <blockquote className={styles.example}><p>“I’m sorry,” Mara said when the train was already out of sight. She folded the second ticket into a smaller and smaller square.</p></blockquote>
      <p>Your first draft says, “Mara finally apologizes to her sister, so the two can move on.” A peer asks, “Isn’t her sister on the train?” You go back to the ending and notice the timing of the apology.</p>
      <figure className={styles.evidenceFlow}>
        <ol className={styles.evidenceFlowList}>
          <li><strong>First reading</strong><span>The apology repairs the relationship.</span></li>
          <li><strong>Reader’s question</strong><span>Who hears Mara say it?</span></li>
          <li><strong>Textual clue</strong><span>“Already” puts the train out of sight before Mara speaks.</span></li>
          <li><strong>Revised reading</strong><span>Mara can finally say the words. Her sister’s response remains unknown.</span></li>
        </ol>
        <figcaption>One word changes how far the claim can go. The memo can now explain why the writer reconsidered the ending.</figcaption>
      </figure>
      <p>Here is the revised passage in paragraph two.</p>
      <blockquote className={styles.example}><p>Mara waits until the train is “already out of sight” to apologize. The word “already” makes the apology feel late. By the time Mara finds the words, her sister has left, and the story ends before we learn whether she will ever hear them.</p></blockquote>
    </section>

    <section aria-labelledby="memo-example">
      <h2 id="memo-example">Revision memo example for the revised essay</h2>
      <p>Imagine the instructor asks for one substantial revision, a response to peer feedback and a question for the next conference. Adapt the length and format to your own instructions.</p>
      <blockquote className={styles.example}>
        <p>Dear Professor Chen,</p>
        <p>In paragraph two, I cut my claim that the sisters had made up. During peer review, Sam asked whether Mara’s sister was still there to hear the apology. I had read the dialogue on its own and skipped over the phrase that follows it.</p>
        <p>I now quote “already out of sight” and explain how the timing leaves the sisters’ relationship unresolved. This change addresses the close reading criterion because the reader can see which word led me to narrow my claim.</p>
        <p>Sam also suggested that I call the second ticket a sign of forgiveness. I kept the ticket in my conclusion as a reminder of the trip the sisters had planned together. Only Mara handles it, so I’m hesitant to use it as evidence of what her sister feels.</p>
        <p>For our conference, could we look at whether my opening sentence still promises a reconciliation?</p>
        <p>Alex</p>
      </blockquote>
      <p>The second suggestion gets a different response from the first. Alex explains what the ticket can tell us and where the evidence runs out. If you set aside a suggestion, give your reader the same chance to follow your reasoning.</p>
    </section>

    <section aria-labelledby="memo-template">
      <h2 id="memo-template">A revision memo template you can adapt</h2>
      <blockquote className={styles.example}><p>In [section or paragraph], I originally wrote [old wording or idea]. When [reader] asked [question], I checked [source, passage or rubric criterion]. I changed [specific detail] to [new wording or idea]. Now the reader can [explain what the change makes clearer]. I would still like feedback on [one open question].</p></blockquote>
      <p>If you still need to make the edit, start with a <Link href={RUBRIC_FEEDBACK_REVISION_POST.path}>revision plan</Link>. Once you have both versions, <Link href={COMPARE_DRAFTS_POST.path}>compare the drafts against the same rubric</Link>. Check the paragraph numbers in your final file before sending the memo. A new introduction can move every reference by one.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="memo-cta">
      <h2 id="memo-cta">Check the passage you plan to mention</h2>
      <p>Enter your course rubric and revised essay in the workspace. Find the feedback for the criterion you discuss in your memo. Can you point to the words in your essay that support your explanation?</p>
      <Link href="/workspace?from=blog-revision-memo#rubric-checker" className={styles.button}>Review my revised draft →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="memo-sources">
      <h2 id="memo-sources">Further reading</h2>
      <p>The <a href="https://wac.umn.edu/tww-program/teaching-writing-blog/creating-revision-plans-and-revision-memos-moving-feedback">University of Minnesota’s guide to revision memos</a> explains how to document changes after rewriting. <a href="https://teachingwriting.stanford.edu/teaching/teaching-writing-major/writing-assessment/self-assessment">Stanford’s guide to self-assessment</a> includes sample prompts for reflecting on feedback and writing decisions. The story, drafts, peer comments and memo here are fictional.</p>
    </section>
  </>;
}
