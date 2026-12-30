import assert from "node:assert/strict";
import test from "node:test";
import { RubricSchema } from "./schema";

import {
  RUBRIC_CACHE_TTL_SECONDS,
  RUBRIC_CACHE_VERSION,
  hashNormalizedEmail,
  structureRubric,
} from "./rubricStructuring";

type RedisStub = {
  store: Map<string, string>;
  getCalls: string[];
  setCalls: Array<{ key: string; value: string; options?: { ex?: number } }>;
  incrCalls: string[];
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, options?: { ex?: number }) => Promise<string>;
  incr: (key: string) => Promise<number>;
};

function createRedisStub(): RedisStub {
  const store = new Map<string, string>();
  const getCalls: string[] = [];
  const setCalls: Array<{ key: string; value: string; options?: { ex?: number } }> = [];
  const incrCalls: string[] = [];

  return {
    store,
    getCalls,
    setCalls,
    incrCalls,
    async get(key: string) {
      getCalls.push(key);
      return store.get(key) ?? null;
    },
    async set(key: string, value: string, options?: { ex?: number }) {
      setCalls.push({ key, value, options });
      store.set(key, value);
      return "OK";
    },
    async incr(key: string) {
      incrCalls.push(key);
      return 1;
    },
  };
}

test("a mixed numbering style keeps the final weighted criterion in the full rubric", async () => {
  const source = "Criteria\nLevel 3\nLevel 2\nLevel 1\nMarks\n1. Methods (30%)\n2. Evidence (30%)\n3. Conclusions (30%)\nReferences (10%)\nTotal 100";
  const criteria = ["Methods", "Evidence", "Conclusions", "References"].map((name, i) => ({
    name, description: "Details", max_score: i === 3 ? 10 : 30,
  }));
  const complete = { total_score: 100, criteria };
  const incomplete = { total_score: 100, criteria: criteria.slice(0, 3) };
  let calls = 0;
  const result = await structureRubric(source, { cacheRedisOverride: null, modelCaller: async () => ++calls === 1 ? incomplete : complete });
  assert.equal(calls, 2);
  assert.deepEqual(result, complete);
  await assert.rejects(structureRubric(source, { cacheRedisOverride: null, modelCaller: async () => incomplete }), /RUBRIC_TOTAL_MISMATCH/);
});

test("listed estimates retain original decimal row weights on cache reuse and ignore model-supplied metadata", async () => {
  const redis = createRedisStub();
  const source = "Possible Points\nPoints Earned\nPlanning and design\n12.5\nMethods\n7.5\nProof\n10\nTotal 25";
  const criteria = ["Planning", "Methods", "Proof"].map((name, i) => ({ name, description: "Detail", max_score: [12.5, 7.5, 10][i] }));
  const basis = { listed_total: 30, stated_total: 25, unit: "points" };
  const output = { criteria, total_score: 25, listed_basis: { ...basis, listed_total: 999 } };
  let attempts = 0;
  const options = { cacheIdentity: { userIdType: "customer" as const, userIdValue: "cus_rows" }, cacheRedisOverride: redis,
    modelCaller: async () => { attempts++; return output; } };
  for (let i = 0; i < 2; i++) {
    const result = await structureRubric(source, options);
    assert.deepEqual(result, { criteria, total_score: 30, listed_basis: basis });
    assert.ok(RubricSchema.safeParse(result).success);
  }
  assert.equal(attempts, 1);
  assert.equal((await structureRubric(source.replace("Total 25", "Total 30"), {
    ...options, modelCaller: async () => ({ ...output, total_score: 30 }),
  })).listed_basis, undefined);
  assert.equal(RubricSchema.safeParse(output).success, false);
});

test("listed estimates never accept missing, redistributed, reordered, invented or adjusted rows", async () => {
  const source = "Possible Points\nPoints Earned\nPlan\n5\nDesign\n10\nTest\n15\nTotal 25";
  const rows = ["Plan", "Design", "Test"].map((name, i) => ({ name, description: "Detail", max_score: (i + 1) * 5 }));
  for (const wrong of [
    { criteria: rows.slice(1), total_score: 25 },
    { criteria: rows.map((r, i) => ({ ...r, max_score: [5,5,15][i] })), total_score: 25 },
    { criteria: [...rows].reverse(), total_score: 30 },
    { criteria: rows.map((r, i) => ({ ...r, name: i === 1 ? "Other" : r.name })), total_score: 30 },
    { criteria: rows, total_score: 30, adjustments: [{ name: "Extra", kind: "bonus", max_points: 5, description: "Extra" }] },
    { criteria: rows, total_score: 999 }, { criteria: rows },
  ]) {
    await assert.rejects(structureRubric(source, { cacheRedisOverride: null, modelCaller: async () => wrong }), /RUBRIC_TOTAL_MISMATCH/);
  }
  let attempts = 0;
  const recovered = await structureRubric(source, { cacheRedisOverride: null, modelCaller: async () =>
    ({ criteria: ++attempts === 1 ? rows.slice(1) : rows, total_score: 25 }) });
  assert.equal(attempts, 2);
  assert.equal(recovered.listed_basis?.listed_total, 30);
});

test("a verified denominator rejects a stale total, an omitted total and inconsistent row sums", async () => {
  const redis = createRedisStub();
  const options = { cacheIdentity: { userIdType: "customer" as const, userIdValue: "cus_image" }, cacheRedisOverride: redis };
  const source = "Check the experimental design.\nTOTAL\n/50\n/30%";
  const rows = (points: number) => [{ name: "Experiment", max_score: points, description: "Design" }];
  const stale = { total_score: 150, criteria: rows(150) };
  await structureRubric(source, { ...options, modelCaller: async () => stale });
  for (const wrong of [stale, { criteria: rows(50) }, { total_score: 50, criteria: rows(45) }]) {
    let attempts = 0;
    await assert.rejects(structureRubric(source, { ...options, verifiedTotal: 50, modelCaller: async () => {
      attempts++;
      return wrong;
    } }), /RUBRIC_TOTAL_MISMATCH/);
    assert.equal(attempts, 2);
    assert.equal(redis.setCalls.length, 1);
  }
  let attempts = 0;
  const good = { total_score: 50, criteria: rows(50) };
  const checked = { ...options, verifiedTotal: 50, modelCaller: async () => ++attempts === 1 ? stale : good };
  assert.deepEqual(await structureRubric(source, checked), good);
  assert.deepEqual(await structureRubric(source, checked), good);
  assert.equal(attempts, 2);
});

test("same user + same rubric hits cache and skips structuring model", async () => {
  const redis = createRedisStub();
  let modelCalls = 0;

  const cacheIdentity = { userIdType: "customer" as const, userIdValue: "cus_123" };
  const rubric = "  Criterion A\n\n\n  10 points  ";

  const first = await structureRubric(rubric, {
    cacheIdentity,
    cacheRedisOverride: redis,
    modelCaller: async () => {
      modelCalls += 1;
      return {
        criteria: [{ name: "Criterion A", max_score: 10, description: "Desc" }, { name: "Criterion B", max_score: 10, description: "Second criterion" }],
      };
    },
  });

  const second = await structureRubric(rubric, {
    cacheIdentity,
    cacheRedisOverride: redis,
    modelCaller: async () => {
      modelCalls += 1;
      return {
        criteria: [{ name: "Criterion A", max_score: 10, description: "Desc" }, { name: "Criterion B", max_score: 10, description: "Second criterion" }],
      };
    },
  });

  assert.equal(modelCalls, 1);
  assert.deepEqual(first, second);
  assert.equal(redis.getCalls.length, 2);
  assert.equal(redis.setCalls.length, 1);
  assert.equal(redis.setCalls[0]?.options?.ex, 604800);
  assert.ok(redis.getCalls[0]?.startsWith(`rubric_struct_cache:${RUBRIC_CACHE_VERSION}:customer:cus_123:`));
});

test("different users + same rubric do not share cache", async () => {
  const redis = createRedisStub();
  let modelCalls = 0;

  const rubric = "Criterion A 10 points";
  const modelCaller = async () => {
    modelCalls += 1;
    return {
      criteria: [{ name: "Criterion A", max_score: 10, description: "Desc" }, { name: "Criterion B", max_score: 10, description: "Second criterion" }],
    };
  };

  await structureRubric(rubric, {
    cacheIdentity: { userIdType: "customer", userIdValue: "cus_1" },
    cacheRedisOverride: redis,
    modelCaller,
  });

  await structureRubric(rubric, {
    cacheIdentity: { userIdType: "customer", userIdValue: "cus_2" },
    cacheRedisOverride: redis,
    modelCaller,
  });

  assert.equal(modelCalls, 2);
  assert.equal(redis.getCalls.length, 2);
  assert.notEqual(redis.getCalls[0], redis.getCalls[1]);
});

test("no user identity skips cache key get/set operations", async () => {
  const redis = createRedisStub();
  let modelCalls = 0;

  await structureRubric("Criterion A", {
    cacheIdentity: null,
    cacheRedisOverride: redis,
    modelCaller: async () => {
      modelCalls += 1;
      return {
        criteria: [{ name: "Criterion A", max_score: 1, description: "Desc" }, { name: "Criterion B", max_score: 1, description: "Second criterion" }],
      };
    },
  });

  assert.equal(modelCalls, 1);
  assert.equal(redis.getCalls.length, 0);
  assert.equal(redis.setCalls.length, 0);
  assert.ok(redis.incrCalls.includes("rubric_cache_skipped_no_user"));
});

test("email hashing uses normalized email and key never stores raw email", async () => {
  const redis = createRedisStub();
  const rawEmail = " Student@Example.com ";
  const emailHash = hashNormalizedEmail(rawEmail);

  await structureRubric("Criterion A", {
    cacheIdentity: { userIdType: "emailhash", userIdValue: emailHash },
    cacheRedisOverride: redis,
    modelCaller: async () => ({
      criteria: [{ name: "Criterion A", max_score: 1, description: "Desc" }, { name: "Criterion B", max_score: 1, description: "Second criterion" }],
    }),
  });

  const usedKey = redis.getCalls[0] ?? redis.setCalls[0]?.key ?? "";
  assert.ok(usedKey.includes(`rubric_struct_cache:${RUBRIC_CACHE_VERSION}:emailhash:${emailHash}:`));
  assert.ok(!usedKey.toLowerCase().includes("student@example.com"));
});

test("ttl and cache version constants match policy", () => {
  assert.equal(RUBRIC_CACHE_TTL_SECONDS, 604800);
  assert.equal(RUBRIC_CACHE_VERSION, "v4");
});

const holisticRubric = {
  criteria: [{ name: "Overall quality", max_score: 100, description: "Clarity and support of the argument." }],
};

test("a single holistic criterion is a valid rubric and can be reused from cache", async () => {
  const redis = createRedisStub();
  const options = {
    cacheIdentity: { userIdType: "emailhash" as const, userIdValue: "test-user" },
    cacheRedisOverride: redis,
    modelCaller: async () => holisticRubric,
  };
  assert.deepEqual(await structureRubric("Overall quality: 100 points", options), holisticRubric);
  assert.deepEqual(await structureRubric("Overall quality: 100 points", {
    ...options, modelCaller: async () => { throw new Error("Cache should skip the model"); },
  }), holisticRubric);
});

test("cache accepts the deserialized objects returned by Upstash", async () => {
  const redis = createRedisStub();
  const result = await structureRubric("Overall quality: 100 points", {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "test-user" },
    cacheRedisOverride: { ...redis, get: async () => holisticRubric },
    modelCaller: async () => { throw new Error("Cache should skip the model"); },
  });
  assert.deepEqual(result, holisticRubric);
  assert.ok(redis.incrCalls.includes("rubric_cache_hit"));
  assert.equal(redis.setCalls.length, 0);
});

test("empty criteria produce actionable input validation, never a fabricated or cached rubric", async () => {
  const redis = createRedisStub();
  const prompts: string[] = [];
  assert.equal(RubricSchema.safeParse({ criteria: [] }).success, false);
  await assert.rejects(structureRubric("An essay about a social issue, without assessment instructions.", {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "empty-test" },
    cacheRedisOverride: redis,
    modelCaller: async prompt => { prompts.push(prompt); return { criteria: [] }; },
  }), { message: "RUBRIC_CRITERIA_NOT_FOUND" });
  assert.equal(redis.setCalls.length, 0);
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Do not invent criteria/);
});

test("inconsistent rubric totals are re-extracted once from the source and only valid output is cached", async t => {
  const redis = createRedisStub();
  const source = "Argument 60 points; Evidence 40 points. Total 100. Deduct 5 for missing citations.";
  const correct = {
    total_score: 100,
    criteria: [
      { name: "Argument", max_score: 60, description: "Reasoning" },
      { name: "Evidence", max_score: 40, description: "Support with citations" },
    ],
    adjustments: [{ name: "Missing citations", kind: "deduction", max_points: 5, description: "Deduct 5 if citations are missing." }],
  };
  const invalid = { ...correct, criteria: [...correct.criteria, { name: "Total", max_score: 100, description: "Summary row" }] };
  const prompts: string[] = [];
  const starts: Array<number | undefined> = [];
  let now = 100_000;
  t.mock.method(Date, "now", () => now);
  const result = await structureRubric(source, {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "recovery-test" },
    cacheRedisOverride: redis,
    modelCaller: async (prompt, options) => {
      prompts.push(prompt); starts.push(options?.startedAt);
      assert.equal(redis.setCalls.length, 0, "invalid extraction must never enter the cache");
      now += 20_000;
      return prompts.length === 1 ? invalid : correct;
    },
  });
  assert.deepEqual(result, correct);
  assert.equal(prompts.length, 2);
  assert.deepEqual(starts, [100_000, 100_000]);
  assert.ok(prompts.every(prompt => prompt.includes(source)));
  assert.match(prompts[0], /Performance-level columns/);
  assert.match(prompts[1], /total_score/);
  assert.match(prompts[1], /"total":100,"rowMaxima":\[60,40,100\],"sum":200/);
  assert.match(prompts[1], /Do not invent criteria or weights/);
  assert.match(prompts[1], /Do not include total\/subtotal rows/);
  assert.equal(redis.setCalls.length, 1);
  assert.deepEqual(JSON.parse(redis.setCalls[0].value), correct);
});

test("empty criteria with zero or null total is actionable input guidance, with no retry or cache write", async () => {
  for (const total_score of [0, null]) {
    const redis = createRedisStub();
    let calls = 0;
    await assert.rejects(structureRubric("Course cover sheet with no assessment criteria", {
      cacheRedisOverride: redis,
      modelCaller: async () => { calls++; return { total_score, criteria: [], adjustments: [] }; },
    }), /RUBRIC_CRITERIA_NOT_FOUND/);
    assert.equal(calls, 1);
    assert.equal(redis.setCalls.length, 0);
  }
});

test("independent tables use row maxima, not section denominators or course percentages as an overall raw total", async () => {
  const source = "Report (50/50 x 20%): six criteria, each 5 marks. Presentation (25/25 x 10%): five criteria, each 5 marks. Q&A (10/10 x 5%): two criteria, each 5 marks.";
  const criteria = Array.from({ length: 13 }, (_, i) => ({ name: `Criterion ${i + 1}`, max_score: 5, description: "Source row" }));
  let calls = 0;
  const result = await structureRubric(source, { cacheRedisOverride: null, modelCaller: async prompt => {
    calls++;
    assert.match(prompt, /several independent scoring tables/);
    assert.match(prompt, /Do not add section-header denominators or mix course percentages/);
    assert.match(prompt, /Preserve each row's explicit maximum/);
    return { total_score: calls === 1 ? 85 : 65, criteria };
  } });
  assert.equal(calls, 2);
  assert.equal(result.total_score, 65);
  assert.deepEqual(result.criteria, criteria);
});

test("persistent total mismatch fails without changing weights, replacing totals, or caching output", async () => {
  const redis = createRedisStub();
  const invalid = { total_score: 100, criteria: [{ ...holisticRubric.criteria[0], max_score: 110 }] };
  let calls = 0;
  await assert.rejects(structureRubric("Overall quality 100 points. Total 100.", {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "persistent-test" },
    cacheRedisOverride: redis,
    modelCaller: async () => { calls++; return invalid; },
  }), /RUBRIC_TOTAL_MISMATCH/);
  assert.equal(calls, 2);
  assert.equal(redis.setCalls.length, 0);
  assert.equal(invalid.total_score, 100);
  assert.equal(invalid.criteria[0].max_score, 110);
});

test("a sole total mismatch cannot recover by omitting total_score on its one retry", async () => {
  const redis = createRedisStub();
  const criteria = [{ name: "Reasoning", max_score: 12, description: "Explain the claim." }, { name: "Organization", max_score: 8, description: "Connect the paragraphs." }];
  const invalid = { total_score: 30, criteria };
  const prompts: string[] = [];
  await assert.rejects(structureRubric("Reasoning 12 points; Organization 8 points. Total 20.", {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "synthetic-total-omission" },
    cacheRedisOverride: redis,
    modelCaller: async prompt => { prompts.push(prompt); return prompts.length === 1 ? invalid : { criteria }; },
  }), /RUBRIC_RETRY_TOTAL_MISSING/);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /must include an explicit numeric total_score/);
  assert.equal(redis.setCalls.length, 0);
  assert.equal(invalid.total_score, 30);
  assert.deepEqual(criteria.map(row => row.max_score), [12, 8]);
});

test("a sole total mismatch can recover with a source-faithful explicit corrected total", async () => {
  const redis = createRedisStub();
  const criteria = [{ name: "Reasoning", max_score: 12, description: "Explain the claim." }, { name: "Organization", max_score: 8, description: "Connect the paragraphs." }];
  let calls = 0;
  const result = await structureRubric("Reasoning 12 points; Organization 8 points. Total 20.", {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "synthetic-corrected-total" },
    cacheRedisOverride: redis,
    modelCaller: async () => ({ total_score: ++calls === 1 ? 30 : 20, criteria }),
  });
  assert.equal(calls, 2);
  assert.equal(result.total_score, 20);
  assert.deepEqual(result.criteria, criteria);
  assert.equal(redis.setCalls.length, 1);
});

test("an ambiguous table mismatch stays technical rather than becoming a source-proven input conflict", async () => {
  const redis = createRedisStub();
  const criteria = ["Reasoning", "Organization", "Evidence"].map(name => ({ name, max_score: 10, description: "Choose any two criteria." }));
  const source = "Criterion | Max points | Description\nReasoning | 10 | Choose any two criteria.\nOrganization | 10 | Choose any two criteria.\nEvidence | 10 | Choose any two criteria.\nTotal | 20 |";
  let models = 0;
  await assert.rejects(structureRubric(source, {
    cacheIdentity: { userIdType: "emailhash", userIdValue: "synthetic-ambiguous-table" },
    cacheRedisOverride: redis,
    modelCaller: async () => { models++; return models === 1 ? { total_score: 20, criteria } : { criteria }; },
  }), /RUBRIC_RETRY_TOTAL_MISSING/);
  assert.equal(models, 2);
  assert.equal(redis.setCalls.length, 0);
});

test("numeric strings and malformed JSON can recover, while provider failures and timeouts keep their classifications", async () => {
  const invalidNumber = { criteria: [{ ...holisticRubric.criteria[0], max_score: "100" }] };
  for (const invalid of [invalidNumber, new Error("MODEL_JSON_PARSE_FAILED")]) {
    let calls = 0;
    const result = await structureRubric("Overall quality: 100 points", {
      cacheRedisOverride: null,
      modelCaller: async () => {
        calls++;
        if (calls === 1) {
          if (invalid instanceof Error) throw invalid;
          return invalid;
        }
        return holisticRubric;
      },
    });
    assert.equal(calls, 2);
    assert.deepEqual(result, holisticRubric);
  }
  for (const [error, expected] of [
    [new Error("MODEL_JSON_PARSE_FAILED"), "RUBRIC_MODEL_UNAVAILABLE"],
    [Object.assign(new Error("upstream unavailable"), { status: 429 }), "RUBRIC_MODEL_UNAVAILABLE"],
    [new Error("OPENAI_TIMEOUT"), "OPENAI_TIMEOUT"],
  ] as const) {
    for (const invalidFirst of [false, true]) {
      const redis = createRedisStub();
      let calls = 0;
      await assert.rejects(structureRubric("Overall quality: 100 points", {
        cacheIdentity: { userIdType: "emailhash", userIdValue: "service-error-test" },
        cacheRedisOverride: redis,
        modelCaller: async () => {
          calls++;
          if (invalidFirst && calls === 1) return invalidNumber;
          throw error;
        },
      }), { message: expected });
      assert.equal(calls, invalidFirst || error.message === "MODEL_JSON_PARSE_FAILED" ? 2 : 1);
      assert.equal(redis.setCalls.length, 0);
    }
  }
});

test("invalid model shapes and invalid scores are still technical rubric failures", async () => {
  for (const invalid of [null, {}, { criteria: null }, { criteria: "" }, ...[0, -1, NaN, Infinity, "100"].map(max_score => ({ criteria: [{
    ...holisticRubric.criteria[0], max_score,
  }] }))]) {
    assert.equal(RubricSchema.safeParse(invalid).success, false);
    await assert.rejects(structureRubric("Unusable rubric", {
      cacheRedisOverride: null, modelCaller: async () => invalid,
    }), /RUBRIC_STRUCTURE_FAILED/);
  }
});

test("invalid cached rubrics are replaced by validated model output", async () => {
  for (const cached of [{ criteria: [] }, "not JSON"]) {
    const redis = createRedisStub();
    const result = await structureRubric("Overall quality: 100 points", {
      cacheIdentity: { userIdType: "emailhash", userIdValue: "test-user" },
      cacheRedisOverride: { ...redis, get: async () => cached },
      modelCaller: async () => holisticRubric,
    });
    assert.deepEqual(result, holisticRubric);
    assert.equal(redis.setCalls.length, 1);
  }
});

test("model failures remain distinguishable and diagnostics do not log private inputs", async t => {
  const logs = t.mock.method(console, "error", () => {});
  const warnings = t.mock.method(console, "warn", () => {});
  const secret = "private rubric text and provider response";
  for (const [error, code] of [
    [Object.assign(new Error(secret), { status: 429 }), "RUBRIC_MODEL_UNAVAILABLE"],
    [new Error("MODEL_JSON_PARSE_FAILED"), "RUBRIC_MODEL_UNAVAILABLE"],
    [new Error("OPENAI_TIMEOUT"), "OPENAI_TIMEOUT"],
  ] as const) {
    await assert.rejects(structureRubric(secret, {
      requestId: "diagnostic-test", cacheRedisOverride: null,
      modelCaller: async () => { throw error; },
    }), { message: code });
  }
  await assert.rejects(structureRubric(secret, {
    requestId: "diagnostic-test", cacheRedisOverride: null,
    modelCaller: async () => ({ criteria: [{ name: secret, max_score: secret, description: secret }] }),
  }), /RUBRIC_STRUCTURE_FAILED/);
  const diagnostics = logs.mock.calls.map(call => call.arguments);
  assert.equal(diagnostics.length, 3);
  assert.deepEqual(diagnostics[0], ["RUBRIC_MODEL_CALL_FAILED", {
    requestId: "diagnostic-test", reason: "provider_error", upstreamStatus: 429,
  }]);
  assert.deepEqual(diagnostics[2], ["RUBRIC_SCHEMA_VALIDATION_FAILED", {
    requestId: "diagnostic-test", issues: [{ code: "invalid_type", path: "criteria.0.max_score" }],
  }]);
  assert.ok(!JSON.stringify(diagnostics).includes(secret));
  assert.equal(warnings.mock.calls.length, 2);
  assert.ok(!JSON.stringify(warnings.mock.calls.map(call => call.arguments)).includes(secret));
});

test("non-positive model weights remain invalid; the retry explains how to extract unweighted criteria", async () => {
  const source = "Assess quality of the reasoning, design, organization, and source selection. No point scheme is specified.";
  const criteria = ["Reasoning", "Design", "Organization", "Sources"].map(name => ({
    name, max_score: 0, description: "Use the assignment guidance.",
  }));
  const invalid = { total_score: 0, criteria };
  let calls = 0;
  await assert.rejects(structureRubric(source, {
    cacheRedisOverride: null,
    modelCaller: async (prompt) => {
      if (++calls === 2) assert.match(prompt, /positive-number check/);
      return invalid;
    },
  }), { message: "RUBRIC_STRUCTURE_FAILED" });
  assert.equal(calls, 2);
  assert.ok(invalid.criteria.every(row => row.max_score === 0));
});
