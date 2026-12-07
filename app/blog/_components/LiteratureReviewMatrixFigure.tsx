import styles from "../blog.module.css";

export function LiteratureReviewMatrixFigure() {
  return <figure className={styles.evidenceFlow}>
    <ol className={styles.evidenceFlowList} aria-label="Move from the fictional project-log matrix to a review paragraph">
      <li><strong>Compare</strong><span>Read each theme across all three source rows.</span></li>
      <li><strong>Distinguish</strong><span>Separate reported experience, document features, and a proposal.</span></li>
      <li><strong>Interpret</strong><span>Noticing an update differs from understanding its reason.</span></li>
      <li><strong>Plan</strong><span>Build a paragraph around that distinction and its limits.</span></li>
    </ol>
    <figcaption>Compare sources on the same question, retain the kind of evidence each supplies, and use a defensible relationship to plan the prose. These are writing decisions for fictional teaching notes, not measured benefits of project logs.</figcaption>
  </figure>;
}
