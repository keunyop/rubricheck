import assert from "node:assert/strict";
import test from "node:test";
import { rubricScore, type ScoreRow } from "./rubricScore.ts";

const rows = [
  { name: "Argument", earned: "3", possible: "4", weight: "20" },
  { name: "Evidence", earned: "3", possible: "5", weight: "50" },
  { name: "Clarity", earned: "4", possible: "4", weight: "30" },
];

test("points and weighted rubrics use different denominators, with no intermediate rounding", () => {
  const points = rubricScore(rows.map(r => ({ ...r, weight: "" })), "points");
  assert.ok("percent" in points);
  assert.equal(points.percent.toFixed(2), "76.92");
  assert.equal(points.earned, 10);
  assert.equal(points.possible, 13);
  const result = rubricScore(rows, "weighted");
  assert.ok("percent" in result);
  assert.equal(result.percent, 75);
  assert.deepEqual(result.gaps, [5, 20, 0]);
});

test("blank, invalid and out-of-range values never display a partial score", () => {
  for (const changes of [{ earned: "" }, { possible: "0" }, { earned: "5" }, { earned: "-1" },
    { weight: "-5" }, { weight: "19.99" }, { possible: "1e2" }, { earned: "1.111" }, { weight: "" }]) {
    assert.ok("error" in rubricScore([{ ...rows[0], ...changes }, ...rows.slice(1)], "weighted"));
  }
  assert.ok("error" in rubricScore([], "points"));
});

test("zero scores, decimal commas and fractional weights are supported", () => {
  const items: ScoreRow[] = ["33.33", "33.33", "33,34"].map((weight, index) => ({
    name: "", earned: index ? "1,5" : "0", possible: "1.50", weight,
  }));
  const result = rubricScore(items, "weighted");
  assert.ok("percent" in result);
  assert.equal(result.percent.toFixed(2), "66.67");
  assert.equal(result.gaps[0].toFixed(2), "33.33");
});
