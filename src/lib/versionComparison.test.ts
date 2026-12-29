import assert from "node:assert/strict";
import test from "node:test";
import { compareVersions } from "./versionComparison.ts";
import type { AssignmentHistoryItem } from "./assignmentWorkspaceTypes";

const early: AssignmentHistoryItem = { id: "a", projectId: "one", title: "First", mode: "standard", createdAt: 1, overallRange: [50, 60] };
const late = { ...early, id: "b", createdAt: 2 };
const evidence = { name: "Evidence", max_score: 50, feedback: "Cite the study.", estimated_range: [20, 25] as [number, number] };
const claim = { ...evidence, name: "Claim" };
const first = { mode: early.mode, result: { evaluation_id: early.id, criteria: [claim, evidence] } };
const second = { mode: late.mode, result: { evaluation_id: late.id, criteria: [{ ...evidence, name: " evidence ", feedback: "Link it to your claim." }, claim] } };

test("project comparison aligns unique criteria by label without assuming array order", () => {
  const comparison = compareVersions(early, late, first, second);
  assert.equal(comparison?.rows[0].before.name, "Evidence");
  assert.equal(comparison?.rows[0].current.feedback, "Link it to your claim.");
  assert.equal(comparison?.rows[1].before.name, "Claim");
});

test("mode, basis, weights, adjustment rules and duplicate names prevent comparisons", () => {
  const strict = "strict" as const;
  assert.equal(compareVersions(early, { ...late, mode: strict }, first, { ...second, mode: strict }), null);
  for (const difference of [
    { grading_basis: "general" as const },
    { listed_basis: { unit: "percent" as const, listed_total: 90, stated_total: 100 } },
    { criteria: [evidence, { ...claim, max_score: 60 }] },
    { criteria: [claim, claim] },
    { criteria: [evidence] },
    { score_adjustments: [{ kind: "bonus" as const, points: 1, name: "Length", rationale: "Short" }] },
    { score_calculation: { version: "rubric-sum-v2" as const, range_kind: "uncalibrated_estimate" as const,
      grading_mode: early.mode, rubric_total: 100, criteria_range_sum: [50,60] as [number,number], mode_adjustment: 0 as const } },
  ]) assert.equal(compareVersions(early, late, first, { ...second, result: { ...second.result, ...difference } }), null);
});

test("other projects, replaced results and invalid ranges fail closed", () => {
  assert.throws(() => compareVersions(early, { ...late, projectId: "two" }, first, second));
  assert.throws(() => compareVersions(early, late, second, first));
  assert.throws(() => compareVersions(early, late, first, { ...second, result: { ...second.result,
    criteria: [claim, { ...evidence, estimated_range: [30, 28] }] } }));
});
