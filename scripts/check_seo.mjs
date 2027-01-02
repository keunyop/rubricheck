import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

// Run after npm run build. Starts and stops an isolated local production server;
// does not submit forms, call evaluation/checkout, or change production state.
const socket = createServer();
socket.listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const base = "http://127.0.0.1:" + port;
let serverOutput = "";
const server = spawn(process.execPath, [
  "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port),
], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
server.stdout.on("data", (chunk) => { serverOutput += chunk; });
server.stderr.on("data", (chunk) => { serverOutput += chunk; });
let serverError;
server.on("error", (error) => { serverError = error; });

const attributes = (tag) => Object.fromEntries(
  [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((match) => [match[1].toLowerCase(), match[2].replaceAll("&amp;", "&")]),
);
const tags = (html, tag) => [...html.matchAll(new RegExp("<" + tag + "\\b[^>]*>", "g"))].map((match) => attributes(match[0]));
const meta = (html, name) => tags(html, "meta").find((tag) => tag.name === name || tag.property === name)?.content;
const canonical = (html) => tags(html, "link").filter((tag) => tag.rel === "canonical");
const publicOrigin = "https://rubricheck.com";
const get = (path, options = {}) => fetch(new URL(path, base), { redirect: "manual", signal: AbortSignal.timeout(15000), ...options });

try {
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (serverError) throw serverError;
    if (server.exitCode !== null) throw new Error("Local server exited: " + serverOutput);
    try {
      if ((await get("/robots.txt")).ok) { ready = true; break; }
    } catch { /* Wait for the local server to start. */ }
    await delay(250);
  }
  assert.ok(ready, "Local production server started");

  const robots = await (await get("/robots.txt")).text();
  assert.match(robots, /Sitemap: https:\/\/rubricheck\.com\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/api\//);
  assert.doesNotMatch(robots, /Disallow: \/(?:admin|billing|_next|essay|rubric)/, "noindex pages and public assets remain crawlable");

  const sitemapResponse = await get("/sitemap.xml");
  assert.equal(sitemapResponse.status, 200);
  const sitemap = await sitemapResponse.text();
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]));
  assert.equal(urls.length, 147, "Sitemap includes 16 public pages in seven languages plus 35 English blog routes");
  const calculator = "/blog/rubric-score-calculator";
  assert.ok(urls.some(url => url.pathname === calculator));
  assert.ok(urls.some(url => url.pathname === "/blog/lab-report-conclusion-example"));
  assert.ok(urls.some(url => url.pathname === "/blog/paragraph-rubric-example"));
  assert.ok(urls.some(url => url.pathname === "/blog/how-to-write-a-research-question"));
  assert.ok(urls.some(url => url.pathname === "/blog/meets-vs-exceeds-expectations-rubric"), "Rubric levels guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/revision-memo-example"), "Revision memo is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/what-does-a-zero-on-a-rubric-mean"), "Rubric zero guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/single-point-rubric-example"), "Single-point rubric guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/analytic-vs-holistic-rubric"), "Rubric comparison guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/copy-rubric-table-from-pdf"), "Rubric transcription guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/literature-review-matrix-example"), "Literature review matrix guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/annotated-bibliography-example"), "Annotated bibliography guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/rubric-self-assessment-example"), "Rubric self-assessment guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/paragraph-transition-examples"), "Paragraph transition guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/essay-conclusion-example"), "Essay conclusion guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/topic-sentence-examples"), "Topic sentence guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/source-evaluation-example"), "Source evaluation guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/synthesis-paragraph-example"), "Synthesis paragraph guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/reverse-outline-example"), "Reverse outline guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/check-rubric-points-and-weights"), "Rubric points guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/turn-rubric-feedback-into-revisions"), "Rubric feedback revision guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/discussion-board-response-example"), "Discussion response guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/counterargument-paragraph-example"), "Counterargument guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/explain-evidence-in-an-essay"), "Evidence explanation guide is in the sitemap");
  assert.ok(urls.some(url => url.pathname === "/blog/check-essay-without-rubric"), "No-rubric essay guide is in the sitemap");
  assert.equal(new Set(urls.map(String)).size, urls.length, "No duplicate sitemap URLs");
  assert.doesNotMatch(sitemap, /<loc>[^<]*\/(?:api|admin|billing)(?:\/|<)/);
  const titles = new Set();
  const descriptions = new Set();
  const pages = new Map();

  for (const url of urls) {
    const locale = /^\/(ko|ms|hi|ur|vi|zh)(\/|$)/.exec(url.pathname)?.[1] ?? "en";
    const prefix = locale === "en" ? "" : "/" + locale;
    const homePath = prefix || "/";
    assert.equal(url.origin, publicOrigin);
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
    const response = await get(url.pathname);
    assert.equal(response.status, 200, url.pathname + " must not redirect or fail");
    assert.doesNotMatch(response.headers.get("x-robots-tag") || "", /noindex/);
    const html = await response.text();
    pages.set(url.pathname, html);
    assert.ok(html.includes('<html lang="' + locale + '"'), url.pathname + " server language");
    assert.ok(html.includes('dir="' + (locale === "ur" ? "rtl" : "ltr") + '"'), url.pathname + " server direction");
    const alternates = tags(html, "link").filter(tag => tag.rel === "alternate" && tag.hreflang);
    const barePath = prefix ? url.pathname.slice(prefix.length) || "/" : url.pathname;
    const isBlog = barePath === "/blog" || barePath.startsWith("/blog/");
    if (isBlog) assert.equal(alternates.length, 0, "English-only blog must not advertise missing translations");
    const languageLocale = { en: "en", ko: "ko", ms: "ms", hi: "hi", ur: "ur", vi: "vi", zh: "zh", "ko-KR": "ko", "ms-MY": "ms", "hi-IN": "hi", "ur-PK": "ur", "vi-VN": "vi", "zh-CN": "zh", "x-default": "en" };
    for (const language of isBlog ? [] : ["en", "ko", "ms", "hi", "ur", "vi", "zh", "ko-KR", "ms-MY", "hi-IN", "ur-PK", "vi-VN", "zh-CN", "x-default"]) {
      const matches = alternates.filter(tag => tag.hreflang === language);
      assert.equal(matches.length, 1, url.pathname + " has exactly one " + language + " alternate");
      const targetLocale = languageLocale[language];
      const expectedPath = targetLocale === "en" ? barePath : "/" + targetLocale + (barePath === "/" ? "" : barePath);
      assert.equal(new URL(matches[0].href).href, publicOrigin + expectedPath, url.pathname + " has the matching " + language + " page");
      assert.ok(urls.some(item => item.href === new URL(matches[0].href).href), "Alternate is an indexable sitemap URL");
    }
    assert.equal([...html.matchAll(/<h1\b/g)].length, 1, url.pathname + " has one rendered H1");
    assert.equal(canonical(html).length, 1, url.pathname + " has one canonical");
    assert.equal(new URL(canonical(html)[0].href).href, url.href);
    assert.doesNotMatch(meta(html, "robots") || "", /noindex/);
    const title = html.match(/<title>(.*?)<\/title>/)?.[1];
    const description = meta(html, "description");
    assert.ok(title && description, url.pathname + " has title and description");
    assert.ok(!titles.has(title), "Distinct page title: " + url.pathname);
    assert.ok(!descriptions.has(description), "Distinct description: " + url.pathname);
    titles.add(title);
    descriptions.add(description);
    assert.equal(new URL(meta(html, "og:url")).href, url.href);
    assert.ok(meta(html, "og:title") && meta(html, "twitter:title"));
    assert.equal(meta(html, "og:description"), description);
    assert.equal(meta(html, "twitter:description"), description);
    assert.ok(meta(html, "og:image") && meta(html, "twitter:image"), "Complete social metadata");

    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
    const apps = schemas.filter((schema) => schema["@type"] === "SoftwareApplication");
    assert.equal(apps.length, url.pathname === homePath ? 1 : 0, "One application entity on its actual page");
    const ids = schemas.map((schema) => schema["@id"]).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, "No repeated structured-data entity definitions");
    const breadcrumb = schemas.find((schema) => schema["@type"] === "BreadcrumbList");
    if (breadcrumb) {
      assert.match(html, /<nav\b[^>]*aria-label=/, "Breadcrumbs are visible as well as marked up");
      assert.equal(breadcrumb.itemListElement.length, isBlog ? 3 : 2);
      breadcrumb.itemListElement.forEach((item, index) => assert.equal(item.position, index + 1));
      assert.equal(breadcrumb.itemListElement[0].item, publicOrigin + homePath);
      assert.equal(breadcrumb.itemListElement.at(-1).item, url.href);
      if ([
        "/blog/paragraph-transition-examples",
        "/blog/descriptive-vs-critical-analysis",
        "/blog/synthesis-paragraph-example",
        "/blog/discussion-board-response-example",
        "/blog/explain-evidence-in-an-essay",
        "/blog/reflective-writing-what-so-what-now-what",
      ].includes(barePath)) {
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?start=paste-general&from=blog-paste#rubric-checker"), barePath);
      }
      if (barePath === "/blog/literature-review-matrix-example") {
        const posting = schemas.find(item => item["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-12-06");
        assert.equal(posting?.dateModified, "2026-12-06");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="matrix-example"/);
        assert.match(html, /<figure/);
        assert.match(html, /<figcaption/);
        assert.match(html, /from=blog-literature-review-matrix/);
      } else if (barePath === "/blog/annotated-bibliography-example") {
        const posting = schemas.find(item => item["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-12-03");
        assert.equal(posting?.dateModified, "2026-12-03");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="annotation-example"/);
        assert.match(html, /<figure/);
        assert.match(html, /<figcaption/);
        assert.match(html, /from=blog-annotated-bibliography/);
      } else if (barePath === "/blog/integrating-a-quotation-example") {
        const posting = schemas.find(item => item["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-27");
        assert.equal(posting?.dateModified, "2026-11-27");
        assert.match(html, /<figure/);
        assert.match(html, /<figcaption/);
        assert.match(html, /from=blog-quotation-integration/);
      } else if (barePath === "/blog/paraphrasing-example") {
        const posting = schemas.find(item => item["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-25");
        assert.match(html, /id="paraphrase-example"/);
        assert.match(html, /<figure/);
        assert.match(html, /<figcaption/);
        assert.match(html, /from=blog-paraphrasing/);
      } else if (barePath === "/blog/thesis-statement-example") {
        const posting = schemas.find(item => item["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-24");
        assert.equal(posting?.dateModified, "2026-11-24");
        assert.match(html, /id="thesis-example"/);
        assert.match(html, /<figure/);
        assert.match(html, /<figcaption/);
        assert.match(html, /from=blog-thesis-statement/);
      } else if (barePath === "/blog/paragraph-transition-examples") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-23");
        assert.equal(posting?.dateModified, "2027-01-02");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="transition-worked-example"/);
        assert.match(html, /<figure\b/);
        assert.match(html, /<figcaption\b/);
        assert.match(html, /from=blog-paragraph-transition/);
      } else if (barePath === "/blog/essay-conclusion-example") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-22");
        assert.equal(posting?.dateModified, "2026-11-22");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="conclusion-example"/);
        assert.match(html, /<figure\b/);
        assert.match(html, /<figcaption\b/);
        assert.match(html, /from=blog-essay-conclusion/);
      } else if (barePath === "/blog/topic-sentence-examples") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-21");
        assert.equal(posting?.dateModified, "2026-11-21");
        assert.equal(posting?.url, url.href);
        assert.match(html, /<figure\b/);
        assert.match(html, /<figcaption\b/);
        assert.match(html, /from=blog-topic-sentence/);
      } else if (barePath === "/blog/source-evaluation-example") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-20");
        assert.equal(posting?.dateModified, "2026-11-20");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="source-example"/);
        assert.match(html, /<figure\b/);
        assert.match(html, /<figcaption\b/);
        assert.match(html, /from=blog-source-evaluation/);
      } else if (barePath === "/blog/synthesis-paragraph-example") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-19");
        assert.equal(posting?.url, url.href);
        assert.match(html, /<figure\b/);
        assert.match(html, /<figcaption\b/);
        assert.match(html, /from=blog-synthesis-paragraph/);
      } else if (barePath === calculator) {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2027-01-02");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="score-calculator"/);
        assert.match(html, /id="score-result"/);
        assert.match(html, /<figcaption/);
        assert.match(html, /15 \+ 30 \+ 30 = 75/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?from=blog-rubric-score-calculator#rubric-checker"));
      } else if (barePath === "/blog/check-rubric-points-and-weights") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-17", "Rubric points guide has its editorial publication date");
        assert.equal(posting?.url, url.href, "Rubric points BlogPosting points to its canonical URL");
        assert.match(html, /id="points-example"/, "Rubric points guide includes its worked example");
        assert.match(html, /<figure\b/, "Rubric points guide includes its points diagram");
        assert.match(html, /<figcaption\b/, "Rubric points diagram has a text explanation");
        assert.match(html, /fictional short report/, "Rubric points guide labels its invented exercise");
        assert.match(html, /from=blog-rubric-points/, "Rubric points guide links to the product entry");
      } else if (barePath === "/blog/turn-rubric-feedback-into-revisions") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-16", "Feedback revision guide has its editorial publication date");
        assert.equal(posting?.url, url.href, "Feedback revision BlogPosting points to its canonical URL");
        assert.match(html, /id="feedback-example"/, "Feedback revision guide includes its worked example");
        assert.match(html, /id="feedback-plan"/, "Feedback revision guide includes its reusable plan");
        assert.match(html, /<figure\b/, "Feedback revision guide includes its diagram");
        assert.match(html, /<figcaption\b/, "Feedback revision diagram has a text explanation");
        assert.match(html, /fictional classroom exercise/, "Feedback revision guide labels its invented exercise");
        assert.match(html, /from=blog-rubric-feedback-revision/, "Feedback revision guide links to the product entry");
      } else if (barePath === "/blog/check-essay-without-rubric") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-15", "No-rubric guide has its editorial publication date");
        assert.equal(posting?.url, url.href, "No-rubric BlogPosting points to its canonical URL");
        assert.match(html, /id="no-rubric-example"/, "No-rubric guide includes its worked example");
        assert.match(html, /<figure\b/, "No-rubric guide includes its review diagram");
        assert.match(html, /<figcaption\b/, "No-rubric diagram has a text explanation");
        assert.match(html, /Invented practice exercise/, "No-rubric guide labels its fictional exercise");
        assert.match(html, /from=blog-no-rubric-essay/, "No-rubric guide links to the general-criteria entry");
      } else if (barePath === "/blog/what-does-a-zero-on-a-rubric-mean") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="zero-example"/, "Rubric zero guide includes a worked example");
        assert.match(html, /<figure\b[^>]*>[\s\S]*?Evidence: 0\/6[\s\S]*?<figcaption\b[^>]*>The score is 3 out of 10\./, "The diagram explains how the zero affects the score");
        assert.match(html, /from=blog-rubric-zero/, "Rubric zero guide links to the workspace");
      } else if (barePath === "/blog/meets-vs-exceeds-expectations-rubric") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.url, url.href);
        assert.equal(posting?.datePublished, "2026-12-25");
        assert.match(html, /id="levels-example"/);
        assert.match(html, /<figure\b[\s\S]*?52 buyers[\s\S]*?53 buyers[\s\S]*?<figcaption\b/);
        assert.match(html, /id="levels-check"/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?from=blog-rubric-levels#rubric-checker"));
      } else if (barePath === "/blog/lab-report-discussion-example") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-08");
        assert.equal(posting?.dateModified, "2027-01-01");
        assert.ok(tags(html, "a").some(tag => tag.href === "/blog/lab-report-conclusion-example"));
        assert.match(html, /id="lab-rubric-text"[\s\S]*?Interpretation \| 2[\s\S]*?Total \| 4/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?start=practice-lab&from=blog-lab-discussion#rubric-checker"));
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?start=general&from=blog-lab-discussion#rubric-checker"));
      } else if (barePath === "/blog/lab-report-conclusion-example") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.url, url.href);
        assert.equal(posting?.datePublished, "2027-01-01");
        assert.match(html, /id="lab-conclusion-example"[\s\S]*?<figure\b[\s\S]*?50 − 42 = 8 cm[\s\S]*?<figcaption>/);
        assert.match(html, /id="lab-conclusion-rubric"[\s\S]*?Answer \| 1[\s\S]*?Total \| 3/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/blog/lab-report-discussion-example"));
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?from=blog-lab-conclusion#rubric-checker"));
      } else if (barePath === "/blog/paragraph-rubric-example") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.url, url.href);
        assert.equal(posting?.datePublished, "2026-12-31");
        assert.match(html, /id="paragraph-rubric-text"[\s\S]*?Criterion \| Max points \| Description[\s\S]*?Total \| 4/);
        assert.match(html, /id="paragraph-example"[\s\S]*?<figure\b[\s\S]*?Total · 2\/4[\s\S]*?<figcaption>/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?start=practice-paragraph&from=blog-paragraph-rubric#rubric-checker"));
      } else if (barePath === "/blog/how-to-write-a-research-question") {
        assert.match(html, /id="research-question-example"[\s\S]*?<figure\b[\s\S]*?Three Monday evening classes at Oak College[\s\S]*?<figcaption>/);
        assert.match(html, /id="research-question-check"/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?from=blog-research-question#rubric-checker"));
      } else if (barePath === "/blog/revision-memo-example") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.url, url.href);
        assert.equal(posting?.datePublished, "2026-12-22");
        assert.match(html, /id="memo-example"[\s\S]*?<blockquote\b[^>]*><p>Dear Professor Chen,/);
        assert.match(html, /id="memo-template"/);
        assert.match(html, /<figure\b[\s\S]*?Revised reading[\s\S]*?<figcaption\b/);
        assert.ok(tags(html, "a").some(tag => tag.href === "/workspace?from=blog-revision-memo#rubric-checker"));
      } else if (barePath === "/blog/explain-evidence-in-an-essay") {
        assert.match(html, /<figure\b/, "Evidence guide includes its explanatory diagram");
        assert.match(html, /<figcaption\b/, "Evidence diagram has a text explanation");
        assert.match(html, /id="evidence-example"/, "Evidence guide includes its worked example");
        assert.match(html, /id="evidence-checklist"/, "Evidence guide includes a reusable rubric check");
        assert.match(html, /Invented practice exercise/, "Evidence guide labels its fictional exercise");
      } else if (barePath === "/blog/counterargument-paragraph-example") {
        assert.match(html, /id="counterargument-example"/, "Counterargument guide includes its worked example");
        assert.match(html, /id="counterargument-checklist"/, "Counterargument guide includes a reusable checklist");
        assert.match(html, /Invented practice exercise/, "Counterargument guide labels its fictional exercise");
      } else if (barePath === "/blog/discussion-board-response-example") {
        assert.match(html, /id="discussion-example"/, "Discussion guide includes its worked example");
        assert.match(html, /18 of 30 respondents/, "Discussion guide includes bounded evidence");
        assert.match(html, /id="discussion-checklist"/, "Discussion guide includes a reusable checklist");
      } else if (barePath === "/blog/compare-essay-drafts-with-rubric") {
        const posting = schemas.find((schema) => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-11-10");
        assert.equal(posting?.dateModified, "2026-11-23");
        assert.match(html, /from=blog-compare-drafts/);
        assert.match(html, /id="compare-example"/, "Draft comparison includes its worked example");
        assert.match(html, /15 of the 24 respondents/, "Draft comparison includes the revised evidence");
        assert.match(html, /id="compare-log"/, "Draft comparison includes a reusable revision log");
      } else if (barePath === "/blog/quiz-generator-from-notes") {
        assert.match(html, /id="quiz-example"/, "Quiz guide includes its worked source example");
        assert.match(html, /B: the amount of water/, "Quiz explanation is present in server HTML");
        assert.match(html, /<details>/, "Answers can be expanded without JavaScript");
      } else if (barePath === "/blog/reflective-writing-what-so-what-now-what") {
        assert.match(html, /During the final review/, "Reflection guide includes its worked example in server HTML");
        assert.match(html, /schedule a group evidence check 72 hours before submission/, "Reflection action plan is present in server HTML");
        assert.match(html, /<table\b/, "Reflection guide includes an accessible rubric checklist");
      } else if (barePath === "/blog/rubric-self-assessment-example") {
        const posting = schemas.find(schema => schema["@type"] === "BlogPosting");
        assert.equal(posting?.datePublished, "2026-12-02");
        assert.equal(posting?.url, url.href);
        assert.match(html, /id="self-assessment-example"/);
        assert.match(html, /I partially meet the criterion in the recommendation paragraph/);
        assert.match(html, /<figure\b/);
        assert.match(html, /<figcaption\b/);
        assert.match(html, /from=blog-rubric-self-assessment/);
      } else {
        assert.match(html, /<table\b/, "Guide includes a rendered worked example");
      }
    }
    const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    assert.doesNotMatch(visible, /SEO entry points|search intent|close to conversion|transactional page|keyword cluster|SEO themes/);
  }

  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/meets-vs-exceeds-expectations-rubric"));
  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/revision-memo-example"));
  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/paragraph-rubric-example"));
  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/lab-report-conclusion-example"));
  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/how-to-write-a-research-question"));
  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/annotated-bibliography-example"), "Blog index links to the annotated bibliography guide");
  assert.ok(tags(pages.get("/blog"), "a").some(tag => tag.href === "/blog/literature-review-matrix-example"), "Blog index links to the literature review matrix guide");
  for (const source of ["/blog", "/ai-rubric-grader", "/rubric-checker", "/blog/check-rubric-points-and-weights", "/blog/rubric-self-assessment-example"]) {
    assert.ok(tags(pages.get(source), "a").some(tag => tag.href === calculator), source + " links to the calculator");
  }
  assert.match(meta(pages.get("/ai-rubric-grader"), "description"), /without signing up/);
  const home = pages.get("/");
  assert.match(home, /<title>AI Rubric Checker for Essays and Assignments \| RubriCheck<\/title>/);
  assert.match(home, /<h1[^>]*>Check your draft against your rubric<\/h1>/);
  assert.match(meta(home, "description"), /one free feedback summary without signing up/);
  assert.match(home, /id="sample-feedback"/);
  assert.doesNotMatch(home, /id="rubric-checker"/);
  const workspaces = new Map();
  for (const prefix of ["", "/ko", "/ms", "/hi", "/ur", "/vi", "/zh"]) {
    const path = prefix + "/workspace";
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    const html = await response.text();
    assert.match(meta(html, "robots"), /noindex/);
    assert.match(html, /id="rubric-checker"/);
    assert.equal(new URL(canonical(html)[0].href).pathname, path);
    assert.ok(!pages.has(path), "Workspace is excluded from sitemap");
    workspaces.set(path, html);
    const quizPath = prefix + "/quizzes";
    const quizResponse = await get(quizPath);
    assert.equal(quizResponse.status, 200);
    const quizHtml = await quizResponse.text();
    assert.match(meta(quizHtml, "robots"), /noindex/);
    assert.ok(!pages.has(quizPath), "Private quizzes are excluded from sitemap");
    workspaces.set(quizPath, quizHtml);
  }
  for (const path of pages.keys()) {
    const prefix = /^\/(ko|ms|hi|ur|vi|zh)(?=\/|$)/.exec(path)?.[0] ?? "";
    const barePath = path.slice(prefix.length) || "/";
    if (barePath !== "/" && !barePath.startsWith("/legal/") && barePath !== "/pricing") {
      assert.ok(tags(pages.get(prefix || "/"), "a").some((tag) => tag.href === path), "Localized homepage links to " + path);
    }
  }
  for (const [path, html] of pages) {
    for (const link of tags(html, "a")) {
      if (!link.href?.startsWith("/") || link.href.startsWith("//")) continue;
      const destination = new URL(link.href, publicOrigin);
      if (destination.pathname.startsWith("/billing/")) continue;
      assert.ok(pages.has(destination.pathname) || workspaces.has(destination.pathname), path + " links to a known public page: " + link.href);
      if (destination.hash === "#rubric-checker") assert.match(workspaces.get(destination.pathname), /id="rubric-checker"/);
    }
  }
  const parameterHtml = await (await get("/essay-rubric-checker?utm_source=seo-test")).text();
  assert.equal(canonical(parameterHtml)[0].href, publicOrigin + "/essay-rubric-checker");

  const ogImageUrl = new URL(meta(home, "og:image"));
  assert.equal(ogImageUrl.origin, publicOrigin, "OG image uses the canonical domain");
  const imageResponse = await get(ogImageUrl.pathname + ogImageUrl.search);
  assert.equal(imageResponse.status, 200);
  assert.match(imageResponse.headers.get("content-type"), /image\/png/);
  const png = Buffer.from(await imageResponse.arrayBuffer());
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);

  for (const path of ["/billing/manage", "/billing/cancel"]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    assert.match(meta(await response.text(), "robots"), /noindex/);
  }
  for (const path of ["/admin", "/admin/abuse", "/api/__seo_probe__"]) {
    const response = await get(path);
    assert.match(response.headers.get("x-robots-tag"), /noindex/, path + " has an HTTP indexing exclusion");
  }

  for (const headers of [
    { "x-forwarded-host": "www.rubricheck.com", "x-forwarded-proto": "https" },
    { "x-forwarded-host": "rubricheck.com", "x-forwarded-proto": "http" },
  ]) {
    const response = await get("/essay-rubric-checker?utm_source=redirect-test", { headers });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("location"), publicOrigin + "/essay-rubric-checker?utm_source=redirect-test");
  }
  const missing = await get("/__seo_page_that_does_not_exist__");
  assert.equal(missing.status, 404, "Unknown URLs return a real 404");
  for (const path of ["/ko/unknown-page", "/ms/api/grade", "/fr"]) assert.equal((await get(path)).status, 404);
  for (const locale of ["ko", "ms", "hi", "ur", "vi", "zh"]) {
    assert.equal((await get("/" + locale + "/blog/annotated-bibliography-example")).status, 404, "Do not publish a missing translated article");
    assert.equal((await get("/" + locale + "/blog/literature-review-matrix-example")).status, 404, "Do not publish a missing translated matrix guide");
  }
  assert.equal((await get("/en/pricing")).status, 308, "English alias redirects to its canonical URL");

  console.log("SEO checks passed for " + urls.length + " public pages: rendered content, unique metadata, canonical URLs, internal links, structured data, sitemap, robots, noindex, redirects, 404, and 1200x630 OG image.");
} catch (error) {
  console.error(serverOutput.slice(-3000));
  throw error;
} finally {
  if (server.exitCode === null && server.pid) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
}
