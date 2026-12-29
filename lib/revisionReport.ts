import JSZip from "jszip";
import type { FinalEvaluation } from "./gradeFinalization";
import type { GradingMode } from "./schema";
import { translate } from "../src/i18n/translate";
import { formatOverallScoreDisplay, listedBasisNotice, SCORE_RANGE_NOTICE } from "../src/lib/scorePresentation";
import { canAccessRewriteSuggestions } from "../src/lib/accountFeatureAccess";

export const REPORT_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function xml(text: string) {
  return text.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const styles = {
  brand: [21, "4338CA", true],
  title: [36, "0F172A", true],
  heading: [26, "312E81", true],
  body: [22, "1E293B", false],
  note: [19, "475569", false],
} as const;

// Text runs only. No raw documents, remote images, links or executable fields.
export async function revisionReport(result: FinalEvaluation, mode: GradingMode) {
  const locale = result.language ?? "en";
  const t = (message: string) => translate(locale, message);
  const paragraphs: string[] = [];
  function paragraph(value: string, style: keyof typeof styles = "body") {
    const [size, color, bold] = styles[style];
    const rtl = locale === "ur";
    const runs = xml(value).split(/\r?\n/).map(line => `<w:t xml:space="preserve">${line}</w:t>`).join("<w:br/>");
    paragraphs.push(`<w:p><w:pPr>${bold ? "<w:keepNext/>" : ""}${rtl ? "<w:bidi/>" : ""}
      <w:spacing w:before="${style === "heading" ? 240 : 0}" w:after="120" w:line="300" w:lineRule="auto"/>
      </w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
      ${bold ? "<w:b/><w:bCs/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>
      ${rtl ? "<w:rtl/>" : ""}</w:rPr>${runs}</w:r></w:p>`);
  }
  paragraph("RubriCheck   /   " + t("Revision report") + "   ·   " + t(mode === "strict" ? "Strict" : "Standard"), "brand");
  paragraph(result.title, "title");
  paragraph(t("Estimated Score Range") + "   " + formatOverallScoreDisplay(result.overall_range) + " / 100", "heading");
  if (result.listed_basis) paragraph(listedBasisNotice(result.listed_basis, locale), "note");
  paragraph(t(SCORE_RANGE_NOTICE), "note");
  paragraph(result.summary);
  if (result.hidden_ai_alert) paragraph(result.hidden_ai_alert.message, "note");
  paragraph(t("Top Improvements"), "heading");
  for (const action of result.top_improvements) paragraph("☐   " + action);
  for (const [index, item] of result.criteria.entries()) {
    const name = result.grading_basis === "general" ? t(item.name) : item.name;
    paragraph(`${index + 1}. ${name}    ${formatOverallScoreDisplay(item.estimated_range)} / ${item.max_score}`, "heading");
    paragraph(item.rationale || item.feedback);
    if (item.detailed_breakdown) paragraph(item.detailed_breakdown);
    for (const quote of item.evidence ?? []) paragraph(`“${quote}”`, "note");
    if (canAccessRewriteSuggestions(result.access_tier) && item.example_revisions?.length) {
      paragraph(t("Rewrite suggestions"), "brand");
      for (const example of item.example_revisions) paragraph(example);
    }
    paragraph(t("My revision") + "   _________________________________________", "note");
  }
  if (result.score_adjustments?.length) {
    paragraph(t("Rubric point adjustments"), "heading");
    for (const row of result.score_adjustments) {
      paragraph(`${row.name}  ${row.kind === "bonus" ? "+" : "−"}${row.points}   ${row.rationale}`);
    }
  }
  paragraph(t("AI-generated estimate only. Not an official grade. RubriCheck."), "note");

  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  </Types>`);
  zip.file("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  </Relationships>`);
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>${paragraphs.join("")}<w:sectPr><w:pgMar w:top="1080" w:right="1200" w:bottom="1080" w:left="1200" w:header="540" w:footer="540" w:gutter="0"/></w:sectPr></w:body>
  </w:document>`);
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}
