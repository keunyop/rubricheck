import Link from "next/link";
import styles from "../blog.module.css";

export function DraftEntry({ label, children }: { label: string; children: string }) {
  return <div className={styles.draftEntry}>
    <p>{children}</p>
    <div className={styles.draftActions}>
      <Link href="/workspace?start=paste-general&from=blog-paste#rubric-checker"
        data-blog-paste="" className={styles.button}>
        {label} <span aria-hidden="true">→</span>
      </Link>
      <span>One free summary using general criteria. No sign-up needed.</span>
    </div>
  </div>;
}
