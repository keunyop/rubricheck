import Link from "next/link";
import { PARAPHRASING_POST, SOURCE_EVALUATION_POST, SYNTHESIS_PARAGRAPH_POST } from "../../src/config/blog";
import { AnnotatedBibliographyFigure } from "./_components/AnnotatedBibliographyFigure";
import styles from "./blog.module.css";

export function AnnotatedBibliographyArticle() {
  return <>
    <p className={styles.lead}>An annotated bibliography adds a short explanation to each source citation. Depending on the assignment, that explanation may summarize the source, evaluate its evidence, and say how it relates to your project. Start with the required annotation type, then write about the source you actually read.</p>
    <p>This annotated bibliography example turns a vague endorsement into a specific account of a source&apos;s content, limits, and possible use. The fictional report lets you check every claim against supplied details. Use the method with your real sources and the citation style your course requires.</p>

    <section aria-labelledby="annotation-task">
      <h2 id="annotation-task">Check what kind of annotation the task asks for</h2>
      <p><a href="https://owl.purdue.edu/owl/general_writing/common_writing_assignments/annotated_bibliographies/index.html">Purdue OWL&apos;s annotated bibliography guide</a> distinguishes summarizing a source, assessing it, and explaining its fit with a project. An assignment may require some or all of those functions. Read the instructions before treating them as a fixed formula.</p>
      <p>The <a href="https://writingcenter.unc.edu/tips-and-tools/annotated-bibliographies/">UNC Writing Center&apos;s guide</a> also distinguishes summary annotations from evaluative ones. A summary describes what a source says. An evaluation adds a reasoned judgment about its evidence or usefulness. If the prompt asks for evaluation, calling a source &quot;interesting&quot; will not supply it.</p>
      <p>Check the number and type of sources, annotation length, citation style, and any required relationship to your research question. Follow your current style guide and instructor&apos;s formatting rules. The example below teaches the content of an evaluative annotation; it is not a universal APA or MLA layout.</p>
    </section>

    <section aria-labelledby="annotation-example">
      <h2 id="annotation-example">Worked example: annotate a repair-caf&eacute; report</h2>
      <p className={styles.note}>Fictional practice exercise. The organization, report, source record, project, and annotation passages were created for this article. They are not published research, real community records, student work, or a RubriCheck evaluation.</p>
      <p><strong>Practice project:</strong> Propose clearer intake information for a community repair event. The annotation must summarize a source, evaluate its evidence, and explain what the proposal can use it for.</p>
      <div className={styles.practice}>
        <h3>Supplied report details</h3>
        <ul className={styles.bulletList}>
          <li>The Community Repair Group&apos;s organizers wrote a report after one afternoon event in 2026 to help plan the next session.</li>
          <li>Volunteers noted visitors&apos; questions about what items the event accepted and whether they needed to leave an item for later collection.</li>
          <li>The report acknowledges that volunteers did not use the intake forms consistently during busy periods.</li>
          <li>It does not track completed repairs, later item use, or costs, and it does not claim to represent all visitors.</li>
        </ul>
        <h3>Practice source record</h3>
        <p>Community Repair Group [fictional organization]. 2026. <em>Intake notes from the spring repair caf&eacute;.</em> Practice report.</p>
        <p className={styles.note}>This record identifies the invented teaching source. It is not a verified publication or a citation-style template. For your bibliography, replace it with the complete, verified citation for the source you used; do not invent a URL, publisher, or DOI.</p>
      </div>

      <h3>A weak annotation</h3>
      <blockquote className={styles.example}><p>This recent report is a reliable source about repair caf&eacute;s. It gives useful information and proves that the service works. I will use it to support expanding the event.</p></blockquote>
      <p>The annotation never identifies the information provided or explains its reliability judgment. It also claims an outcome the report did not measure. Being recent and written by the organizers does not make the report evidence that repairs succeeded or expansion is justified.</p>

      <h3>A more useful annotation</h3>
      <blockquote className={styles.example}><p>Written by the event organizers to plan a later session, this report describes visitor questions recorded during one afternoon repair caf&eacute;. The questions concern accepted items and whether visitors must leave them for collection. The organizers&apos; role gives them direct access to the event, while their planning purpose helps explain the focus on intake. However, inconsistent form use limits conclusions about how common each question was, and the report does not track repair outcomes or costs. For the proposed intake guidance, it supplies concrete questions to address before visitors arrive. It cannot establish the service&apos;s success or the resources needed for expansion; those claims would require different evidence.</p></blockquote>
      <p>The revision makes three kinds of work visible: a relevant summary, an evaluation tied to the report&apos;s method, and a precise role in the project. It acknowledges the organizers&apos; access without treating that access as proof of every possible conclusion.</p>
      <AnnotatedBibliographyFigure />
    </section>

    <section aria-labelledby="annotation-summary">
      <h2 id="annotation-summary">Summarize the part your reader needs</h2>
      <p>Identify the source&apos;s purpose, central point, and relevant evidence. You do not need to describe every section in order. Choose details that help readers understand your evaluation and the source&apos;s connection to the assignment.</p>
      <p>In the example, &quot;a report about repair caf&eacute;s&quot; is too broad. &quot;Visitor questions about accepted items and collection arrangements at one event&quot; tells readers what the source provides. That focus also makes its limits easier to explain.</p>
      <p>Preserve the source&apos;s uncertainty and scope when restating it. A list of recorded questions is not a survey establishing how every visitor felt. Use the <Link href={PARAPHRASING_POST.path}>paraphrasing example</Link> to check that your wording changes while the meaning remains accurate.</p>
    </section>

    <section aria-labelledby="annotation-evaluation">
      <h2 id="annotation-evaluation">Evaluate a source for a particular use</h2>
      <p>A useful evaluation connects a feature of the source with a consequence for your use of it. Instead of &quot;the method is limited,&quot; explain which part is limited and what conclusion that affects.</p>
      <p>For this report, inconsistent recording means you cannot confidently rank questions by frequency. Missing outcome data means you cannot use it to establish successful repairs. Neither limitation makes the recorded questions irrelevant to planning an intake guide.</p>
      <p>Avoid treating &quot;reliable&quot; as a permanent label attached to an entire document. A source can help establish an organization&apos;s reported concerns while leaving an outcome unmeasured. The <Link href={SOURCE_EVALUATION_POST.path}>source evaluation example</Link> develops that decision before you compress it into an annotation.</p>
      <p>For real sources, inspect authorship, methods, relevant expertise, perspective, and the original evidence. Do not invent qualifications from a professional-looking website or describe a paper as peer reviewed without checking. If you could read only an abstract, do not present the annotation as a full-text evaluation.</p>
    </section>

    <section aria-labelledby="annotation-relevance">
      <h2 id="annotation-relevance">Explain how the source fits your project</h2>
      <p>Finish the thought &quot;I will use this source to...&quot; with a specific job: establish background, define a concept, document a position, provide evidence for a limited claim, or identify a question that still needs research. Use first person only if your assignment permits it.</p>
      <p>&quot;It supports my essay&quot; gives little information. In the worked annotation, the report helps identify questions for an intake guide. It cannot justify expansion. Naming that boundary helps you keep the project&apos;s recommendation within its evidence.</p>
      <p>If the task asks you to compare sources, explain a genuine relationship after reading both. Shared subject matter alone does not show agreement. When you later write the essay, use the <Link href={SYNTHESIS_PARAGRAPH_POST.path}>synthesis paragraph example</Link> to connect evidence around an argument rather than pasting annotations together.</p>
    </section>

    <section className={styles.practice} aria-labelledby="annotation-checklist">
      <h2 id="annotation-checklist">Check each entry before submitting</h2>
      <ol className={styles.checklist}>
        <li><strong>Verify the citation.</strong> Can readers locate the actual source from accurate publication details?</li>
        <li><strong>Match the task.</strong> Does the entry supply summary, evaluation, or project relevance as requested?</li>
        <li><strong>Check the account.</strong> Are the source&apos;s purpose, evidence, scope, and limits represented accurately?</li>
        <li><strong>Make the judgment specific.</strong> Does each evaluation explain a consequence for your intended use?</li>
        <li><strong>Follow the format.</strong> Check the assigned length, source requirements, citation style, and ordering.</li>
      </ol>
      <p>Use these questions on every entry. A well-written annotation cannot compensate for a fabricated citation or a source you have not inspected.</p>
    </section>

    <aside className={styles.cta} aria-labelledby="annotation-cta">
      <p className={styles.eyebrow}>REVIEW YOUR ANNOTATIONS</p>
      <h2 id="annotation-cta">Compare your draft with the assignment criteria</h2>
      <p>After checking sources and citations yourself, add your draft and assignment instructions to RubriCheck. Start with No rubric for general criteria, or add a course rubric you may share. Inspect feedback against the annotation and your original sources.</p>
      <p>General criteria do not reproduce your instructor&apos;s marking scheme. AI feedback and estimated scores can be wrong, do not verify sources or citation details, and do not guarantee a grade. Follow your course&apos;s AI policy, remove unnecessary personal information, and share only permitted material. See the <Link href="/legal/privacy">privacy policy</Link>.</p>
      <Link href="/workspace?start=general&amp;from=blog-annotated-bibliography#rubric-checker" className={styles.button}>Review my annotated bibliography &rarr;</Link>
    </aside>

    <section className={styles.sources} aria-labelledby="annotation-sources">
      <h2 id="annotation-sources">Writing guidance and example notes</h2>
      <ul>
        <li><a href="https://owl.purdue.edu/owl/general_writing/common_writing_assignments/annotated_bibliographies/index.html">Purdue OWL: Annotated Bibliographies</a>: summary, assessment, project relevance, and assignment-specific requirements.</li>
        <li><a href="https://writingcenter.unc.edu/tips-and-tools/annotated-bibliographies/">UNC Writing Center: Annotated Bibliographies</a>: distinctions between descriptive and evaluative annotations.</li>
      </ul>
      <p>Source bodies checked 3 December 2026. The repair-event report, diagram, and annotations are original fictional teaching materials. The universities do not endorse RubriCheck or verify its feedback.</p>
    </section>
  </>;
}
