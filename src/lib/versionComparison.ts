import type { FinalEvaluation } from "../../lib/gradeFinalization";
import type { AssignmentHistoryItem } from "./assignmentWorkspaceTypes";

type Criterion = Pick<FinalEvaluation["criteria"][number], "name" | "max_score" | "estimated_range" | "feedback">;
type Snapshot = Pick<FinalEvaluation, "grading_basis" | "listed_basis" | "score_calculation" | "score_adjustments"> & {
  evaluation_id: string;
  criteria: Criterion[];
};

// Only align labels and point scales. Saved results do not contain the original rubric text.
function key(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function valid(row: Criterion) {
  return typeof row?.name === "string" && key(row.name) && typeof row.feedback === "string"
    && Number.isFinite(row.max_score) && row.max_score > 0
    && Array.isArray(row.estimated_range) && row.estimated_range.length === 2
    && row.estimated_range.every(Number.isFinite) && row.estimated_range[0] >= 0
    && row.estimated_range[0] <= row.estimated_range[1] && row.estimated_range[1] <= row.max_score;
}

function adjustmentKeys(result: Snapshot) {
  return JSON.stringify((result.score_adjustments ?? []).map(row => row.kind + ":" + key(row.name)).sort());
}

export function compareVersions(earlier: AssignmentHistoryItem, later: AssignmentHistoryItem,
  first: { result: Snapshot; mode: string }, second: { result: Snapshot; mode: string }) {
  const a = first.result, b = second.result;
  if (!earlier.projectId || earlier.projectId !== later.projectId || earlier.id === later.id ||
      a?.evaluation_id !== earlier.id || b?.evaluation_id !== later.id ||
      first.mode !== earlier.mode || second.mode !== later.mode ||
      !Array.isArray(a.criteria) || !a.criteria.length || !a.criteria.every(valid) ||
      !Array.isArray(b.criteria) || !b.criteria.length || !b.criteria.every(valid)) {
    throw new Error("INVALID_VERSION");
  }
  if (first.mode !== second.mode || a.grading_basis !== b.grading_basis ||
      a.listed_basis?.unit !== b.listed_basis?.unit || a.listed_basis?.stated_total !== b.listed_basis?.stated_total ||
      a.listed_basis?.listed_total !== b.listed_basis?.listed_total ||
      a.score_calculation?.version !== b.score_calculation?.version ||
      a.score_calculation?.rubric_total !== b.score_calculation?.rubric_total ||
      adjustmentKeys(a) !== adjustmentKeys(b) || a.criteria.length !== b.criteria.length) return null;

  const previous = new Map(a.criteria.map(row => [key(row.name), row]));
  const rows = [];
  for (const current of b.criteria) {
    const name = key(current.name);
    const before = previous.get(name);
    if (!before || before.max_score !== current.max_score) return null;
    previous.delete(name);
    rows.push({ before, current });
  }
  return { rows, general: b.grading_basis === "general", ...(b.listed_basis ? { basis: b.listed_basis } : {}) };
}
