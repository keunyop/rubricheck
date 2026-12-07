import assert from "node:assert/strict";
import test from "node:test";

import { normalizeModelEvaluation } from "./evaluationNormalization.ts";
import { EvaluationSchema } from "./schema.ts";

test("normalizeModelEvaluation drops empty optional arrays from criteria scores", () => {
  const normalized = normalizeModelEvaluation({
    summary: "Clear direction overall.",
    top_improvements: ["Tighten the thesis.", "Add support.", "Polish transitions."],
    criteria_scores: [
      {
        name: "Thesis",
        score: 8,
        rationale: "Mostly clear.",
        estimated_range: [7, 8],
        feedback: "Clarify the scope a little more.",
        evidence: [],
        example_revisions: [],
      },
      {
        name: "Evidence",
        score: 7,
        rationale: "Some support is thin.",
        estimated_range: [6, 7],
        feedback: "Add one stronger quotation.",
        detailed_breakdown: "   ",
      },
    ],
  }) as {
    criteria_scores: Array<Record<string, unknown>>;
  };

  assert.ok(Array.isArray(normalized.criteria_scores));
  assert.deepEqual(normalized.criteria_scores[0].evidence, undefined);
  assert.deepEqual(normalized.criteria_scores[0].example_revisions, undefined);
  assert.deepEqual(normalized.criteria_scores[1].detailed_breakdown, undefined);
});

test("evaluation summaries accept ordinary abbreviations and decimal punctuation", () => {
  const normalized = normalizeModelEvaluation({
    summary: "The O.M. report covers 3.5 operational areas clearly. Its recommendations need stronger evidence.",
    top_improvements: ["Strengthen evidence.", "Connect findings.", "Clarify recommendations."],
    criteria_scores: [
      {
        name: "Analysis",
        score: 8,
        rationale: "The analysis is mostly clear.",
        estimated_range: [7, 9],
        feedback: "Support the recommendations with more direct evidence.",
      },
    ],
  });

  const parsed = EvaluationSchema.safeParse(normalized);
  assert.equal(parsed.success, true, parsed.success ? undefined : JSON.stringify(parsed.error.issues));
  if (parsed.success) {
    assert.equal(
      parsed.data.summary,
      "The O.M. report covers 3.5 operational areas clearly. Its recommendations need stronger evidence.",
    );
  }

  assert.equal(EvaluationSchema.safeParse({ ...(normalized as object), summary: "   " }).success, false);
});

test("integer text in adjustment points preserves numeric meaning without inventing or rounding amounts", () => {
  const base = {
    summary: "A synthetic evaluation.", top_improvements: ["Cite evidence.", "Explain reasoning.", "Clarify the conclusion."],
    criteria_scores: [{ name: "Reasoning", score: "8", estimated_range: ["7", "9"], rationale: "Clear reasoning.", feedback: "Develop the support." }],
  };
  for (const points of ["0", "2", " 5 "]) {
    const result = normalizeModelEvaluation({ ...base, score_adjustments: [{ name: "Citations", points, rationale: "Apply the supplied rule." }] });
    const parsed = EvaluationSchema.safeParse(result);
    assert.equal(parsed.success, true, "numeric text already supported for criterion scores must also preserve exact integer adjustment values");
    if (parsed.success) assert.equal(parsed.data.score_adjustments![0].points, Number(points));
  }
  for (const points of [null, true, false, "", " ", "2.5", "-2", "2 points", "1e2", "Infinity", "9007199254740992"]) {
    assert.equal(EvaluationSchema.safeParse(normalizeModelEvaluation({ ...base, score_adjustments: [{ name: "Citations", points, rationale: "Do not fabricate an amount." }] })).success, false);
  }
});
