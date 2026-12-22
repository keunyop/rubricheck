import type { Rubric } from "./schema";

const failureReasons = new Set([
  "RUBRIC_TOTAL_MISMATCH", "RUBRIC_RETRY_TOTAL_MISSING", "RUBRIC_STRUCTURE_FAILED", "RUBRIC_CRITERIA_NOT_FOUND",
  "OPENAI_TIMEOUT", "RUBRIC_MODEL_UNAVAILABLE",
]);

/** A single model-backed extraction includes all of its internal attempts. */
export async function observeRubricModelExtraction(extract: () => Promise<Rubric>): Promise<Rubric> {
  console.info("RUBRIC_MODEL_EXTRACTION_STARTED");
  try {
    const rubric = await extract();
    console.info("RUBRIC_MODEL_EXTRACTION_FINISHED", { outcome: "structured" });
    return rubric;
  } catch (error) {
    const outcome = error instanceof Error && failureReasons.has(error.message) ? error.message : "unexpected";
    console.info("RUBRIC_MODEL_EXTRACTION_FINISHED", { outcome });
    throw error;
  }
}
