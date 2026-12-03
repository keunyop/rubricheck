import styles from "../blog.module.css";

export function AnnotatedBibliographyFigure() {
  return <figure className={styles.evidenceFlow}>
    <ol className={styles.evidenceFlowList} aria-label="Build an annotation of the fictional repair-cafe report">
      <li><strong>Identify</strong><span>Record the report&apos;s author, title, date, and document type.</span></li>
      <li><strong>Summarize</strong><span>Describe intake questions from one repair event.</span></li>
      <li><strong>Evaluate</strong><span>Note inconsistent recording and missing repair outcomes.</span></li>
      <li><strong>Explain the use</strong><span>Inform intake planning, without claiming the service succeeds.</span></li>
    </ol>
    <figcaption>Identify the source, explain its relevant content, evaluate the evidence, and connect it to a specific research purpose. The report and annotation are fictional teaching materials, not findings about an actual repair service.</figcaption>
  </figure>;
}
