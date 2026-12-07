const MAX_RATIONALE_LENGTH = 220;
const MAX_FEEDBACK_LENGTH = 1200;

function sanitizeSingleLine(value: string, maxLength: number): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function normalizeSummary(summary: unknown): unknown {
  if (typeof summary !== "string") {
    return summary;
  }

  // Sentence boundaries in natural prose are ambiguous (for example O.M.,
  // Dr., and 3.5). The prompt asks for 1-2 sentences; normalization should
  // enforce the safe length bound without truncating or rejecting valid
  // punctuation as if it were an extra sentence.
  return summary.replace(/\s+/g, " ").trim().slice(0, 280);
}

function normalizeTopImprovements(value: unknown): unknown {
  if (!Array.isArray(value)) {
    return value;
  }

  const normalized = value
    .filter((item) => typeof item === "string")
    .map((item) => sanitizeSingleLine(item, 120))
    .filter((item) => item.length > 0)
    .slice(0, 3);

  return normalized;
}

function normalizeEvidence(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const normalized = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => sanitizeSingleLine(item, 220))
    .filter((item) => item.length > 0)
    .slice(0, 2);

  return normalized.length > 0 ? normalized : undefined;
}

function normalizeDetailedBreakdown(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = value.replace(/\r\n/g, "\n").trim().slice(0, 2_400);
  return normalized.length > 0 ? normalized : undefined;
}

function normalizeExampleRevisions(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const normalized = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => sanitizeSingleLine(item, 300))
    .filter((item) => item.length > 0)
    .slice(0, 2);

  return normalized.length > 0 ? normalized : undefined;
}

function toRoundedInteger(value: unknown): number | null {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return null;
  }

  return Math.round(numeric);
}

function normalizeAdjustmentPoints(value: unknown): unknown {
  // Preserve an explicit integer's meaning; never fill missing amounts, coerce
  // booleans/null, parse units, or round fractional deductions and bonuses.
  if (typeof value !== "string" || !/^\d+$/.test(value.trim())) return value;
  const points = Number(value.trim());
  return Number.isSafeInteger(points) ? points : value;
}

function normalizeCriteriaScores(value: unknown): unknown {
  if (!Array.isArray(value)) {
    return value;
  }

  return value.map((item) => {
    if (!item || typeof item !== "object") {
      return item;
    }

    const row = item as Record<string, unknown>;
    const rest = { ...row };
    delete rest.evidence;
    delete rest.detailed_breakdown;
    delete rest.example_revisions;
    const estimated = Array.isArray(row.estimated_range) ? row.estimated_range : [];

    const low = toRoundedInteger(estimated[0]);
    const high = toRoundedInteger(estimated[1]);
    const scoreFromRange = low !== null && high !== null ? Math.round((low + high) / 2) : null;
    const score = toRoundedInteger(row.score) ?? scoreFromRange;

    const rationaleRaw =
      typeof row.rationale === "string"
        ? row.rationale
        : typeof row.feedback === "string"
          ? row.feedback
          : null;

    const feedbackRaw =
      typeof row.feedback === "string"
        ? row.feedback
        : typeof row.rationale === "string"
          ? row.rationale
          : null;

    const estimatedRange =
      low !== null && high !== null
        ? [low, high]
        : score !== null
          ? [score, score]
          : row.estimated_range;

    const evidence = normalizeEvidence(row.evidence);
    const detailedBreakdown = normalizeDetailedBreakdown(row.detailed_breakdown);
    const exampleRevisions = normalizeExampleRevisions(row.example_revisions);

    return {
      ...rest,
      score: score ?? row.score,
      rationale: rationaleRaw === null ? row.rationale : sanitizeSingleLine(rationaleRaw, MAX_RATIONALE_LENGTH),
      feedback: feedbackRaw === null ? row.feedback : sanitizeSingleLine(feedbackRaw, MAX_FEEDBACK_LENGTH),
      estimated_range: estimatedRange,
      ...(evidence ? { evidence } : {}),
      ...(detailedBreakdown ? { detailed_breakdown: detailedBreakdown } : {}),
      ...(exampleRevisions ? { example_revisions: exampleRevisions } : {}),
    };
  });
}

export function normalizeModelEvaluation(modelResult: unknown): unknown {
  if (!modelResult || typeof modelResult !== "object") {
    return modelResult;
  }

  const source = modelResult as Record<string, unknown>;

  return {
    ...source,
    summary: normalizeSummary(source.summary),
    top_improvements: normalizeTopImprovements(source.top_improvements),
    criteria_scores: normalizeCriteriaScores(source.criteria_scores),
    ...(Array.isArray(source.score_adjustments) ? { score_adjustments: source.score_adjustments.map(item => {
      if (!item || typeof item !== "object") return item;
      const row = item as Record<string, unknown>;
      const rest = { ...row };
      delete rest.evidence;
      const evidence = normalizeEvidence(row.evidence);
      return { ...rest, points: normalizeAdjustmentPoints(row.points), rationale: typeof row.rationale === "string" ? sanitizeSingleLine(row.rationale, MAX_RATIONALE_LENGTH) : row.rationale,
        ...(evidence ? { evidence } : {}) };
    }) } : {}),
  };
}
