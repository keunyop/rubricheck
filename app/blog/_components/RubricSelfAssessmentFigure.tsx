import styles from "../blog.module.css";

export function RubricSelfAssessmentFigure() {
  return <figure className={styles.evidenceFlow}>
    <ol className={styles.evidenceFlowList} aria-label="Build a self-assessment of the fictional glossary recommendation">
      <li><strong>Criterion</strong><span>Compare the options, justify a choice, and discuss a trade-off.</span></li>
      <li><strong>Evidence</strong><span>The draft names both structures and chooses thematic grouping.</span></li>
      <li><strong>Gap</strong><span>It does not justify grouping or explain its navigation trade-off.</span></li>
      <li><strong>Judgment</strong><span>Describe partial progress and identify the passage to revise.</span></li>
    </ol>
    <figcaption>Use the fictional glossary draft to practice four steps: read the criterion, locate evidence, identify a gap, and make a qualified judgment.</figcaption>
  </figure>;
}
