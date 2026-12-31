import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createCreditSessionToken, CREDIT_SESSION_COOKIE_NAME } from "../../../src/lib/creditSession.ts";
import { gradingFailureCode } from "../../../src/lib/gradingFailureCapture.ts";
import type { GradingFailureInput } from "../../../src/lib/gradingFailures.ts";
import { makePdf, makePositionedPdf } from "../../../lib/testFixtures/pdf.ts";
import { docxFixture } from "../../../lib/testFixtures/docx.ts";
import { scoreCell } from "../../../lib/testFixtures/imageRubric.ts";
import { ModelOutputError } from "../../../lib/modelOutput.ts";

const capturedFailures: GradingFailureInput[] = [];
mock.module("../../../src/lib/gradingFailureCapture.ts", { namedExports: {
  gradingFailureCode,
  queueGradingFailure: (input: GradingFailureInput) => { capturedFailures.push(input); },
} });

let failure: "rubric" | "missingCriteria" | "rubricProvider" | "rubricTimeout" | "rubricMismatchOnce" | "rubricRetryOmitsTotal" | "rubricMismatchAlways" | "rubricJsonOnce" | "rubricRetryTimeout" | "evaluation" | "timeout" | "finalization" | "negativeOnce" | "negativeAlways" | "adjustmentStrings" | "evaluationProvider" | "evaluationTruncated" | null = null;
let structureCalls = 0;
let rubricFailureCalls = 0;
let evaluationCalls = 0;
let negativeCalls = 0;
let structurePrompt = "";
let weightedFixture = false;
let imageRows: { name: string; max_score: number; description: string }[] | undefined;
let listedRows: typeof imageRows | undefined;
const rubric = { criteria: [{ name: "Thesis", max_score: 10, description: "Clarity" }] };
const evaluation = {
  summary: "Clear argument", top_improvements: ["Add evidence", "Add detail", "Revise conclusion"],
  criteria_scores: [{ name: "Thesis", score: 8, rationale: "Clear", estimated_range: [7, 9], feedback: "Add detail",
    detailed_breakdown: "The main claim is clear. Add a specific reason to support it." }],
};
const adjustmentRules = [
  { name: "Citations", kind: "deduction", max_points: 2, description: "Deduct 2 when the required citation is missing." },
  { name: "Reflection", kind: "bonus", max_points: 1, description: "Award 1 for the optional reflection." },
];
// Keep the real rubric parser/schema in the route test: a model response with one
// valid criterion previously failed here even though the mocked route passed.
mock.module("../../../lib/openai.ts", { namedExports: {
  callStructureModel: async (prompt: string) => {
    structurePrompt = prompt;
    structureCalls++;
    if (listedRows) return { criteria: listedRows, total_score: 100 };
    if (imageRows) return { criteria: imageRows, total_score: prompt.includes("TOTAL\n/50\n/30%") ? 50 : 150 };
    if (failure === "rubricProvider") throw new Error("upstream unavailable");
    if (failure === "rubricTimeout") throw new Error("OPENAI_TIMEOUT");
    if (failure === "missingCriteria") return { total_score: 0, criteria: [], adjustments: [] };
    if (failure === "rubricMismatchAlways" ||
        ((failure === "rubricMismatchOnce" || failure === "rubricRetryOmitsTotal" || failure === "rubricRetryTimeout") && rubricFailureCalls++ === 0)) {
      return { ...rubric, total_score: 20 };
    }
    if (failure === "rubricMismatchOnce") return { ...rubric, total_score: 10 };
    if (failure === "rubricRetryOmitsTotal") return rubric;
    if (failure === "rubricRetryTimeout") throw new Error("OPENAI_TIMEOUT");
    if (failure === "rubricJsonOnce" && rubricFailureCalls++ === 0) throw new Error("MODEL_JSON_PARSE_FAILED");
    if (failure === "adjustmentStrings") return { ...rubric, adjustments: adjustmentRules };
    return failure === "rubric" ? { criteria: [{ ...rubric.criteria[0], max_score: 0 }] } : rubric;
  },
  callEvaluationModel: async () => {
    evaluationCalls++;
    if (listedRows) return { ...evaluation, criteria_scores: listedRows.map(row => ({
      ...evaluation.criteria_scores[0], name: row.name, score: row.max_score * 0.8, estimated_range: [row.max_score * 0.6, row.max_score * 0.8],
    })) };
    if (imageRows) return { ...evaluation, criteria_scores: imageRows.map(row => ({
      ...evaluation.criteria_scores[0], name: row.name, score: 4, estimated_range: [3, 5],
    })) };
    if (weightedFixture) return { ...evaluation, criteria_scores: [
      { ...evaluation.criteria_scores[0], name: "Measurements", score: 12, estimated_range: [10, 13] },
      { ...evaluation.criteria_scores[0], name: "Explanation", score: 7, estimated_range: [6, 9] },
    ] };
    if (failure === "timeout") throw new Error("OPENAI_TIMEOUT");
    if (failure === "evaluation") throw new Error("EVALUATION_FAILED");
    if (failure === "evaluationProvider") throw Object.assign(new Error("private-provider-body private-api-key"), { status: 429 });
    if (failure === "evaluationTruncated") throw new ModelOutputError({ reason: "incomplete", responseStatus: "incomplete", incompleteReason: "max_output_tokens", hasText: true, hasRefusal: false });
    if (failure === "adjustmentStrings") return { ...evaluation, score_adjustments: [{ name: "Citations", points: "2", rationale: "The required citation is missing." }, { name: "Reflection", points: "1", rationale: "An optional reflection is supplied." }] };
    if (failure === "negativeAlways" || (failure === "negativeOnce" && negativeCalls++ === 0)) {
      return { ...evaluation, criteria_scores: [{ ...evaluation.criteria_scores[0], score: -5 }] };
    }
    return failure === "finalization" ? { ...evaluation, criteria_scores: [] } : evaluation;
  },
} });
const { POST } = await import("./route.ts");

test("grade reservations cover failure, retry, paid credits, strict access and successful recovery outages", async (t) => {
  const previousEnv = { ...process.env };
  const originalFetch = globalThis.fetch;
  process.env.ENTITLEMENT_SESSION_SECRET = "test-only";
  process.env.SUPABASE_URL = "https://supabase.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only";
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const calls: Array<{ name: string; body: Record<string, unknown> }> = [];
  let reserveStatus = "reserved";
  let confirmationFailures = 0;
  let releaseFails = false;
  let credits = 0;
  let pro = false;
  let visionResponse: unknown = { responses: [] };
  let visionStatus = 200;
  const visionPages: unknown[] = [];
  let visionCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith("https://vision.googleapis.com/")) {
      visionCalls++;
      return Response.json(visionPages.shift() ?? visionResponse, { status: visionStatus });
    }
    const name = url.split("/").pop()!;
    const body = JSON.parse(String(init?.body ?? "{}"));
    calls.push({ name, body });
    let result: unknown;
    if (name === "rubricheck_get_account_entitlement_by_email") result = pro ? { customer_id: "cus_test", email: "user@example.com", plan: "pro", status: "active", current_period_end: 9999999999 } : null;
    else if (name === "rubricheck_credit_balance") result = credits;
    else if (name === "rubricheck_reserve_free_evaluate") result = { status: reserveStatus, count: 1, remaining: 2 };
    else if (name === "rubricheck_settle_free_evaluate") {
      if ((body.p_succeeded && confirmationFailures-- > 0) || (!body.p_succeeded && releaseFails)) throw new Error("store unavailable");
      result = { allowed: true, remaining: body.p_succeeded ? 2 : 3 };
    } else if (name === "rubricheck_reserve_one_credit") result = credits > 0
      ? { reserved: true, balance_after: credits - 1, usage_event_id: "credit-event", lot_id: 1 }
      : { reserved: false, balance_after: 0, usage_event_id: null, lot_id: null };
    else if (name === "rubricheck_refund_credit_reservation") result = credits;
    else throw new Error("Unexpected fetch: " + url);
    return Response.json(result);
  };
  function request(mode = "standard", key = "retry-key", rubricText = "Thesis 10 points") {
    return new Request("https://example.com/api/grade", { method: "POST", headers: {
      "content-type": "application/json", "idempotency-key": key,
      cookie: CREDIT_SESSION_COOKIE_NAME + "=" + createCreditSessionToken({ email: "user@example.com" }),
    }, body: JSON.stringify({ mode, rubricText, assignmentText: "A clear argument with support." }) });
  }
  const settlements = () => calls.filter(c => c.name === "rubricheck_settle_free_evaluate");
  try {
    await t.test("numeric adjustment text returns a valid grade once within the same free or paid reservation", async () => {
      const source = "Thesis: 10 points. Deduct 2 points when the required citation is missing. Bonus 1 point for the optional reflection.";
      for (const paid of [false, true]) {
        calls.length = 0; capturedFailures.length = 0; failure = "adjustmentStrings";
        reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
        const beforeStructures = structureCalls, beforeEvaluations = evaluationCalls;
        const response = await POST(request("standard", "synthetic-adjustments", source));
        assert.equal(response.status, 200);
        const result = await response.json();
        assert.equal(result.score_calculation.rubric_total, 10);
        assert.equal(result.score_calculation.rubric_adjustment, -1);
        assert.deepEqual(result.overall_range, [60, 80]);
        assert.equal(structureCalls - beforeStructures, 1);
        assert.equal(evaluationCalls - beforeEvaluations, 1);
        assert.equal(capturedFailures.length, 0);
        assert.equal(calls.filter(call => call.name === (paid ? "rubricheck_reserve_one_credit" : "rubricheck_reserve_free_evaluate")).length, 1);
        assert.equal(calls.filter(call => call.name === "rubricheck_refund_credit_reservation").length, 0);
        if (!paid) { assert.equal(settlements().length, 1); assert.equal(settlements()[0].body.p_succeeded, true); }
      }
      reserveStatus = "reserved"; credits = 0; failure = null;
    });
    await t.test("evaluation failure diagnostics distinguish provider, invalid output and truncation without changing client or billing contracts", async () => {
      const diagnostics: unknown[][] = [];
      const errors = t.mock.method(console, "error", (...args: unknown[]) => diagnostics.push(args));
      const warnings = t.mock.method(console, "warn", (...args: unknown[]) => diagnostics.push(args));
      try {
        for (const paid of [false, true]) for (const [kind, expectedCode, expectedCalls] of [
          ["evaluationProvider", "EVALUATION_PROVIDER_FAILED", 1],
          ["negativeAlways", "EVALUATION_OUTPUT_INVALID", 2],
          ["evaluationTruncated", "EVALUATION_OUTPUT_TRUNCATED", 2],
        ] as const) {
          calls.length = 0; capturedFailures.length = 0; failure = kind;
          reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
          const before = evaluationCalls;
          const response = await POST(request());
          assert.equal(response.status, 500);
          const payload = await response.json();
          assert.equal(payload.code, "EVALUATION_FAILED", "archive subcodes must not change the client response contract");
          assert.equal(evaluationCalls - before, expectedCalls);
          assert.equal(capturedFailures.length, 1);
          assert.equal(capturedFailures[0].stage, "ai_evaluation");
          assert.equal(capturedFailures[0].code, expectedCode);
          assert.equal(calls.filter(call => call.name === (paid ? "rubricheck_reserve_one_credit" : "rubricheck_reserve_free_evaluate")).length, 1);
          if (paid) assert.equal(calls.filter(call => call.name === "rubricheck_refund_credit_reservation").length, 1);
          else { assert.equal(settlements().length, 1); assert.equal(settlements()[0].body.p_succeeded, false); }
        }
        assert.doesNotMatch(JSON.stringify(diagnostics), /private-provider-body|private-api-key/);
      } finally {
        errors.mock.restore(); warnings.mock.restore();
        reserveStatus = "reserved"; credits = 0; failure = null;
      }
    });
    await t.test("malformed multipart request returns input guidance without a grading failure", async () => {
      calls.length = 0; capturedFailures.length = 0; failure = null;
      const response = await POST(new Request("https://example.com/api/grade", {
        method: "POST",
        headers: { "content-type": "multipart/form-data" },
        body: "unparseable multipart body",
      }));
      assert.equal(response.status, 400);
      assert.equal((await response.json()).code, "INVALID_FORM_DATA");
      assert.equal(capturedFailures.length, 0);
      assert.equal(calls.length, 0);
    });
    for (const [kind, status, code] of [
      ["rubric", 503, "RUBRIC_STRUCTURE_FAILED"],
      ["rubricProvider", 503, "RUBRIC_MODEL_UNAVAILABLE"],
      ["rubricTimeout", 504, "OPENAI_TIMEOUT"],
      ["evaluation", 500, "EVALUATION_FAILED"],
      ["timeout", 504, "OPENAI_TIMEOUT"],
      ["finalization", 500, "EVALUATION_FAILED"],
    ] as const) {
      await t.test(kind + " failure releases free usage and reports restored remaining", async () => {
        calls.length = 0; capturedFailures.length = 0; failure = kind;
        const response = await POST(request());
        assert.equal(response.status, status);
        assert.equal((await response.json()).code, code);
        assert.equal(response.headers.get("x-ratelimit-remaining"), "3");
        assert.equal(settlements().length, 1);
        assert.equal(settlements()[0].body.p_succeeded, false);
        assert.ok(!calls.some(c => c.name === "rubricheck_reserve_one_credit"));
        assert.equal(capturedFailures.length, 1);
        assert.equal(capturedFailures[0].code, kind === "evaluation" ? "EVALUATION_PROVIDER_FAILED" : code);
        assert.equal(capturedFailures[0].inputs.rubricText, "Thesis 10 points");
        assert.equal(capturedFailures[0].inputs.assignmentText, "A clear argument with support.");
      });
    }
    await t.test("a single-criterion rubric grades successfully and confirms once on retry", async () => {
      calls.length = 0; capturedFailures.length = 0; failure = null;
      const response = await POST(request());
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-recovery-unavailable"), "1");
      assert.equal(settlements().length, 1);
      assert.equal(settlements()[0].body.p_succeeded, true);
      const payload = await response.json();
      assert.equal(payload.access_tier, "free");
      assert.deepEqual(payload.top_improvements, ["Add evidence"]);
      assert.deepEqual(payload.overall_range, [70, 90]);
      assert.equal(payload.criteria.length, 1);
      assert.equal(capturedFailures.length, 0);
      assert.equal(payload.score_calculation.mode_adjustment, 0);
    });
    await t.test("explicit weightage reaches grading with exact base maxima", async () => {
      calls.length = 0; capturedFailures.length = 0; failure = null;
      const source = [
        "Criteria and ratings", "(0) Not shown", "(1) Starting", "(2) Developing", "(3) Meets",
        "(4) Weightage Marks Total Marks",
        "1. Measurements", "Compare both trials.", "3.5 0",
        "2. Explanation", "Explain the variation.", "2.5 0",
        "Total marks (/24 marks) 0",
      ].join("\n");
      const beforeStructures = structureCalls, beforeEvaluations = evaluationCalls;
      weightedFixture = true;
      try {
        const response = await POST(request("standard", "weightage-rubric", source));
        assert.equal(response.status, 200);
        const result = await response.json();
        assert.deepEqual(result.criteria.map((row: {max_score:number}) => row.max_score), [14,10]);
        assert.equal(result.score_calculation.rubric_total, 24);
        assert.equal(structureCalls, beforeStructures);
        assert.equal(evaluationCalls, beforeEvaluations + 1);
        assert.equal(settlements().length, 1);
        assert.equal(settlements()[0].body.p_succeeded, true);
        assert.equal(capturedFailures.length, 0);
      } finally {
        weightedFixture = false;
      }
    });
    await t.test("pasted points table with a verified total reaches a result even when model extraction would mis-sum", async () => {
      calls.length = 0; capturedFailures.length = 0; failure = "rubricMismatchAlways";
      const beforeStructures = structureCalls;
      const sources = [
        "Criterion | Max points | Description\nThesis | 10 | State a clear argument.\nTotal | 10 |",
        "Criterion\tDescription\tMax points\nThesis\tState a clear argument.\t10\nTotal\t\t10",
        "Criterion | Description | Max points\nThesis | State a clear argument. | 10\nFormatting | Submit a legible copy. | 0\nTotal points: 10",
        "Criterion | Max points | Description\nThesis | 10 | State a clear argument.\nCover sheet | Not scored | Attach a cover sheet.\nTotal | 10 |",
        "Description | Criterion | Max points\nState a clear argument. | Thesis | 10\nTotal points: 10",
        "Max points | Description | Criterion\n10 | State a clear argument. | Thesis\nTotal points: 10",
        "| Max points | Criterion | Description |\n| 10 | Thesis | State a clear argument. |\n| 10 | Total | |",
        "| Description | Max points | Criterion |\n| State a clear argument. | 10 | Thesis |\n| | 10 | Total |",
      ];
      try {
        for (const [index, source] of sources.entries()) {
          calls.length = 0;
          const response = await POST(request("standard", "pasted-points-" + index, source));
          assert.equal(response.status, 200);
          const result = await response.json();
          assert.equal(result.score_calculation.rubric_total, 10);
          assert.equal(result.criteria[0].max_score, 10);
          assert.equal(structureCalls, beforeStructures);
          assert.equal(capturedFailures.length, 0);
          assert.equal(settlements().length, 1);
        }
      } finally { failure = null; }
    });
    await t.test("reordered columns with conflicting source totals stay on strict extraction and refund on persistent mismatch", async () => {
      const source = "Description | Criterion | Max points\nState a clear argument. | Thesis | 10\nTotal points: 15";
      try {
        for (const paid of [false, true]) {
          reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
          calls.length = 0; capturedFailures.length = 0; failure = "rubricMismatchAlways";
          const beforeStructures = structureCalls, beforeEvaluations = evaluationCalls;
          const response = await POST(request("standard", "reordered-conflict-" + paid, source));
          assert.equal(response.status, 503);
          assert.equal((await response.json()).details.reason, "model_total_mismatch");
          assert.equal(structureCalls, beforeStructures + 2);
          assert.equal(evaluationCalls, beforeEvaluations);
          assert.equal(capturedFailures.length, 1);
          assert.equal(capturedFailures[0].code, "RUBRIC_TOTAL_MISMATCH");
          if (paid) assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, 1);
          else {
            assert.equal(settlements().length, 1);
            assert.equal(settlements()[0].body.p_succeeded, false);
          }
        }
      } finally { reserveStatus = "reserved"; credits = 0; failure = null; }
    });
    await t.test("a retry that drops source rows cannot bypass a printed point conflict", async () => {
      const source = "Possible Points\nPoints Earned\nPlan\n5\nExecution\n10\nReview\n10\nTotal\n20";
      try {
        for (const paid of [false, true]) {
          reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
          calls.length = 0; capturedFailures.length = 0; failure = "rubricMismatchAlways";
          const prior = evaluationCalls;
          const res = await POST(request("standard", "check-points", source));
          assert.equal(res.status, 400);
          assert.deepEqual((await res.json()).details, { field: "rubric", reason: "points", weights: [5,10,10], total: 20 });
          assert.equal(capturedFailures.length, 0);
          assert.equal(evaluationCalls, prior);
          if (paid) assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, 1);
          else assert.deepEqual(settlements().map(s => s.body.p_succeeded), [false]);
          failure = "rubricMismatchOnce"; rubricFailureCalls = 0;
          assert.equal((await POST(request("standard", "incomplete-retry", source))).status, 400);
          assert.equal(evaluationCalls, prior);
        }
      } finally { reserveStatus = "reserved"; credits = 0; failure = null; }
    });
    await t.test("listed points and weights grade once with the original row maxima, stated total and a visible basis", async () => {
      const old = process.env.GOOGLE_CLOUD_VISION_API_KEY;
      try {
        process.env.GOOGLE_CLOUD_VISION_API_KEY = "synthetic";
        for (const layout of ["points", "percent", "images"]) for (const paid of [false, true]) {
          calls.length = 0; capturedFailures.length = 0; failure = null;
          reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
          const points = layout === "points";
          const weights = points ? [5,15,5,15,5,20,5,15,5,15] : [20,15,10,20,15,10];
          listedRows = weights.map((max_score, i) => ({ name: "Section " + (i + 1), max_score, description: "Provide supporting details." }));
          const titles = listedRows.map((row, i) => (i + 1) + ". " + row.name + " (" + row.max_score + "%)").join("\n");
          const levels = "Level 3\nExcellent support with multiple examples\nLevel 2\nAdequate support with one example\nLevel 1\nDeveloping support, more examples needed\nMarks";
          const source = points ? "Possible Points\nPoints Earned\n" + listedRows.map(row => row.name + "\n" + row.max_score).join("\n") + "\nTotal\n100" + (paid ? "\nNotes\nUse clear examples." : "")
            : "Criteria\n" + levels + "\n" + titles + "\nTOTAL 100";
          let req = request("standard", "listed-" + layout + paid, source);
          if (layout === "percent") {
            const form = new FormData();
            form.set("rubric", makePositionedPdf(source.split("\n").map((text, index) => ({ text, x: 50, y: 750 - index * 20 }))));
            form.set("assignmentText", "A clear argument with support.");
            req = new Request(req.url, { method: "POST", body: form, headers: { cookie: req.headers.get("cookie")!, "idempotency-key": "listed-pdf-" + paid } });
          } else if (layout === "images") {
            const form = new FormData();
            for (const [i, text] of ["Criteria\nTotal Marks 100\n" + titles, levels + "\nTOTAL\nFurther descriptors\n100"].entries()) {
              visionPages.push({ responses: [{ fullTextAnnotation: { text } }] });
              form.append("rubric", new File(["synthetic"], "rubric" + i + ".png", { type: "image/png" }));
            }
            form.set("assignmentText", "A clear argument with support.");
            req = new Request(req.url, { method: "POST", body: form, headers: { cookie: req.headers.get("cookie")!, "idempotency-key": "listed-img-" + paid } });
          }
          const beforeStructure = structureCalls, beforeEvaluation = evaluationCalls;
          const response = await POST(req);
          const result = await response.json();
          assert.equal(response.status, 200, JSON.stringify(result));
          assert.deepEqual(result.listed_basis, { unit: points ? "points" : "percent", stated_total: 100, listed_total: points ? 105 : 90 });
          assert.deepEqual(result.criteria.map((row: { max_score: number }) => row.max_score), weights);
          assert.deepEqual(result.overall_range, [60, 80]);
          assert.deepEqual(result.score_calculation.criteria_range_sum, points ? [63, 84] : [54, 72]);
          assert.equal(result.score_calculation.rubric_total, points ? 105 : 90);
          assert.equal(structureCalls - beforeStructure, 1);
          assert.equal(evaluationCalls - beforeEvaluation, 1);
          assert.equal(capturedFailures.length, 0);
          assert.equal(calls.filter(call => call.name === (paid ? "rubricheck_reserve_one_credit" : "rubricheck_reserve_free_evaluate")).length, 1);
          assert.equal(calls.filter(call => call.name === "rubricheck_refund_credit_reservation").length, 0);
          if (!paid) assert.deepEqual(settlements().map(s => s.body.p_succeeded), [true]);
        }
      } finally {
        if (old === undefined) delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
        else process.env.GOOGLE_CLOUD_VISION_API_KEY = old;
        listedRows = undefined; visionPages.length = 0; reserveStatus = "reserved"; credits = 0;
      }
    });
    await t.test("image totals are checked against pixels before grading once, for single and split uploads", async () => {
      const old = process.env.GOOGLE_CLOUD_VISION_API_KEY;
      try {
        process.env.GOOGLE_CLOUD_VISION_API_KEY = "synthetic";
        for (const paid of [false, true]) for (const glyph of ["slash", "one"] as const) {
          calls.length = 0; capturedFailures.length = 0; failure = null;
          reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
          const maximum = glyph === "slash" ? 5 : 15;
          imageRows = Array.from({ length: 10 }, (_, i) => ({ name: "Dimension " + (i + 1), max_score: maximum, description: "Explain with evidence." }));
          const header = "CRITERIA\nPoor (1)\nFair (2)\nGood (3)\nStrong (4)\nExcellent (5)\nMARKS\n";
          const rows = imageRows.map(row => row.name + " " + row.description + " (" + maximum + " marks)");
          const pages = paid ? [rows.slice(0, 4), rows.slice(4)] : [rows];
          const { image, textAnnotations } = await scoreCell(glyph);
          const form = new FormData();
          for (const [i, page] of pages.entries()) {
            const last = i === pages.length - 1;
            const text = header + page.join("\n") + (last ? "\nTOTAL\n150\n/30%" : "");
            visionPages.push({ responses: [{ fullTextAnnotation: { text }, textAnnotations: last ? textAnnotations : [] }] });
            form.append("rubric", new File([new Uint8Array(image)], "page-" + i + ".png", { type: "image/png" }));
          }
          form.set("assignmentText", "A clear argument with support.");
          const req = request();
          const beforeVision = visionCalls, beforeStructure = structureCalls, beforeEvaluation = evaluationCalls;
          const response = await POST(new Request(req.url, { method: "POST", body: form, headers: {
            cookie: req.headers.get("cookie")!, "idempotency-key": "score-cell-" + glyph + paid,
          } }));
          assert.equal(response.status, 200);
          const result = await response.json();
          assert.equal(result.score_calculation.rubric_total, maximum * 10);
          assert.deepEqual(result.criteria.map((row: { max_score: number }) => row.max_score), Array(10).fill(maximum));
          assert.ok(structurePrompt.includes("TOTAL\n" + (glyph === "slash" ? "/50" : "150") + "\n/30%"));
          assert.equal(visionCalls - beforeVision, pages.length);
          assert.equal(structureCalls - beforeStructure, 1);
          assert.equal(evaluationCalls - beforeEvaluation, 1);
          assert.equal(capturedFailures.length, 0);
          assert.equal(calls.filter(call => call.name === (paid ? "rubricheck_reserve_one_credit" : "rubricheck_reserve_free_evaluate")).length, 1);
          assert.equal(calls.filter(call => call.name === "rubricheck_refund_credit_reservation").length, 0);
          if (!paid) assert.deepEqual(settlements().map(call => call.body.p_succeeded), [true]);
        }
      } finally {
        if (old === undefined) delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
        else process.env.GOOGLE_CLOUD_VISION_API_KEY = old;
        imageRows = undefined; visionPages.length = 0; reserveStatus = "reserved"; credits = 0;
      }
    });
    await t.test("a single image showing only the first marks row prompts for more pages without grading or charging", async () => {
      const old = process.env.GOOGLE_CLOUD_VISION_API_KEY;
      const source = "Project (2-4 pages) | Total Marks: 80\nAssessment Criteria\n1. Evidence\nselection\nDescription\nUse a source.\nExplain its relevance.\nMarks\n12";
      try {
        process.env.GOOGLE_CLOUD_VISION_API_KEY = "synthetic";
        visionResponse = { responses: [{ fullTextAnnotation: { text: source } }] };
        failure = "rubricMismatchAlways";
        for (const paid of [false, true]) {
          calls.length = 0; capturedFailures.length = 0;
          reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
          const beforeStructures = structureCalls, beforeEvaluations = evaluationCalls;
          const form = new FormData();
          form.set("rubric", new File(["synthetic"], "first.png", { type: "image/png" }));
          form.set("assignmentText", "Private assignment text.");
          const req = request();
          const res = await POST(new Request(req.url, { method: "POST", body: form, headers: {
            cookie: req.headers.get("cookie")!, "idempotency-key": "first-page-" + paid, "x-rubric-review": "text",
          } }));
          assert.equal(res.status, 400);
          const payload = await res.json();
          assert.equal(payload.code, "RUBRIC_INCOMPLETE");
          assert.deepEqual(payload.details, { field: "rubric", reason: "first_row_only", weights: [12], total: 80 });
          assert.equal(structureCalls, beforeStructures);
          assert.equal(evaluationCalls, beforeEvaluations);
          assert.equal(capturedFailures.length, 0);
          assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, paid ? 1 : 0);
          if (!paid) assert.deepEqual(settlements().map(c => c.body.p_succeeded), [false]);
        }
      } finally {
        if (old === undefined) delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
        else process.env.GOOGLE_CLOUD_VISION_API_KEY = old;
        failure = null; visionResponse = { responses: [] }; reserveStatus = "reserved"; credits = 0;
      }
    });
    await t.test("only this request's uploaded rubric text is editable on explicit opt-in", async () => {
      const source = "Criteria\nPoor (1)\nFair (2)\nGood (3)\nMarks\nReasoning\nPresentation\nTotal\n136\n/20%";
      const old = process.env.GOOGLE_CLOUD_VISION_API_KEY;
      try {
        process.env.GOOGLE_CLOUD_VISION_API_KEY = "synthetic";
        visionResponse = { responses: [{ fullTextAnnotation: { text: source } }] };
        failure = "rubricMismatchAlways";
        for (const optIn of [false, true]) {
          const form = new FormData();
          form.set("rubric", new File(["synthetic"], "table.png", { type: "image/png" }));
          form.set("assignmentText", "Private assignment must never be returned.");
          const req = request();
          const res = await POST(new Request(req.url, { method: "POST", body: form, headers: {
            cookie: req.headers.get("cookie")!, "idempotency-key": "verify-" + optIn,
            ...(optIn ? { "x-rubric-review": "text" } : {}),
          } }));
          assert.equal(res.status, 400);
          assert.match(res.headers.get("cache-control") ?? "", /no-store/);
          const payload = await res.json();
          assert.equal(payload.code, "RUBRIC_POINTS_CONFLICT");
          assert.deepEqual(payload.details, { field: "rubric", reason: "image_total", total: 136,
            ...(optIn ? { extractedRubric: source } : {}) });
          assert.ok(!JSON.stringify(payload).includes("Private assignment"));
        }
      } finally {
        if (old === undefined) delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
        else process.env.GOOGLE_CLOUD_VISION_API_KEY = old;
        failure = null; visionResponse = { responses: [] };
      }
    });
    await t.test("source-proven missing rows and contradictory totals release free/paid usage without model calls or archiving", async () => {
      const sources = [
        ["RUBRIC_INCOMPLETE", "Criterion\nScore\nEvidence\n/2\nOrganization\n/3\nOverall Score\n/20"],
        ["RUBRIC_POINTS_CONFLICT", "Total points for this paper is 12 points\nMaximum points\n1\nEvidence\n4\n2\nOrganization\n4\nTotal\n8"],
      ];
      for (const paid of [false, true]) for (const [code, source] of sources) {
        calls.length = 0; capturedFailures.length = 0; failure = null;
        reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
        const beforeStructures = structureCalls, beforeEvaluations = evaluationCalls;
        const response = await POST(request("standard", "source-error", source));
        assert.equal(response.status, 400);
        const payload = await response.json();
        assert.equal(payload.code, code);
        assert.equal(payload.details.field, "rubric");
        assert.equal(structureCalls, beforeStructures);
        assert.equal(evaluationCalls, beforeEvaluations);
        assert.equal(capturedFailures.length, 0);
        if (paid) {
          assert.equal(response.headers.get("x-credits-balance"), "5");
          assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, 1);
        } else {
          assert.equal(response.headers.get("x-ratelimit-remaining"), "3");
          assert.equal(settlements().length, 1);
          assert.equal(settlements()[0].body.p_succeeded, false);
        }
        const corrected = await POST(request("standard", "source-corrected"));
        assert.equal(corrected.status, 200);
        assert.equal(evaluationCalls, beforeEvaluations + 1);
      }
      reserveStatus = "reserved"; credits = 0;
    });
    await t.test("rubric output recovery shares one free or paid reservation and never archives a recovered attempt", async () => {
      for (const paid of [false, true]) {
        reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
        for (const kind of ["rubricMismatchOnce", "rubricRetryOmitsTotal", "rubricMismatchAlways", "rubricJsonOnce", "rubricRetryTimeout"] as const) {
          calls.length = 0; capturedFailures.length = 0; rubricFailureCalls = 0; failure = kind;
          const previousStructures = structureCalls;
          const previousEvaluations = evaluationCalls;
          const persistent = kind === "rubricMismatchAlways" || kind === "rubricRetryOmitsTotal" || kind === "rubricRetryTimeout";
          const response = await POST(request());
          assert.equal(response.status, kind === "rubricRetryTimeout" ? 504 : persistent ? 503 : 200);
          const payload = await response.json();
          if (persistent) assert.equal(payload.code, kind === "rubricRetryTimeout" ? "OPENAI_TIMEOUT" : "RUBRIC_STRUCTURE_FAILED");
          else assert.equal(payload.criteria[0].max_score, 10);
          assert.equal(structureCalls - previousStructures, 2);
          assert.equal(evaluationCalls - previousEvaluations, persistent ? 0 : 1);
          const reservationName = paid ? "rubricheck_reserve_one_credit" : "rubricheck_reserve_free_evaluate";
          assert.equal(calls.filter(call => call.name === reservationName).length, 1);
          if (paid) assert.equal(calls.filter(call => call.name === "rubricheck_refund_credit_reservation").length, persistent ? 1 : 0);
          else {
            assert.equal(settlements().length, 1);
            assert.equal(settlements()[0].body.p_succeeded, !persistent);
          }
          assert.equal(capturedFailures.length, persistent ? 1 : 0);
          if (persistent) assert.equal(capturedFailures[0].stage, "rubric_structuring");
          if (kind === "rubricMismatchAlways" || kind === "rubricRetryOmitsTotal") {
            assert.equal(capturedFailures[0].code, kind === "rubricRetryOmitsTotal"
              ? "RUBRIC_RETRY_TOTAL_MISSING" : "RUBRIC_TOTAL_MISMATCH");
            assert.equal(payload.details.reason, "model_total_mismatch");
          }
        }
      }
      reserveStatus = "reserved"; credits = 0; failure = null;
    });
    await t.test("invalid model output recovers within one free or paid reservation; repeated failure refunds", async () => {
      for (const paid of [false, true]) {
        reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
        for (const persistent of [false, true]) {
          calls.length = 0; capturedFailures.length = 0; negativeCalls = 0;
          failure = persistent ? "negativeAlways" : "negativeOnce";
          const before = evaluationCalls;
          const response = await POST(request());
          assert.equal(response.status, persistent ? 500 : 200);
          assert.equal(evaluationCalls - before, 2);
          const reservationName = paid ? "rubricheck_reserve_one_credit" : "rubricheck_reserve_free_evaluate";
          assert.equal(calls.filter(c => c.name === reservationName).length, 1);
          if (paid) assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, persistent ? 1 : 0);
          else {
            assert.equal(settlements().length, 1);
            assert.equal(settlements()[0].body.p_succeeded, !persistent);
          }
          assert.equal(capturedFailures.length, persistent ? 1 : 0);
        }
      }
      reserveStatus = "reserved"; credits = 0; failure = null;
    });
    await t.test("no criteria gives input guidance, releases free/paid reservations, and permits a corrected retry", async () => {
      for (const paid of [false, true]) {
        calls.length = 0; capturedFailures.length = 0; failure = "missingCriteria";
        reserveStatus = paid ? "exhausted" : "reserved"; credits = paid ? 5 : 0;
        const previousEvaluations = evaluationCalls;
        const response = await POST(request());
        assert.equal(response.status, 400);
        const payload = await response.json();
        assert.equal(payload.code, "RUBRIC_CRITERIA_NOT_FOUND");
        assert.equal(payload.details.field, "rubric");
        assert.match(payload.message, /swapped/);
        assert.equal(evaluationCalls, previousEvaluations);
        assert.equal(capturedFailures.length, 0, "input validation does not archive student originals again");
        if (paid) {
          assert.equal(response.headers.get("x-credits-balance"), "5");
          assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, 1);
        } else {
          assert.equal(response.headers.get("x-ratelimit-remaining"), "3");
          assert.equal(settlements().length, 1);
          assert.equal(settlements()[0].body.p_succeeded, false);
        }
        failure = null;
        assert.equal((await POST(request())).status, 200);
      }
      reserveStatus = "reserved"; credits = 0;
    });
    await t.test("confirmation response loss retries the same reservation and preserves result", async () => {
      calls.length = 0; confirmationFailures = 1;
      assert.equal((await POST(request())).status, 200);
      assert.equal(settlements().length, 2);
      assert.deepEqual(settlements()[0].body, settlements()[1].body);
    });
    await t.test("confirmation outage cannot turn a valid evaluation into a failure", async () => {
      calls.length = 0; confirmationFailures = 2;
      assert.equal((await POST(request())).status, 200);
      assert.ok(settlements().every(c => c.body.p_succeeded === true));
    });
    await t.test("pending or completed duplicate never consumes purchased credits", async () => {
      credits = 5;
      for (reserveStatus of ["pending", "succeeded"]) {
        calls.length = 0;
        assert.equal((await POST(request())).status, 409);
        assert.equal(settlements().length, 0);
        assert.ok(!calls.some(c => c.name === "rubricheck_reserve_one_credit"));
      }
    });
    await t.test("purchased credit failures still refund and restore the balance header", async () => {
      calls.length = 0; reserveStatus = "exhausted"; failure = "evaluation";
      const response = await POST(request());
      assert.equal(response.status, 500);
      assert.equal(response.headers.get("x-credits-balance"), "5");
      assert.equal(calls.filter(c => c.name === "rubricheck_refund_credit_reservation").length, 1);
      assert.equal(settlements().length, 0);
    });
    await t.test("purchased credit success is not refunded", async () => {
      calls.length = 0; failure = null;
      const response = await POST(request());
      assert.equal(response.status, 200);
      const payload = await response.json();
      assert.equal(payload.access_tier, "topup");
      assert.deepEqual(payload.top_improvements, evaluation.top_improvements);
      assert.ok(!calls.some(c => c.name === "rubricheck_refund_credit_reservation"));
    });
    await t.test("strict mode rejection reserves nothing", async () => {
      calls.length = 0; credits = 0; reserveStatus = "reserved";
      assert.equal((await POST(request("strict"))).status, 403);
      assert.ok(!calls.some(c => c.name.includes("reserve")));
    });
    await t.test("unsupported upload returns field guidance before reservation without archiving originals", async () => {
      calls.length = 0; capturedFailures.length = 0;
      const form = new FormData();
      form.set("rubric", new File(["unparseable"], "rubric.xyz"));
      form.set("assignmentText", "A clear argument.");
      const req = request();
      const response = await POST(new Request(req.url, { method: "POST", headers: { cookie: req.headers.get("cookie")! }, body: form }));
      assert.equal(response.status, 400);
      assert.ok(!calls.some(c => c.name.includes("reserve")));
      const payload = await response.json();
      assert.equal(payload.code, "UNSUPPORTED_FILE_TYPE");
      assert.equal(payload.details.field, "rubric");
      assert.equal(capturedFailures.length, 0);
    });
    await t.test("organization-protected DOCX gives actionable guidance without billing or diagnostic retention", async () => {
      calls.length = 0; capturedFailures.length = 0; failure = null;
      const protectedBytes = Buffer.concat([Buffer.from([0]), Buffer.from("MSMAMARPCRYPT\0\0AES/CBC/NoPadding"), Buffer.alloc(32)]);
      const form = new FormData();
      form.set("rubricText", "Thesis 10 points");
      form.set("assignment", new File([protectedBytes], "managed.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }));
      const req = request();
      const response = await POST(new Request(req.url, { method: "POST", headers: { cookie: req.headers.get("cookie")! }, body: form }));
      assert.equal(response.status, 400);
      const payload = await response.json();
      assert.equal(payload.code, "PROTECTED_FILE");
      assert.equal(payload.details.field, "assignment");
      assert.match(payload.message, /Export an unprotected DOCX or TXT/);
      assert.ok(!calls.some(c => c.name.includes("reserve")));
      assert.equal(capturedFailures.length, 0, "expected protected input must not enter the failure inbox");
    });
    await t.test("external DOCX image gives export guidance without billing or diagnostic retention", async () => {
      calls.length = 0; capturedFailures.length = 0; failure = null;
      const form = new FormData();
      form.set("rubric", await docxFixture(["Thesis: 10 points", { image: "unused external image", external: true }]));
      form.set("assignmentText", "A clear argument.");
      const req = request();
      const logged: unknown[][] = [];
      const originalConsoleError = console.error;
      console.error = (...args: unknown[]) => { logged.push(args); };
      const response = await POST(new Request(req.url, { method: "POST", headers: { cookie: req.headers.get("cookie")! }, body: form }))
        .finally(() => { console.error = originalConsoleError; });
      assert.equal(response.status, 400);
      const payload = await response.json();
      assert.equal(payload.code, "EXTERNAL_DOCX_IMAGE");
      assert.equal(payload.details.field, "rubric");
      assert.match(payload.message, /images embedded/);
      assert.ok(!calls.some(c => /reserve|settle|refund/.test(c.name)));
      assert.equal(capturedFailures.length, 0);
      assert.equal(logged.length, 0, "expected upload guidance must not produce runtime error logs");
    });
    await t.test("OCR failures do not charge, retain originals, and retry successfully with one or multiple images", async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = "test-only";
      failure = null; reserveStatus = "reserved"; credits = 5;
      const imageRequest = (count = 1) => {
        const form = new FormData();
        form.set("rubricText", "Thesis 10 points");
        for (let i = 0; i < count; i++) form.append("assignment", new File(["synthetic image " + i], `page-${i}.png`, { type: "image/png" }));
        const req = request();
        return new Request(req.url, { method: "POST", headers: { cookie: req.headers.get("cookie")!, "idempotency-key": "image-retry" }, body: form });
      };
      for (const [status, body, expectedCode] of [
        [400, { error: { details: [{ reason: "API_KEY_INVALID" }] } }, "OCR_UNAVAILABLE"],
        [200, { responses: [{ error: { code: 3 } }] }, "FILE_PARSE_FAILED"],
        [200, { responses: [{ error: { code: 8 } }] }, "OCR_UNAVAILABLE"],
      ] as const) {
        calls.length = 0; capturedFailures.length = 0; visionStatus = status; visionResponse = body;
        const response = await POST(imageRequest());
        assert.equal(response.status, expectedCode === "OCR_UNAVAILABLE" ? 503 : 400);
        const payload = await response.json();
        assert.equal(payload.code, expectedCode);
        assert.equal(payload.details.field, "assignment");
        assert.ok(!calls.some(c => /reserve|settle|refund/.test(c.name)));
        assert.equal(capturedFailures.length, 1);
        assert.equal(capturedFailures[0].stage, "file_parsing");
        assert.equal(capturedFailures[0].code, expectedCode);
        assert.equal(await capturedFailures[0].files[0].file.text(), "synthetic image 0");
      }
      visionStatus = 200;
      for (const count of [1, 2]) {
        calls.length = 0; capturedFailures.length = 0;
        visionResponse = { responses: [{ fullTextAnnotation: { text: count === 1 ? "A well supported synthetic assignment. ".repeat(10) : "One short image page." } }] };
        const response = await POST(imageRequest(count));
        assert.equal(response.status, 200);
        assert.equal((await response.json()).criteria.length, 1);
        assert.equal(settlements().length, 1);
        assert.equal(settlements()[0].body.p_succeeded, true);
        assert.equal(capturedFailures.length, 0);
      }
      credits = 0;
    });
    await t.test("DOCX rubric images reach grading; OCR outages never charge for a cover-only extraction", async () => {
      process.env.GOOGLE_CLOUD_VISION_API_KEY = "test-only";
      failure = null; reserveStatus = "reserved"; credits = 0;
      const file = await docxFixture(["Course cover sheet", { image: "synthetic rubric table" }]);
      const docxRequest = () => {
        const form = new FormData();
        form.set("rubric", file);
        form.set("assignmentText", "A clear argument with evidence.");
        const req = request();
        return new Request(req.url, { method: "POST", headers: { cookie: req.headers.get("cookie")! }, body: form });
      };
      calls.length = 0; capturedFailures.length = 0;
      visionStatus = 503; visionResponse = { error: { code: 503 } };
      const before = structureCalls;
      const failed = await POST(docxRequest());
      assert.equal(failed.status, 503);
      assert.equal((await failed.json()).code, "OCR_UNAVAILABLE");
      assert.equal(structureCalls, before);
      assert.ok(!calls.some(c => /reserve|settle|refund/.test(c.name)));
      assert.equal(capturedFailures.length, 1);
      assert.equal(capturedFailures[0].files[0].file.name, "synthetic.docx");
      calls.length = 0; capturedFailures.length = 0;
      visionStatus = 200; visionResponse = { responses: [{ fullTextAnnotation: { text: "Thesis: 10 points. State a clear argument." } }] };
      const response = await POST(docxRequest());
      assert.equal(response.status, 200);
      assert.match(structurePrompt, /Course cover sheet[\s\S]*Thesis: 10 points/);
      assert.equal((await response.json()).criteria.length, 1);
      assert.equal(settlements().length, 1);
      assert.equal(settlements()[0].body.p_succeeded, true);
      assert.equal(capturedFailures.length, 0);
    });
    await t.test("a readable tiny rubric grades while an unreadable thumbnail gets guidance without billing or retention", async () => {
      failure = null; reserveStatus = "reserved"; credits = 0;
      process.env.GOOGLE_CLOUD_VISION_API_KEY = "test-only";
      visionStatus = 200;
      const shortRubric = "Thesis: 10 points. State a clear argument and support it with relevant evidence.";
      assert.ok(shortRubric.length < 200);
      const tinyPng = Buffer.alloc(24);
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(tinyPng);
      tinyPng.writeUInt32BE(105, 16);
      tinyPng.writeUInt32BE(70, 20);
      const rubricImageRequest = () => {
        const form = new FormData();
        form.set("rubric", new File([tinyPng], "short-rubric.png", { type: "image/png" }));
        form.set("assignmentText", "A clear argument with support.");
        const req = request();
        return new Request(req.url, { method: "POST", headers: { cookie: req.headers.get("cookie")! }, body: form });
      };
      calls.length = 0; capturedFailures.length = 0;
      visionResponse = { responses: [{ fullTextAnnotation: { text: shortRubric } }] };
      const previousStructures = structureCalls;
      const previousEvaluations = evaluationCalls;
      const response = await POST(rubricImageRequest());
      assert.equal(response.status, 200);
      assert.equal((await response.json()).criteria[0].name, "Thesis");
      assert.equal(structureCalls - previousStructures, 1);
      assert.equal(evaluationCalls - previousEvaluations, 1);
      assert.equal(calls.filter(call => call.name === "rubricheck_reserve_free_evaluate").length, 1);
      assert.equal(settlements().length, 1);
      assert.equal(settlements()[0].body.p_succeeded, true);
      assert.equal(capturedFailures.length, 0);
      for (const unusable of ["", " \n\t ", "!?".repeat(150)]) {
        calls.length = 0; capturedFailures.length = 0;
        visionResponse = { responses: [{ fullTextAnnotation: { text: unusable } }] };
        const beforeStructures = structureCalls;
        const beforeEvaluations = evaluationCalls;
        const rejected = await POST(rubricImageRequest());
        assert.equal(rejected.status, 400);
        const payload = await rejected.json();
        assert.equal(payload.code, "IMAGE_TOO_SMALL");
        assert.equal(payload.details.field, "rubric");
        assert.match(payload.message, /1024x768/);
        assert.equal(structureCalls, beforeStructures);
        assert.equal(evaluationCalls, beforeEvaluations);
        assert.ok(!calls.some(call => /reserve|settle|refund/.test(call.name)));
        assert.equal(capturedFailures.length, 0);
      }
    });
    await t.test("scanned PDF uses OCR before billing and preserves service error classification", async () => {
      failure = null; reserveStatus = "reserved"; credits = 0;
      process.env.GOOGLE_CLOUD_VISION_API_KEY = "test-only";
      const pdfRequest = () => {
        const form = new FormData();
        form.set("rubric", makePdf(["", ""]));
        form.set("assignmentText", "A clear argument.");
        return new Request(request().url, { method: "POST", headers: { cookie: request().headers.get("cookie")! }, body: form });
      };
      calls.length = 0; capturedFailures.length = 0;
      visionStatus = 403; visionResponse = { error: { details: [{ reason: "API_KEY_SERVICE_BLOCKED" }] } };
      const unavailable = await POST(pdfRequest());
      assert.equal(unavailable.status, 503);
      assert.equal((await unavailable.json()).code, "OCR_UNAVAILABLE");
      assert.ok(!calls.some(c => /reserve|settle|refund/.test(c.name)));
      assert.equal(capturedFailures[0].stage, "file_parsing");
      calls.length = 0; capturedFailures.length = 0;
      visionStatus = 200;
      visionResponse = { responses: [{ responses: [1, 2].map(pageNumber => ({ context: { pageNumber }, fullTextAnnotation: { text: "Synthetic rubric criteria and descriptions. ".repeat(8) } })) }] };
      const response = await POST(pdfRequest());
      assert.equal(response.status, 200);
      assert.equal((await response.json()).criteria.length, 1);
      assert.equal(settlements().length, 1);
      assert.equal(settlements()[0].body.p_succeeded, true);
      assert.equal(capturedFailures.length, 0);
    });
    await t.test("diagnostics preserve exact text and exclude validation and quota rejections", async () => {
      capturedFailures.length = 0; failure = "rubric";
      const original = request();
      const text = "  An original draft.\r\n\n";
      await POST(new Request(original.url, { method: "POST", headers: original.headers, body: JSON.stringify({ rubricText: "Thesis 10 points", assignmentText: text }) }));
      assert.equal(capturedFailures[0].inputs.assignmentText, text);
      capturedFailures.length = 0;
      await POST(new Request(original.url, { method: "POST", headers: original.headers, body: "{}" }));
      reserveStatus = "exhausted"; credits = 0;
      await POST(request());
      assert.equal(capturedFailures.length, 0);
      reserveStatus = "reserved";
    });
    await t.test("failed release preserves the original model error", async () => {
      calls.length = 0; releaseFails = true; failure = "timeout";
      const response = await POST(request());
      assert.equal(response.status, 504);
      assert.equal((await response.json()).code, "OPENAI_TIMEOUT");
      releaseFails = false;
    });
    await t.test("Pro success and failure never reserve free usage or credits", async () => {
      pro = true;
      for (failure of [null, "evaluation"] as const) {
        calls.length = 0;
        assert.equal((await POST(request())).status, failure ? 500 : 200);
        assert.ok(!calls.some(c => c.name.includes("reserve") || c.name.includes("settle")));
      }
      pro = false;
    });
    await t.test("same request key is stable across retries and changes with inputs", async () => {
      calls.length = 0; reserveStatus = "reserved"; failure = "evaluation";
      await POST(request()); await POST(request());
      const reservations = calls.filter(c => c.name === "rubricheck_reserve_free_evaluate");
      assert.equal(reservations[0].body.p_request_key, reservations[1].body.p_request_key);
      assert.notEqual(reservations[0].body.p_reservation_id, reservations[1].body.p_reservation_id);
      await POST(request("standard", "new-attempt"));
      assert.notEqual(reservations[0].body.p_request_key, calls.filter(c => c.name === "rubricheck_reserve_free_evaluate")[2].body.p_request_key);
    });
    await t.test("real exhaustion keeps the existing upgrade response", async () => {
      calls.length = 0; reserveStatus = "exhausted";
      const response = await POST(request());
      assert.equal(response.status, 429);
      assert.equal((await response.json()).code, "FREE_LIMIT_REACHED");
    });
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previousEnv)) delete process.env[key];
    Object.assign(process.env, previousEnv);
  }
});
