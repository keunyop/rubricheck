import { createHash } from "node:crypto";

import { Redis } from "@upstash/redis";

import { observeRubricModelExtraction } from "./rubricModelObservation";
import { callStructureModel } from "./openai";
import { RubricSchema, type Rubric } from "./schema";
import { RUBRIC_CACHE_VERSION } from "./rubricVersion";
import { auditRubricSource } from "./rubricSource";
import { listedTable, matchListedRows } from "./rubricScoreReview";

export { RUBRIC_CACHE_VERSION } from "./rubricVersion";
export const RUBRIC_CACHE_TTL_SECONDS = 604800;
let cacheRedisClient: RubricCacheRedisClient | null | undefined;

type RubricCacheIdentity =
  | {
      userIdType: "customer";
      userIdValue: string;
    }
  | {
      userIdType: "emailhash";
      userIdValue: string;
    };

type RubricCacheRedisClient = {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: string, options: { ex: number }) => Promise<unknown>;
  incr: (key: string) => Promise<unknown>;
};

type StructureRubricOptions = {
  verifiedTotal?: number;
  cacheIdentity?: RubricCacheIdentity | null;
  requestId?: string;
  cacheRedisOverride?: RubricCacheRedisClient | null;
  modelCaller?: typeof callStructureModel;
};

function getOptionalCacheRedisClient(): RubricCacheRedisClient | null {
  if (cacheRedisClient !== undefined) {
    return cacheRedisClient;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    cacheRedisClient = null;
    return cacheRedisClient;
  }

  cacheRedisClient = new Redis({ url, token }) as unknown as RubricCacheRedisClient;
  return cacheRedisClient;
}

function normalizeRubricText(rubricText: string): string {
  return rubricText.replace(/\r\n?/g, "\n").replace(/\s+/g, " ").trim();
}

function buildRubricCacheKey(rubricText: string, identity: RubricCacheIdentity): string {
  const normalizedText = normalizeRubricText(rubricText);
  const fingerprint = [RUBRIC_CACHE_VERSION, identity.userIdType, identity.userIdValue, normalizedText].join("|");
  const hash = createHash("sha256").update(fingerprint).digest("hex");
  return `rubric_struct_cache:${RUBRIC_CACHE_VERSION}:${identity.userIdType}:${identity.userIdValue}:${hash}`;
}

function incrementCounter(cacheRedis: Pick<RubricCacheRedisClient, "incr"> | null, counterName: string): void {
  if (!cacheRedis) {
    return;
  }

  void cacheRedis.incr(counterName).catch(() => {
    // Ignore counter errors.
  });
}

function classifyCacheSetFailure(error: unknown): "value_too_large" | "redis_error" {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("too large") || message.includes("max") || message.includes("payload")) {
    return "value_too_large";
  }

  return "redis_error";
}

export function hashNormalizedEmail(email: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  return createHash("sha256").update(normalizedEmail).digest("hex");
}

type ListedTable = ReturnType<typeof listedTable>;

// Keep the normal schema strict. For an independently identified table,
// inspect the rows before accepting either the printed total or their sum.
function parseExtraction(value: unknown, table: ListedTable) {
  if (!table || !value || typeof value !== "object") return RubricSchema.safeParse(value);
  const { total_score, ...rows } = value as Record<string, unknown>;
  const parsed = RubricSchema.safeParse(rows);
  if (!parsed.success) return parsed;
  const basis = matchListedRows(table, parsed.data);
  if (!basis || (total_score !== basis.stated_total && total_score !== basis.listed_total)) {
    return { success: false as const, error: { issues: [{ code: "custom", path: ["total_score"] }] } };
  }
  const checked = RubricSchema.safeParse({ ...parsed.data, total_score: basis.listed_total });
  if (!checked.success) return checked;
  return { success: true as const, data: { ...checked.data, listed_basis: basis } };
}

export async function structureRubric(rubricText: string, options: StructureRubricOptions = {}): Promise<Rubric> {
  const { verifiedTotal } = options;
  const sourceAudit = auditRubricSource(rubricText);
  if (sourceAudit.kind === "incomplete" || sourceAudit.kind === "points_conflict") {
    throw new Error(sourceAudit.kind === "incomplete" ? "RUBRIC_INCOMPLETE" : "RUBRIC_POINTS_CONFLICT");
  }
  // The schema checks the row sum. Also require the actual image maximum,
  // even for a cached extraction that is internally consistent.
  if (sourceAudit.rubric && verifiedTotal !== undefined && sourceAudit.rubric.total_score !== verifiedTotal) {
    throw new Error("RUBRIC_TOTAL_MISMATCH");
  }
  if (sourceAudit.layout === "weightage" || sourceAudit.layout === "points_table") {
    return RubricSchema.parse(sourceAudit.rubric);
  }
  const table = !sourceAudit.rubric && verifiedTotal === undefined ? listedTable(rubricText) : undefined;
  const cacheRedis = options.cacheRedisOverride === undefined ? getOptionalCacheRedisClient() : options.cacheRedisOverride;
  const { cacheIdentity = null, requestId } = options;

  if (!cacheIdentity) {
    incrementCounter(cacheRedis, "rubric_cache_skipped_no_user");
  }

  // Whitespace normalization can merge different table layouts into one key.
  const cacheKey = cacheIdentity ? buildRubricCacheKey(table ? "listed-rows-v1|" + JSON.stringify(rubricText) : rubricText, cacheIdentity) : null;

  if (cacheRedis && cacheKey) {
    try {
      const cached = await cacheRedis.get(cacheKey);
      if (cached !== null && cached !== undefined) {
        // Upstash deserializes JSON by default; older clients may return a string.
        const parsedCached = parseExtraction(typeof cached === "string" ? JSON.parse(cached) : cached, table);
        if (parsedCached.success && (verifiedTotal === undefined || parsedCached.data.total_score === verifiedTotal)) {
          incrementCounter(cacheRedis, "rubric_cache_hit");
          console.info("RUBRIC_STRUCT_CACHE", {
            requestId,
            cacheHit: true,
            keyPrefix: cacheKey.slice(0, 32),
          });
          return parsedCached.data;
        }
      }

      incrementCounter(cacheRedis, "rubric_cache_miss");
      console.info("RUBRIC_STRUCT_CACHE", {
        requestId,
        cacheHit: false,
        keyPrefix: cacheKey.slice(0, 32),
      });
    } catch (cacheGetError) {
      console.warn("RUBRIC_STRUCT_CACHE_GET_FAILED", {
        requestId,
        reason: cacheGetError instanceof SyntaxError ? "invalid_json" : "redis_error",
        keyPrefix: cacheKey.slice(0, 32),
      });
      incrementCounter(cacheRedis, "rubric_cache_miss");
      // Ignore cache read errors and continue with model call.
    }
  }

  const extract = () => extractModelRubric(rubricText, requestId, options.modelCaller ?? callStructureModel, verifiedTotal, table);
  const rubric = sourceAudit.rubric ?? await (options.modelCaller ? extract() : observeRubricModelExtraction(extract));

  // Redis Lua cjson turns empty arrays into objects on a library metadata edit.
  if (rubric.adjustments?.length === 0) delete rubric.adjustments;
  if (cacheRedis && cacheKey) {
    try {
      await cacheRedis.set(cacheKey, JSON.stringify(rubric), { ex: RUBRIC_CACHE_TTL_SECONDS });
    } catch (cacheSetError) {
      const reason = classifyCacheSetFailure(cacheSetError);
      incrementCounter(cacheRedis, "rubric_cache_set_failed");
      console.warn("RUBRIC_STRUCT_CACHE_SET_FAILED", {
        requestId,
        reason,
        keyPrefix: cacheKey.slice(0, 32),
      });
      // Ignore cache write errors and return fresh model output.
    }
  }

  return rubric;
}

async function extractModelRubric(rubricText: string, requestId: string | undefined, modelCaller: typeof callStructureModel, verifiedTotal?: number, table?: ListedTable): Promise<Rubric> {
  const prompt = [
    "Extract rubric criteria from the text.",
    "Return JSON only, matching this schema exactly:",
    '{ "total_score": number, "criteria": [{ "name": "string", "max_score": number, "description": "string" }], "adjustments": [{ "name": "string", "kind": "deduction" | "bonus", "max_points": number, "description": "string" }] }',
    "Rules:",
    ...(table ? [
      "- Keep every scored row in printed order. For each name copy the exact row title without numbering or a trailing percentage. If a row has no title, copy a short unique phrase verbatim from that row. Preserve all scoring descriptors in the descriptions.",
      "- Report each printed maximum or percentage exactly as written (20% means max_score 20). Return the printed total_score even when the rows do not add up to it. Never fill gaps or rebalance the rows.",
    ] : []),
    ...(verifiedTotal === undefined ? [] : [
      `- The image total cell reads /${verifiedTotal}. Use ${verifiedTotal} as the raw maximum, separate from any course percentage. Count overlapping screenshot rows once and preserve each row's actual maximum even if the sum conflicts.`,
    ]),
    "- Include all identifiable scoring criteria. Numeric scoring structure determines whether a row is scored; its title alone does not.",
    "- In LMS tables, use the actual Points/Pts column for each criterion. A terminal '--', em dash, N/A or unscored Points cell means an outcome is non-scoring, even when its performance ratings or mastery threshold contain numbers. Keep those outcome requirements as supporting description text. Never turn their rating scale into base points.",
    "- A scored row remains a base criterion when its numeric Pts cell is included in the stated total, even if its prose casually says EXTRA CREDIT. Only separate a bonus when the scoring structure explicitly excludes it from the base total; do not use labels alone to override numeric cells.",
    "- A holistic grade-band rubric gives ONE overall grade across several unweighted dimensions. Extract one aggregate criterion with the shared maximum, retaining the dimensions and grade-band thresholds in its description. Never assign arbitrary equal weights to its dimensions or sum grade bands. Do not mistake a complete holistic scale for missing points.",
    "- General descriptions, completion checklists, yes/no declarations and assignment instructions have no extra points when a scored rubric is present. Fold their requirements into the scored descriptions without inventing weights.",
    "- A document may contain several independent scoring tables (for example Report, Presentation, and Q&A). Include their criteria once each, qualifying names by section when needed to keep names unique. A section subtotal or a course contribution percentage is not an overall raw-points total.",
    "- If explicit points tables are present, criteria must contain only their base scoring categories with their exact point weights. Their sum must equal the applicable overall raw-points total, if one is stated. Incorporate supporting assignment requirements into those descriptions, not extra point-bearing categories.",
    "- Total and subtotal rows summarize existing categories; never count them again as criteria. Performance-level columns describe alternative scores for the same criterion, not additional criteria or point weights.",
    "- Preserve explicit point weights and any stated overall raw-points total. Never rescale weights or change that overall total to hide a mismatch. Re-read the source to distinguish base categories, subtotals, performance levels, and adjustments before returning.",
    "- total_score is the stated overall raw-points base total for ALL extracted criteria (for example 100), excluding bonus and penalty points. If no overall raw-points total is stated, use the sum of the extracted base criterion weights. Do not add section-header denominators or mix course percentages with raw marks to invent an overall total. Preserve each row's explicit maximum even when a section heading has an inconsistent subtotal. Check the sum before returning.",
    "- Automatic deductions and optional bonus points are NOT base criteria and must never increase the base rubric total. Put them in adjustments, with a positive max_points magnitude and kind deduction or bonus. Include each rule once, even if repeated in the source.",
    "- Preserve each adjustment condition and any proof requirements in its description. Plagiarism or AI-use penalties requiring evidence must keep that requirement. Use adjustments: [] if there are no explicit point adjustments.",
    "- Assessment instructions and assignment requirements are valid criteria, even without points or a scoring table.",
    '- If the text contains no assessment criteria or requirements (for example, only a student essay), return { "criteria": [] }.',
    "- Do not invent criteria from an essay's topic, headings, claims, or citations.",
    "- Each criterion must include name, max_score, description.",
    "- Scored criteria need a positive numeric max_score. Keep explicitly zero-point requirements as supporting descriptions when scored criteria exist. When the source gives assessment criteria but no point values, infer from the stated scale or use 1; absence of points is not a zero-point rule.",
    "- If the source itself is incomplete or contradictory, preserve its actual visible base weights and applicable stated total. Do not invent missing rows or modify numeric values to pass validation. Do not mistake a section subtotal for the overall total.",
    "- description must be short and faithful.",
    "- No markdown. No extra keys. No extra text.",
    "",
    "Rubric text:",
    rubricText,
  ].join("\n");

  const startedAt = Date.now();
  let rubric: Rubric | undefined;
  let retryInstruction = "";
  let retryRequiresTotal = false;
  const prepareRetry = (issues: { code: string; path: string }[], result?: unknown): string => {
    console.warn("RUBRIC_OUTPUT_RETRY", { requestId, attempt: 1, issues });
    return [
      "", "", "Re-extract the complete rubric from the original text: the previous response failed validation.",
      `Invalid fields: ${JSON.stringify(issues)}.`,
      ...(result && typeof result === "object" && "criteria" in result && Array.isArray(result.criteria) ? [
        `Numeric diagnostics: ${JSON.stringify({ total: "total_score" in result && typeof result.total_score === "number" ? result.total_score : null, rowMaxima: result.criteria.map(row => row && typeof row === "object" && typeof row.max_score === "number" ? row.max_score : null), sum: result.criteria.reduce((sum: number, row: unknown) => sum + (row && typeof row === "object" && "max_score" in row && typeof row.max_score === "number" && Number.isFinite(row.max_score) ? row.max_score : 0), 0) })}.`,
      ] : []),
      "Return valid JSON with numeric point values, preserving the original base categories, explicit weights, stated total, and adjustment conditions.",
      "If a total or criterion maximum failed the positive-number check, distinguish unweighted criteria, explicitly unscored rows, and missing or unreadable scores. Never replace a source value with an invented award. A rubric with scored criteria needs positive base maxima. For genuine assessment criteria without a point scheme, apply the same default as above.",
      "Check that base criterion weights sum to the stated total. Do not include total/subtotal rows or alternative performance levels as extra criteria. Keep deductions and bonuses separate.",
      "For multiple independent scoring tables, distinguish their section subtotals and course percentages from an overall raw-points total. If no overall raw-points total is stated for all extracted criteria, sum their actual row maxima, not the section-header denominators. Never change explicit row weights to fit an inconsistent section heading.",
      "Do not invent criteria or weights, rescale explicit weights, or replace a stated total to make validation pass. Re-read the original source and return the complete corrected extraction.",
    ].join("\n");
  };
  for (let attempt = 0; !rubric && attempt < 2; attempt++) {
    let modelResult: unknown;
    try {
      modelResult = await modelCaller(prompt + retryInstruction, { startedAt });
    } catch (error) {
      if (error instanceof Error && error.message === "OPENAI_TIMEOUT") {
        throw error;
      }
      const invalidJson = error instanceof Error && error.message === "MODEL_JSON_PARSE_FAILED";
      if (invalidJson && attempt === 0) {
        retryInstruction = prepareRetry([{ code: "invalid_json", path: "" }]);
        continue;
      }
      const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
      // Never log provider error bodies: they can contain input text or credentials.
      console.error("RUBRIC_MODEL_CALL_FAILED", {
        requestId,
        reason: invalidJson ? "invalid_json" : "provider_error",
        ...(typeof status === "number" ? { upstreamStatus: status } : {}),
      });
      throw new Error("RUBRIC_MODEL_UNAVAILABLE");
    }
    if (modelResult && typeof modelResult === "object" && "source_validation" in modelResult) {
      // Model assertions (even with genuine quotes) cannot prove that a section
      // subtotal and an overall total share scope. Only the offline source audit
      // can classify an input problem; unsupported source claims stay technical.
      if (attempt === 0 && modelResult.source_validation) {
        retryInstruction = prepareRetry([{ code: "unsupported_source_signal", path: "source_validation" }], modelResult);
        continue;
      }
      if (modelResult.source_validation) throw new Error("RUBRIC_STRUCTURE_FAILED");
    }
    // Empty criteria is the model's explicit no-assessment signal. It may also
    // return total_score: 0/null; those fields must not turn guidance into a 500-like failure.
    if (modelResult && typeof modelResult === "object" && "criteria" in modelResult &&
        Array.isArray(modelResult.criteria) && modelResult.criteria.length === 0) {
      console.info("RUBRIC_CRITERIA_NOT_FOUND", { requestId });
      throw new Error("RUBRIC_CRITERIA_NOT_FOUND");
    }
    const parsed = parseExtraction(modelResult, table);
    if (parsed.success && verifiedTotal !== undefined && parsed.data.total_score !== verifiedTotal) {
      if (attempt === 1) throw new Error("RUBRIC_TOTAL_MISMATCH");
      retryInstruction = prepareRetry([{ code: "image_total_mismatch", path: "total_score" }], modelResult);
      continue;
    }
    if (parsed.success && (!retryRequiresTotal || parsed.data.total_score !== undefined)) {
      rubric = parsed.data;
      break;
    }
    // Legacy/first-pass rubrics may omit a total. After an explicit sum failure,
    // omission cannot establish that the extraction was actually reconciled.
    // Never fill the total or freeze the first model response's numeric value.
    if (parsed.success) {
      // The retry passed the schema but omitted the total required to reconcile the first attempt.
      throw new Error("RUBRIC_RETRY_TOTAL_MISSING");
    }
    const issues = parsed.error.issues.map(issue => ({ code: issue.code, path: issue.path.join(".") }));
    if (attempt === 0) {
      retryRequiresTotal = issues.length === 1 && issues[0].code === "custom" && issues[0].path === "total_score";
      retryInstruction = prepareRetry(issues, modelResult);
      if (retryRequiresTotal) retryInstruction += "\nThis retry must include an explicit numeric total_score. Re-read the source and verify the stated overall base total against the base criterion sum. If the source gives no overall total, report the sum of its base criterion weights. Do not omit it to bypass the mismatch. Do not change source weights or copy an incorrect previous total.";
      continue;
    }
    console.error("RUBRIC_SCHEMA_VALIDATION_FAILED", { requestId, issues });
    if (issues.length === 1 && issues[0].code === "custom" && issues[0].path === "total_score") {
      throw new Error("RUBRIC_TOTAL_MISMATCH");
    }
    throw new Error("RUBRIC_STRUCTURE_FAILED");
  }
  if (!rubric) throw new Error("RUBRIC_STRUCTURE_FAILED");
  return rubric;
}
