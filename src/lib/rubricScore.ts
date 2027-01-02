export type ScoreRow = { name: string; earned: string; possible: string; weight: string };
export type ScoreMode = "points" | "weighted";
export type ScoreField = Exclude<keyof ScoreRow, "name">;

// Keep entry strings intact while editing. Integer hundredths avoid rounding
// row weights or treating a missing score as zero.
function hundredths(value: string) {
  const input = value.trim().replace(",", ".");
  if (!/^(?:\d{1,6}(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null;
  return Math.round(Number(input) * 100);
}

type Invalid = { error: string; index?: number; field?: ScoreField };
type Result = { percent: number; earned: number; possible: number; gaps: number[] };

export function rubricScore(rows: ScoreRow[], mode: ScoreMode): Result | Invalid {
  if (!rows.length) return { error: "Add a criterion to calculate a score." };
  let earned = 0, possible = 0, weights = 0, weighted = 0;
  const gaps: number[] = [];
  for (const [index, row] of rows.entries()) {
    const score = hundredths(row.earned);
    const max = hundredths(row.possible);
    const weight = mode === "weighted" ? hundredths(row.weight) : 0;
    const label = row.name.trim() || "Row " + (index + 1);
    if (score === null) return { index, field: "earned", error: label + " needs a score of zero or more." };
    if (max === null || max <= 0) return { index, field: "possible", error: label + " needs a maximum above zero." };
    if (score > max) return { index, field: "earned", error: label + " has more points than its maximum." };
    if (weight === null || weight > 10000) return { index, field: "weight", error: label + " needs a weight from 0 to 100%." };
    earned += score;
    possible += max;
    weights += weight;
    weighted += score / max * weight;
    gaps.push(mode === "weighted" ? (max - score) / max * weight / 100 : max - score);
  }
  if (mode === "weighted" && weights !== 10000) {
    return { error: "Weights add up to " + weights / 100 + "%. Adjust them to total 100%." };
  }
  return {
    earned: earned / 100, possible: possible / 100,
    percent: mode === "weighted" ? weighted / 100 : earned / possible * 100,
    gaps: mode === "weighted" ? gaps : gaps.map(gap => gap / possible * 100),
  };
}
