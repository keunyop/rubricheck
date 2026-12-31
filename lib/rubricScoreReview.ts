import type { ListedBasis, Rubric } from "./schema";

// Only use numbers printed in a single scoring table. Labels stay server-side.
export type ScoreReview =
  | { reason: "points" | "percent"; weights: number[]; total: number }
  | { reason: "image_total"; total: number };

const numberCell = /^\d{1,4}(?:\.\d{1,3})?$/;

// A screenshot of just the first card can look like a complete one-row
// rubric to the model. Use this layout only to request the rest of the image.
// It is never evidence for grading the visible row on its own.
export function reviewFirstRowImage(source: string) {
  const lines = source.split(/\r?\n/).map(line => line.trim().replace(/\s+/g, " ")).filter(Boolean);
  const total = Number(/(?:^|\|\s*)total marks\s*:\s*(\d{1,4}(?:\.\d{1,3})?)$/i.exec(lines[0] ?? "")?.[1]);
  const last = lines.at(-1) ?? "";
  if (!total || !numberCell.test(last) || Number(last) <= 0 || Number(last) >= total ||
      !/^assessment criteria$/i.test(lines[1]) || !/^1[.)]\s*\p{L}/u.test(lines[2]) ||
      !/^marks$/i.test(lines.at(-2)!)) return;
  const description = lines.findIndex(line => /^description$/i.test(line));
  if (description < 3 || description >= lines.length - 3) return;
  // More scoring evidence or an adjusted scale needs the usual full parser.
  const body = lines.slice(2, -2).join(" ").replace(/^1[.)]/, "");
  if (/[\d%]|\b(?:total|subtotal|marks?|points?|weight\w*|bonus|extra credit|deduct\w*|penalt\w*|optional|convert\w*|scale[ds]?|multipl\w*|out of|per criterion)\b/i.test(body)) return;
  return { reason: "first_row_only", weights: [Number(last)], total };
}

type Table = { reason: "points" | "percent"; weights: number[]; total: number; labels: string[] };

function discrepancy(reason: "points" | "percent", weights: number[], total: number, labels: string[]): Table | undefined {
  if (weights.length < 3 || weights.length > 50 || !total ||
      weights.some(n => n <= 0 || n > total)) return;
  if (Math.abs(weights.reduce((sum, n) => sum + n, 0) - total) < 1e-6) return;
  return { reason, weights, total, labels };
}

function possiblePoints(lines: string[], footer: number, total: number) {
  const header = lines.findIndex(line => /^possible points$/i.test(line));
  if (header < 0) return;
  const earned = lines.findIndex((line, i) => i > header && /^points earned$/i.test(line));
  if (earned < 0 || earned > header + 2 || earned >= footer) return;
  const weights: number[] = [];
  const labels: string[] = [];
  let description = "";
  for (const line of lines.slice(earned + 1, footer)) {
    if (numberCell.test(line)) {
      if (!/\p{L}/u.test(description)) return;
      weights.push(Number(line));
      labels.push(description.trim());
      description = "";
    } else {
      if (/^[\d\s.,%/+-]+$|^\d+(?:\.\d+)?\s*(?:pts?|points?|marks?)$|^possible points$/i.test(line)) return;
      description += " " + line;
    }
  }
  if (!description) return discrepancy("points", weights, total, labels);
}

function percentageRows(lines: string[], footer: number, total: number) {
  if (total !== 100) return;
  // Document extraction may yield row-major PDF text or column-major OCR.
  // Require a complete run of numbered, explicitly weighted titles. An
  // assessment's share of the course and grade bands are not row weights.
  const start = lines.findIndex(line => /^(?:assessment )?criteria$/i.test(line));
  if (start < 0) return;
  const table = lines.slice(start, footer);
  const levels = table.filter(line => /^level\s+\d+\b/i.test(line));
  if (levels.length < 3 || !table.some(line => /^marks$/i.test(line))) return;
  const weights: number[] = [];
  const labels: string[] = [];
  let incomplete = false;
  for (let i = 0; i < table.length; i++) {
    const title = /^(\d{1,2})[.)]\s*\p{L}/u.exec(table[i]);
    if (!title) {
      // Unnumbered or detached weights can be real scoring rows. Do not
      // present the sum of a subset as either an estimate or a correction.
      if (/\(\s*\d+(?:\.\d+)?\s*%\s*\)|(?:^|\s)\d+(?:\.\d+)?\s*%$/.test(table[i])) return;
      continue;
    }
    let end = i;
    while (end < i + 4 && end < table.length && !/%/.test(table[end])) {
      if (/^level\s+\d/i.test(table[end]) || /^\d+[.)]\s*\p{L}/u.test(table[end + 1] ?? "")) break;
      end++;
    }
    const weight = /\((\d{1,3}(?:\.\d{1,3})?)\s*%\)$/.exec(table[end] ?? "");
    if (!weight) { incomplete = true; continue; }
    if (Number(title[1]) !== weights.length + 1) return;
    weights.push(Number(weight[1]));
    const label = table.slice(i, end + 1).join(" ").replace(/^\d+[.)]\s*/, "").slice(0, -weight[0].length).trim();
    if (label.includes("%")) return;
    labels.push(label);
    i = end;
  }
  if (!incomplete) return discrepancy("percent", weights, total, labels);
}

function inspectScoreMismatch(source: string, images: boolean): Table | { reason: "image_total"; total: number } | undefined {
  const lines = source.split(/\r?\n/).map(s => s.trim().replace(/\s+/g, " ")).filter(Boolean);
  const footers = lines.flatMap((line, i) => /^(?:grand )?total(?:\s*[:=]?\s*\d+(?:\.\d+)?)?$/i.test(line) ? [i] : []);
  if (footers.length !== 1) return;
  const footer = footers[0];
  const inline = lines[footer].match(/\d+(?:\.\d+)?$/)?.[0];
  const cell = inline ?? lines[footer + 1] ?? "";
  const text = lines.join(" ");
  if (/\b(?:subtotal|sub-total|bonus|extra credit|deduct\w*|penalt\w*|optional|capped|scaled|rescal\w*|convert\w*|out of|drop the|best of|choose any|select any|highest \d+|lowest \d+)\b/i.test(text)) return;
  if (images && !inline && /^1[1-9]\d{1,2}$/.test(cell) && /^\/\s*\d+(?:\.\d+)?\s*%$/.test(lines[footer + 2] ?? "") &&
      lines.some(line => /^criteria$/i.test(line)) && lines.some(line => /^marks$/i.test(line)) &&
      /\(1\).{0,500}\(2\).{0,500}\(3\)/.test(text)) {
    // OCR can read a leading slash as a 1. A genuine three-digit maximum
    // is also possible, so let the submitter verify it against the image.
    return { reason: "image_total", total: Number(cell) };
  }
  if (numberCell.test(cell)) {
    const points = possiblePoints(lines, footer, Number(cell));
    if (points) return points;
  }
  // In column-major screenshots the label and value can be separated by
  // descriptors. Require an independent matching total in the header.
  const detached = !inline && !numberCell.test(cell) && lines.at(-1) === "100" &&
    lines.slice(0, footer).some(line => /^total marks\s*:?\s*100\b/i.test(line));
  if (!detached && !numberCell.test(cell)) return;
  return percentageRows(lines, footer, detached ? 100 : Number(cell));
}

export function reviewScoreMismatch(source: string, images: boolean): ScoreReview | undefined {
  const review = inspectScoreMismatch(source, images);
  if (!review || review.reason === "image_total") return review;
  return { reason: review.reason, weights: review.weights, total: review.total };
}

function labelKey(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/^\s*\d+[.)]\s*(?=\p{L})/u, "")
    .replace(/\(\s*\d+(?:\.\d+)?\s*%\s*\)$/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// A conflict can support a listed-criteria estimate only if every row can
// be independently matched to the extraction. Never infer a missing weight.
export function listedTable(source: string): Table | undefined {
  const table = inspectScoreMismatch(source, false);
  if (!table || table.reason === "image_total" || table.labels.length !== table.weights.length) return;
  const text = source.replace(/\s+/g, " ");
  if (/\b(?:missing (?:row|page|criterion|criteria|section)|continued|continues|next page|incomplete table|remaining \d+|excluded?|unscored|either|choose|select (?:one|two|\d+)|only \d+|drop|maximum of|up to \d+ (?:extra|additional)|additional (?:marks|points)|extra (?:marks|points)|alternative scoring|multiply|multiplier|plus \d+)\b/i.test(text)) return;
  if (/\b(?:(?:marks|points) per|pick (?:any|one|two|\d+)|at most \d+|one of the following)\b/i.test(text)) return;
  const pages = [...text.matchAll(/\bpage (\d+) of (\d+)\b/gi)];
  if (pages.some((page, i) => Number(page[1]) !== i + 1 || Number(page[2]) !== pages.length)) return;
  if (table.reason === "points") {
    const numbers = table.labels.map(label => /^(\d+)[.)]\s+/.exec(label)?.[1]);
    if (numbers.some(Boolean) && numbers.some((n, i) => Number(n) !== i + 1)) return;
    if (table.labels.some(label => /\d+\s*%|\b\d+\s*(?:marks?|pts?|points?)\b/i.test(label))) return;
  }
  const labels = table.labels.map(labelKey);
  if (labels.some(label => !label) || new Set(labels).size !== labels.length) return;
  return { ...table, labels };
}

export function matchListedRows(table: Table, rubric: Rubric): ListedBasis | undefined {
  if (rubric.adjustments?.length || table.weights.length !== rubric.criteria.length) return;
  const names = rubric.criteria.map(row => labelKey(row.name));
  if (new Set(names).size !== names.length) return;
  for (const [i, row] of rubric.criteria.entries()) {
    if (row.max_score !== table.weights[i] || !names[i]) return;
    const label = table.labels[i];
    // A points row can be a full sentence. Allow an exact, unique excerpt.
    if (names[i] !== label && (table.reason !== "points" || names[i].length < 4 ||
        !(" " + label + " ").includes(" " + names[i] + " ") ||
        table.labels.some((other, j) => j !== i && (" " + other + " ").includes(" " + names[i] + " ")))) return;
  }
  const sum = Number(table.weights.reduce((n, value) => n + value, 0).toFixed(3));
  return { unit: table.reason, listed_total: sum, stated_total: table.total };
}

export function canReuseScoringBasis(source: string, rubric: Rubric): boolean {
  const table = listedTable(source);
  const saved = rubric.listed_basis;
  if (!table) return !saved;
  if (!saved) return false;
  const checked = matchListedRows(table, rubric);
  return !!checked && saved.unit === checked.unit && saved.stated_total === checked.stated_total &&
    saved.listed_total === checked.listed_total && rubric.total_score === checked.listed_total;
}
