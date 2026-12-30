import Link from "next/link";
import { SOURCE_EVALUATION_POST, THESIS_STATEMENT_POST } from "../../src/config/blog";
import styles from "./blog.module.css";

export function ResearchQuestionArticle() {
  return <>
    <p className={styles.lead}>To write a research question, start with something you want to find out. Name the people or cases you can study, decide what you’ll compare and check which words in the question your sources can support. One word can change the evidence you need.</p>

    <section aria-labelledby="research-question-example">
      <h2 id="research-question-example">From a broad topic to a question you can answer</h2>
      <p>You’re interested in getting home after evening classes. Your first question is “How does transportation affect college students?” You could spend the whole paper deciding whether to measure attendance, travel costs or time spent waiting for a ride.</p>
      <p>Now give yourself this fictional assignment.</p>
      <blockquote className={styles.example}><p>In 800 words, evaluate one change to Oak College’s evening shuttle service. Use the old and new timetables, the Monday course list and the walking times on the campus map. Explain one limit of your conclusion.</p></blockquote>
      <p>The last shuttle used to leave at 9:00 p.m. It now leaves at 9:20. You try a narrower question. <strong>Which students started taking the shuttle after the change?</strong></p>
      <p>Circle “started taking.” Even with perfect copies of every document in the assignment, you’d still need evidence of who boarded before and after the change. Try asking who could reach the stop in time.</p>
      <figure className={styles.evidenceFlow}>
        <ol className={styles.evidenceFlowList}>
          <li><strong>Topic</strong><span>Getting home after class</span></li>
          <li><strong>Cases</strong><span>Three Monday evening classes at Oak College</span></li>
          <li><strong>Change</strong><span>The last shuttle leaves 20 minutes later.</span></li>
          <li><strong>Test</strong><span>Add the walk to each class end time. Compare arrival with both departures.</span></li>
        </ol>
        <figcaption>The timetable gives you a deadline. The course list and map let you work out who could meet it.</figcaption>
      </figure>
      <p>Here’s the revised research question.</p>
      <blockquote className={styles.example}><p>For which Monday evening classes at Oak College did the later departure make it possible to walk to the last shuttle after class?</p></blockquote>
    </section>

    <section aria-labelledby="research-question-evidence">
      <h2 id="research-question-evidence">Try answering one part before you commit</h2>
      <p>Assume that classes end on time, students leave immediately and the map’s walking times apply. A student must reach the stop before departure. Try the design class first. Does finishing before 9:20 guarantee a ride?</p>
      <div className={styles.tableWrap}>
        <table>
          <caption>Monday evening arrivals at the shuttle stop in the fictional assignment</caption>
          <thead><tr><th scope="col">Class</th><th scope="col">End time plus walk</th></tr></thead>
          <tbody>
            <tr><th scope="row">History</th><td>8:50 + 5 minutes = 8:55. In time for either schedule.</td></tr>
            <tr><th scope="row">Music</th><td>9:05 + 10 minutes = 9:15. In time only under the new schedule.</td></tr>
            <tr><th scope="row">Design</th><td>9:10 + 15 minutes = 9:25. Too late under both schedules.</td></tr>
          </tbody>
        </table>
      </div>
      <p>History and music students can both make the 9:20 departure. Only music students gained that option. The word <em>change</em> in the assignment is the reason to keep the old timetable in your paper.</p>
      <p>You can now draft a <Link href={THESIS_STATEMENT_POST.path}>thesis statement</Link> that answers the question.</p>
      <blockquote className={styles.example}><p>Moving the last shuttle to 9:20 put it within reach of students in one of the three Monday classes. Music students gained five minutes to spare, while design students would still arrive five minutes late.</p></blockquote>
      <p>Test the limit of that claim. If packing up an instrument takes six minutes, a music student reaches the stop at 9:21. You can explain how little extra time the schedule allows even if you have no record of how long students actually spend packing up.</p>
    </section>

    <section aria-labelledby="research-question-check">
      <h2 id="research-question-check">Check your own research question</h2>
      <ol className={styles.checklist}>
        <li><strong>Underline the task verb.</strong> If the prompt asks you to evaluate a change, what will you compare it with? If it asks you to interpret a passage, which detail could support two readings?</li>
        <li><strong>Match each key phrase to a source.</strong> For “started taking,” you’d need boarding records or accounts from riders. For “could reach,” you can use times and distances. <Link href={SOURCE_EVALUATION_POST.path}>Check what your evidence can support</Link> before you settle on a verb.</li>
        <li><strong>Write two possible answers.</strong> What would have to be different in your sources for the other answer to win? If one lookup settles the entire question, ask what that fact means for a specific case.</li>
      </ol>
      <p>For a comparison paper, try filling in this sentence.</p>
      <blockquote className={styles.example}><p>How did ___ change ___ for ___ compared with ___? I can check this by comparing ___ with ___. My sources leave ___ uncertain.</p></blockquote>
    </section>

    <aside className={styles.cta} aria-labelledby="research-question-cta">
      <h2 id="research-question-cta">Does your draft answer the question?</h2>
      <p>Bring your assignment instructions and draft to RubriCheck. Read the feedback alongside your research question. Find the sentence that answers it and check each part against your original sources.</p>
      <Link href="/workspace?from=blog-research-question#rubric-checker" className={styles.button}>Check my draft →</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="research-question-sources">
      <h2 id="research-question-sources">Further reading</h2>
      <p><a href="https://writingcenter.gmu.edu/writing-resources/research-based-writing/how-to-write-a-research-question">George Mason University’s guide to research questions</a> offers examples of narrowing a topic to fit a paper. The <a href="https://writingcenter.fas.harvard.edu/asking-analytical-questions">Harvard College Writing Center’s guide to analytical questions</a> shows how to find a puzzle in your sources. Oak College, its schedules and all course details here are invented for practice.</p>
    </section>
  </>;
}
