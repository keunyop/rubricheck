// Only report numbers printed in a single scoring table. Never use a model
// response to decide that the instructor's rubric is contradictory.
export type ScoreReview =
  | { reason: "points" | "percent"; weights: number[]; total: number }
  | { reason: "image_total"; total: number };

const numberCell = /^\d{1,4}(?:\.\d{1,3})?$/;

function discrepancy(reason: "points" | "percent", weights: number[], total: number): ScoreReview | undefined {
  if (weights.length < 3 || weights.length > 50 || !total ||
      weights.some(n => n <= 0 || n > total)) return;
  if (Math.abs(weights.reduce((sum, n) => sum + n, 0) - total) < 1e-6) return;
  return { reason, weights, total };
}

function possiblePoints(lines: string[], footer: number, total: number) {
  const header = lines.findIndex(line => /^possible points$/i.test(line));
  if (header < 0) return;
  const earned = lines.findIndex((line, i) => i > header && /^points earned$/i.test(line));
  if (earned < 0 || earned > header + 2 || earned >= footer) return;
  const weights: number[] = [];
  let description = false;
  for (const line of lines.slice(earned + 1, footer)) {
    if (numberCell.test(line)) {
      if (!description) return;
      weights.push(Number(line));
      description = false;
    } else {
      if (/^[\d\s.,%/+-]+$|^\d+(?:\.\d+)?\s*(?:pts?|points?|marks?)$|^possible points$/i.test(line)) return;
      if (/\p{L}/u.test(line)) description = true;
    }
  }
  if (!description) return discrepancy("points", weights, total);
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
  for (let i = 0; i < table.length; i++) {
    const title = /^(\d{1,2})[.)]\s+\p{L}/u.exec(table[i]);
    if (!title) continue;
    let end = i;
    while (end < i + 4 && end < table.length && !/%/.test(table[end])) {
      if (/^level\s+\d/i.test(table[end]) || /^\d+[.)]\s/.test(table[end + 1] ?? "")) break;
      end++;
    }
    const weight = /\((\d{1,3}(?:\.\d{1,3})?)\s*%\)$/.exec(table[end] ?? "");
    if (!weight) continue;
    if (Number(title[1]) !== weights.length + 1) return;
    weights.push(Number(weight[1]));
    i = end;
  }
  return discrepancy("percent", weights, total);
}

// Called only after a failed extraction. A valid structure or successful
// retry always wins, including for non-additive or unusual grading policies.
export function reviewScoreMismatch(source: string, images: boolean): ScoreReview | undefined {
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
