import assert from "node:assert/strict";
import test from "node:test";
import { observeRubricModelExtraction } from "./rubricModelObservation";

test("model extraction counts one start and one bounded terminal result without copying inputs or errors", async t => {
  const info = t.mock.method(console, "info", () => {});
  const rubric = { criteria: [{ name: "Synthetic name", description: "Synthetic description", max_score: 5 }] };
  assert.equal(await observeRubricModelExtraction(async () => rubric), rubric);
  for (const reason of ["RUBRIC_TOTAL_MISMATCH", "private upstream details"]) {
    const error = new Error(reason);
    await assert.rejects(observeRubricModelExtraction(async () => { throw error; }), e => e === error);
  }
  assert.deepEqual(info.mock.calls.map(call => call.arguments), [
    ["RUBRIC_MODEL_EXTRACTION_STARTED"], ["RUBRIC_MODEL_EXTRACTION_FINISHED", { outcome: "structured" }],
    ["RUBRIC_MODEL_EXTRACTION_STARTED"], ["RUBRIC_MODEL_EXTRACTION_FINISHED", { outcome: "RUBRIC_TOTAL_MISMATCH" }],
    ["RUBRIC_MODEL_EXTRACTION_STARTED"], ["RUBRIC_MODEL_EXTRACTION_FINISHED", { outcome: "unexpected" }],
  ]);
});
