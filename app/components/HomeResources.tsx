"use client";
import { useLanguage } from "./LanguageProvider";
import Link from "next/link";
import { HOME_INTERNAL_LINKS } from "../../src/config/seoPages";
import { HELP_ARTICLES } from "../../src/config/help";
import styles from "./homeResources.module.css";
import { BLOG_POSTS } from "../../src/config/blog";

const questions = HELP_ARTICLES.filter(item => item.id.startsWith("basics-") || item.id === "no-rubric");

export function HomeResources() {
  const { t, href, siteLanguage } = useLanguage();
  return <div className={styles.resources}>
    <section aria-labelledby="home-faq-title">
      <h2 id="home-faq-title">{t("Frequently asked questions")}</h2>
      {questions.map(item => <details key={item.id}>
        <summary>{t(item.question)}<span aria-hidden="true">+</span></summary>
        <p>{t(item.answer)}</p>
        {item.link && <Link href={href(item.link.href)}>{t(item.link.label)}</Link>}
        {item.question === "Is RubriCheck free to try?" && <Link href={href("/pricing")}>{t("Compare plans")}</Link>}
      </details>)}
    </section>
    <section aria-labelledby="home-guides-title">
      <h2 id="home-guides-title">{t("Guides for your next draft")}</h2>
      <nav aria-label={t("Draft review guides")} className={styles.guides}>
        {HOME_INTERNAL_LINKS.map(link => <Link key={link.href} href={href(link.href)}>
          <span>{t(link.label)}</span>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 10h12m-5-5 5 5-5 5" /></svg>
        </Link>)}
        {siteLanguage === "en" && <details className={styles.articles}>
          <summary>More writing examples ({BLOG_POSTS.length})<span aria-hidden="true">+</span></summary>
          {BLOG_POSTS.map(post => <Link key={post.path} href={post.path} prefetch={false}>{post.title}</Link>)}
        </details>}
      </nav>
    </section>
  </div>;
}
