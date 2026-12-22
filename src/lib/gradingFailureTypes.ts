export const GRADING_FAILURE_RETENTION_DAYS = 7;
export type GradingFailureStage = "file_parsing" | "rubric_structuring" | "ai_evaluation" | "finalization" | "trial_result_storage";
export type GradingFailureSummary = {
  id: string;
  requestId: string;
  createdAt: number;
  expiresAt: number;
  stage: GradingFailureStage;
  code: string;
  accountEmail: string | null;
  mode: "standard" | "strict";
  language: string;
  captureStatus: "complete" | "metadata_only";
};
export type FailureFile = { field: "rubric" | "assignment"; name: string; type: string; size: number };
export type GradingFailureDetail = GradingFailureSummary & {
  inputs: {
    rubricSource: "provided" | "general" | "saved";
    rubricId: string | null;
    rubricText: string | null;
    assignmentText: string | null;
    assignmentInstructions: string;
    extractedRubricText: string | null;
    extractedAssignmentText: string | null;
  };
  files: FailureFile[];
  structureModel: string | null;
  evaluationModel: string | null;
  deployment: string | null;
  captureNote: string | null;
};
export type GradingFailurePage = { items: GradingFailureSummary[]; nextOffset: number | null };

// This vocabulary is deliberately closed: review metadata must never become a
// second place to retain student text, account identifiers or error messages.
export const FAILURE_METADATA_CODES = ["OPENAI_TIMEOUT", "RUBRIC_STRUCTURE_FAILED", "RUBRIC_TOTAL_MISMATCH", "RUBRIC_RETRY_TOTAL_MISSING", "RUBRIC_MODEL_UNAVAILABLE", "EVALUATION_FAILED", "EVALUATION_PROVIDER_FAILED", "EVALUATION_OUTPUT_INVALID", "EVALUATION_OUTPUT_TRUNCATED", "FILE_PARSE_FAILED", "OCR_UNAVAILABLE", "UNSUPPORTED_FILE_TYPE", "TEXT_EXTRACTION_FAILED"] as const;
export const FAILURE_REVIEW_DECISIONS = ["recovered", "closed_without_recovery"] as const;
export const FAILURE_REVIEW_REASONS = ["technical_failure", "expected_validation", "duplicate", "unresolved"] as const;
export const FAILURE_REVIEW_EVIDENCE = ["metadata_only", "synthetic_regression", "same_flow_verified", "source_verified", "duplicate_verified"] as const;
export const FAILURE_REVIEW_OBSERVATIONS = ["server_failure_time_match", "rubric_structure_time_match", "rubric_total_mismatch_time_match"] as const;
export type FailureReviewInput = {
  decision: typeof FAILURE_REVIEW_DECISIONS[number];
  reason: typeof FAILURE_REVIEW_REASONS[number];
  evidence: typeof FAILURE_REVIEW_EVIDENCE[number];
  observation?: typeof FAILURE_REVIEW_OBSERVATIONS[number];
};
export function validFailureReview(input: FailureReviewInput): boolean {
  if (!FAILURE_REVIEW_DECISIONS.includes(input.decision) || !FAILURE_REVIEW_REASONS.includes(input.reason) || !FAILURE_REVIEW_EVIDENCE.includes(input.evidence)) return false;
  if (input.observation !== undefined && !FAILURE_REVIEW_OBSERVATIONS.includes(input.observation)) return false;
  if (input.decision === "recovered" && input.evidence !== "same_flow_verified") return false;
  if (input.decision === "closed_without_recovery" && input.evidence === "same_flow_verified") return false;
  if (input.reason === "expected_validation" && !["source_verified", "same_flow_verified"].includes(input.evidence)) return false;
  if (input.reason === "duplicate" && input.evidence !== "duplicate_verified") return false;
  return true;
}
export type FailureReview = FailureReviewInput & {
  id: string;
  createdAt: number;
  stage: GradingFailureStage | "unknown";
  code: typeof FAILURE_METADATA_CODES[number] | "UNKNOWN";
};
export type GradingFailureMetadata = {
  id: string;
  createdAt: number | null;
  expiresAt: number | null;
  stage: GradingFailureStage | "unknown";
  code: typeof FAILURE_METADATA_CODES[number] | "UNKNOWN";
  mode: "standard" | "strict" | "unknown";
  captureStatus: "complete" | "metadata_only" | "unknown";
  metadataAvailable: boolean;
  legacyMetadata: boolean;
  originalsRetained: boolean;
  review: FailureReview | null;
  reviewCount: number;
};
export type GradingFailureMetadataPage = { items: GradingFailureMetadata[]; nextOffset: number | null };
