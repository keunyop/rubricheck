import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { GradingFailureInput } from "./gradingFailures.ts";

const hashes = new Map<string, Map<string, string>>();
const sorted = new Map<string, Map<string, number>>();
const expires = new Map<string, number>();
const counts = new Map<string, number>();
const lists = new Map<string, string[]>();
const reads: Array<{ key: string; field: string }> = [];
let failChunks = false;
let countsAsObject = false;
const scriptCalls: Array<{ script: string; keys: string[]; args: Array<string | number> }> = [];
function purge(key: string) {
  if ((expires.get(key) ?? Infinity) <= Date.now()) { hashes.delete(key); sorted.delete(key); counts.delete(key); lists.delete(key); expires.delete(key); }
}
class MemoryRedis {
  async eval(script: string, keys: string[], args: Array<string | number>) {
    scriptCalls.push({ script, keys, args });
    keys.forEach(purge);
    const append = (record: string, review: string, proposed: string) => {
      purge(record); purge(review);
      const current = lists.get(review)?.at(-1);
      if (current) {
        const previous = JSON.parse(current), next = JSON.parse(proposed);
        return [["decision", "reason", "evidence", "observation"].every(key => previous[key] === next[key]) ? 2 : 0, current] as const;
      }
      const ttl = (expires.get(record) ?? 0) - Date.now();
      if (ttl <= 0 || !hashes.get(record)?.has("manifest")) return [-1, ""] as const;
      lists.set(review, [proposed]); expires.set(review, Date.now() + ttl);
      return [1, proposed] as const;
    };
    if (script.includes("failure:review-by-timestamp")) {
      assert.match(script, /return \{result\[1\], 1\}/);
      assert.doesNotMatch(script, /'HGET', [^\n]+, 'manifest'/);
      const ids = [...(sorted.get(keys[0])?.entries() ?? [])].filter(([, score]) => score === Number(args[0])).slice(0, 2).map(([id]) => id);
      if (!ids.length) return [-1, 0];
      if (ids.length !== 1) return [-3, 2];
      const prefix = keys[0].slice(0, -":index".length), id = ids[0];
      const record = prefix + ":record:" + id, review = prefix + ":review:" + id;
      purge(record); purge(review);
      if ((expires.get(record) ?? 0) <= Date.now() || !hashes.get(record)?.has("manifest")) return [-1, 0];
      const metadata = JSON.parse(hashes.get(record)?.get("admin_metadata") ?? "{}");
      const proposed = { ...JSON.parse(String(args[1])), id, stage: ["file_parsing", "rubric_structuring", "ai_evaluation", "finalization", "trial_result_storage"].includes(metadata.stage) ? metadata.stage : "unknown", code: ["RUBRIC_TOTAL_MISMATCH", "RUBRIC_STRUCTURE_FAILED"].includes(metadata.code) ? metadata.code : "UNKNOWN" };
      const result = append(record, review, JSON.stringify(proposed));
      return [result[0], 1];
    }
    if (script.includes("failure:review-counts")) {
      assert.doesNotMatch(script, /ZREM|EXPIRE|HSET|RPUSH|\bDEL\b/i);
      assert.doesNotMatch(script, /'HGET', [^\n]+, 'manifest'/);
      const ids = [...(sorted.get(keys[0])?.entries() ?? [])].filter(([, score]) => score <= Number(args[0]) && score >= Number(args[1]))
        .sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0])).slice(Number(args[2]), Number(args[2]) + Number(args[3]) + 1).map(([id]) => id);
      const prefix = keys[0].slice(0, -":index".length), n = Math.min(ids.length, Number(args[3]));
      const counts = { scanned: n, active: 0, open: 0, closed: 0, recovered: 0, closedWithoutRecovery: 0, unavailable: 0, nextOffset: ids.length > n ? Number(args[2]) + n : -1 };
      for (const id of ids.slice(0, n)) {
        const record = prefix + ":record:" + id, review = prefix + ":review:" + id;
        purge(record); purge(review);
        if ((expires.get(record) ?? 0) <= Date.now() || !hashes.get(record)?.has("manifest")) { counts.unavailable++; continue; }
        counts.active++;
        const current = lists.get(review)?.at(-1);
        if (!current) { counts.open++; continue; }
        const decision = JSON.parse(current).decision;
        if (decision === "recovered") { counts.closed++; counts.recovered++; }
        else if (decision === "closed_without_recovery") { counts.closed++; counts.closedWithoutRecovery++; }
        else counts.unavailable++;
      }
      return countsAsObject ? counts : JSON.stringify(counts);
    }
    if (script.includes("failure:metadata-page")) {
      assert.doesNotMatch(script, /ZREM|EXPIRE|HSET|DEL/i);
      return [...(sorted.get(keys[0])?.entries() ?? [])].filter(([, score]) => score >= Number(args[0]))
        .sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0])).slice(Number(args[1]), Number(args[1]) + Number(args[2])).map(([id]) => id);
    }
    if (script.includes("failure:review-append")) {
      return append(keys[0], keys[1], String(args[0]));
    }
    if (script.includes("failure:limit")) {
      const count = (counts.get(keys[0]) ?? 0) + 1; counts.set(keys[0], count);
      if (count === 1) expires.set(keys[0], Date.now() + 3600000);
      return count <= 5 ? 1 : 0;
    }
    if (script.includes("failure:init")) {
      assert.match(script, /EXPIREAT/);
      hashes.set(keys[0], new Map([["pending", "1"]])); expires.set(keys[0], Number(args[0]) * 1000); return 1;
    }
    if (script.includes("failure:chunks")) {
      if (failChunks) throw new Error("Storage unavailable");
      if (!hashes.has(keys[0])) return 0;
      for (let i = 0; i < args.length; i += 2) hashes.get(keys[0])!.set(String(args[i]), String(args[i + 1]));
      return 1;
    }
    if (script.includes("failure:commit")) {
      if (!hashes.has(keys[0])) return 0;
      hashes.get(keys[0])!.set("manifest", String(args[0])); hashes.get(keys[0])!.delete("pending");
      if (args[5]) hashes.get(keys[0])!.set("admin_metadata", String(args[5]));
      for (const key of keys.slice(1)) {
        await this.zremrangebyscore(key, "-inf", Number(args[4]));
        if (!sorted.has(key)) sorted.set(key, new Map());
        sorted.get(key)!.set(String(args[1]), Number(args[2])); expires.set(key, Date.now() + Number(args[3]) * 1000);
      }
      return 1;
    }
    if (script.includes("failure:delete")) {
      hashes.delete(keys[0]); expires.delete(keys[0]);
      keys.slice(1).forEach(key => sorted.get(key)?.delete(String(args[0]))); return 1;
    }
    throw new Error("Unknown script");
  }
  async hget(key: string, field: string) { reads.push({ key, field }); purge(key); return hashes.get(key)?.get(field) ?? null; }
  async lrange(key: string, start: number, end: number) { purge(key); return (lists.get(key) ?? []).slice(start, end === -1 ? undefined : end + 1); }
  async zrange(key: string, start: number, end: number, options?: { rev: boolean }) {
    purge(key);
    const rows = [...(sorted.get(key)?.entries() ?? [])].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    if (options?.rev) rows.reverse();
    return rows.slice(start, end === -1 ? undefined : end + 1).map(row => row[0]);
  }
  async zremrangebyscore(key: string, _min: unknown, max: number) {
    purge(key); for (const [id, time] of sorted.get(key) ?? []) if (time <= max) sorted.get(key)!.delete(id);
  }
  async del(key: string) { hashes.delete(key); sorted.delete(key); expires.delete(key); return 1; }
}
mock.module("@upstash/redis", { namedExports: { Redis: MemoryRedis } });
const { saveGradingFailure, listGradingFailures, getGradingFailure, getGradingFailureMetadata, getGradingFailureReview, listGradingFailureMetadata, recordGradingFailureReview, recordGradingFailureReviewByTimestamp, getGradingFailureReviewCounts, deleteGradingFailure, deleteGradingFailuresForAccount } = await import("./gradingFailures.ts");

test("failure archives protect exact originals, expire, paginate and support early deletion", async t => {
  const previousEnv = { ...process.env };
  process.env.ENTITLEMENT_SESSION_SECRET = "test-secret";
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
  const originalText = "  Private original assignment\r\nunchanged.\n";
  const bytes = new Uint8Array(320000).map((_, i) => i % 256);
  const input: GradingFailureInput = {
    requestId: "request-test", stage: "rubric_structuring", code: "RUBRIC_STRUCTURE_FAILED",
    accountEmail: "student@example.com", clientIp: "192.0.2.123", mode: "standard", language: "en",
    inputs: { rubricSource: "provided", rubricId: null, rubricText: "Original rubric", assignmentText: originalText, assignmentInstructions: "", extractedRubricText: "Original rubric", extractedAssignmentText: originalText.trim() },
    files: [{ field: "assignment", file: new File([bytes], "private-assignment.pdf", { type: "application/pdf" }) }],
  };
  try {
    const before = Date.now();
    const id = (await saveGradingFailure(input))!;
    const record = (await getGradingFailure(id))!;
    assert.equal(record.inputs.assignmentText, originalText);
    assert.deepEqual(Buffer.from(record.fileContents[0], "base64"), Buffer.from(bytes));
    assert.equal(record.files[0].name, "private-assignment.pdf");
    assert.equal(record.captureStatus, "complete");
    assert.equal(record.expiresAt - record.createdAt, 7 * 86400000);
    assert.ok(record.createdAt >= before);
    const raw = JSON.stringify([...hashes.entries()].map(([key, value]) => [key, [...value]]));
    for (const secret of [originalText, input.accountEmail!, input.clientIp, input.files[0].file.name]) assert.ok(!raw.includes(secret));
    assert.ok(!JSON.stringify([...counts.keys()]).includes(input.clientIp));
    const recordEntry = [...hashes.entries()].find(([key]) => key.endsWith(id))!;
    assert.ok(recordEntry[1].size > 2, "large originals use multiple chunks");
    assert.equal(expires.get(recordEntry[0]), Math.floor(record.expiresAt / 1000) * 1000);
    const page = await listGradingFailures();
    assert.equal(page.items[0].id, id);
    assert.ok(!("inputs" in page.items[0]));

    await t.test("tampering cannot expose unauthenticated plaintext", async () => {
      const chunk = recordEntry[1].get("c:0")!;
      recordEntry[1].set("c:0", (chunk[0] === "A" ? "B" : "A") + chunk.slice(1));
      await assert.rejects(getGradingFailure(id));
      recordEntry[1].set("c:0", chunk);
    });
    await t.test("collection limits keep metadata but omit excess originals", async () => {
      for (let i = 0; i < 4; i++) await saveGradingFailure({ ...input, files: [] });
      const limited = (await getGradingFailure((await saveGradingFailure(input))!))!;
      assert.equal(limited.captureStatus, "metadata_only");
      assert.equal(limited.inputs.assignmentText, null);
      assert.deepEqual(limited.fileContents, []);
      assert.match(limited.captureNote!, /five-originals/);
      const oversized = (await getGradingFailure((await saveGradingFailure({ ...input, accountEmail: "large@example.com", files: [{ field: "assignment", file: { size: 65 * 1024 * 1024, name: "large.pdf", type: "application/pdf", arrayBuffer: () => { throw new Error("Must not read oversized files"); } } as unknown as File }] }))!))!;
      assert.equal(oversized.captureStatus, "metadata_only");
      assert.match(oversized.captureNote!, /64 MiB/);
    });
    await t.test("pagination returns metadata only, without duplicates", async () => {
      for (let i = 0; i < 25; i++) await saveGradingFailure({ ...input, accountEmail: `user${i}@example.com`, files: [] });
      const first = await listGradingFailures(), second = await listGradingFailures(first.nextOffset!);
      assert.equal(first.items.length, 25);
      assert.equal(second.items.length, 7);
      assert.equal(new Set([...first.items, ...second.items].map(item => item.id)).size, 32);
    });
    await t.test("failed writes are not published and partial records are removed", async () => {
      const count = hashes.size;
      failChunks = true;
      await assert.rejects(saveGradingFailure({ ...input, accountEmail: "failed@example.com", files: [] }));
      failChunks = false;
      assert.equal(hashes.size, count);
    });
    await t.test("manual and account deletion remove originals and index entries", async () => {
      await deleteGradingFailure(id);
      assert.equal(await getGradingFailure(id), null);
      await deleteGradingFailuresForAccount("STUDENT@example.com");
      assert.ok(!(await listGradingFailures()).items.some(item => item.accountEmail === "student@example.com"));
      assert.ok([...hashes.keys()].every(key => !key.endsWith(id)));
    });
    await t.test("records and originals become unavailable after seven days", async () => {
      const clock = t.mock.method(Date, "now", () => record.expiresAt + 10000);
      assert.deepEqual((await listGradingFailures()).items, []);
      for (const key of [...hashes.keys()]) {
        assert.equal(await getGradingFailure(key.split(":").at(-1)!), null);
      }
      assert.equal(hashes.size, 0);
      clock.mock.restore();
    });
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previousEnv)) delete process.env[key];
    Object.assign(process.env, previousEnv);
  }
});

test("privacy-safe metadata and immutable reviews never read originals or extend their retention", async t => {
  const previousEnv = { ...process.env };
  process.env.ENTITLEMENT_SESSION_SECRET = "synthetic-encryption-key";
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const secret = "private-student-text@example.com";
  const input: GradingFailureInput = {
    requestId: secret, stage: "rubric_structuring", code: "RUBRIC_TOTAL_MISMATCH", accountEmail: secret,
    clientIp: "192.0.2.9", mode: "standard", language: secret,
    inputs: { rubricSource: "provided", rubricId: null, rubricText: secret, assignmentText: secret, assignmentInstructions: secret, extractedRubricText: secret, extractedAssignmentText: secret },
    files: [{ field: "assignment", file: new File([secret], secret, { type: "text/plain" }) }],
  };
  try {
    const id = (await saveGradingFailure(input))!;
    const key = [...hashes.keys()].find(key => key.endsWith(":record:" + id))!;
    const originalExpiry = expires.get(key)!;
    const originalCiphertext = hashes.get(key)!.get("c:0");
    reads.length = 0;
    const metadata = (await getGradingFailureMetadata(id))!;
    assert.equal(metadata.code, "RUBRIC_TOTAL_MISMATCH");
    assert.equal(metadata.legacyMetadata, false);
    assert.ok(!JSON.stringify(metadata).includes(secret));
    assert.deepEqual(reads.map(read => read.field), ["admin_metadata"]);
    for (const code of ["EVALUATION_PROVIDER_FAILED", "EVALUATION_OUTPUT_INVALID", "EVALUATION_OUTPUT_TRUNCATED"]) {
      const diagnosticId = (await saveGradingFailure({ ...input, stage: "ai_evaluation", code }))!;
      const diagnostic = (await getGradingFailureMetadata(diagnosticId))!;
      assert.equal(diagnostic.code, code);
      assert.equal(diagnostic.stage, "ai_evaluation");
      assert.ok(!JSON.stringify(diagnostic).includes(secret));
    }
    // Older records have only an encrypted manifest. The store may project
    // that small manifest, but must not read the encrypted original chunks.
    hashes.get(key)!.delete("admin_metadata");
    reads.length = 0;
    const legacy = (await getGradingFailureMetadata(id))!;
    assert.equal(legacy.legacyMetadata, true);
    assert.equal(legacy.code, "RUBRIC_TOTAL_MISMATCH");
    assert.ok(!JSON.stringify(legacy).includes(secret));
    assert.deepEqual(reads.map(read => read.field), ["admin_metadata", "manifest"]);
    const snapshot = JSON.stringify({ hashes: [...hashes].map(([key, value]) => [key, [...value]]), sorted: [...sorted].map(([key, value]) => [key, [...value]]), expires: [...expires], counts: [...counts] });
    await listGradingFailureMetadata();
    assert.equal(JSON.stringify({ hashes: [...hashes].map(([key, value]) => [key, [...value]]), sorted: [...sorted].map(([key, value]) => [key, [...value]]), expires: [...expires], counts: [...counts] }), snapshot, "metadata GET does not prune, write, or refresh TTL");

    // Review operators need neither the legacy manifest nor its decryption key.
    delete process.env.ENTITLEMENT_SESSION_SECRET;
    reads.length = 0;
    const disposition = { decision: "closed_without_recovery", reason: "technical_failure", evidence: "metadata_only", observation: "rubric_total_mismatch_time_match" } as const;
    const review = await recordGradingFailureReview(id, disposition);
    assert.equal(review.code, "UNKNOWN", "legacy absence of safe code must not be guessed");
    assert.equal(review.observation, "rubric_total_mismatch_time_match");
    assert.deepEqual(reads.map(read => read.field), ["admin_metadata"]);
    const reviewStorageKey = [...lists.keys()].find(key => key.endsWith(id))!;
    assert.equal(expires.get(reviewStorageKey), originalExpiry);
    assert.equal(expires.get(key), originalExpiry);
    assert.equal(hashes.get(key)!.get("c:0"), originalCiphertext);
    now += 1000;
    const repeated = await Promise.all([recordGradingFailureReview(id, disposition), recordGradingFailureReview(id, disposition)]);
    assert.deepEqual(repeated, [review, review]);
    assert.equal(lists.get(reviewStorageKey)!.length, 1);
    assert.equal(expires.get(reviewStorageKey), originalExpiry, "repeat does not extend audit retention");
    reads.length = 0;
    assert.deepEqual(await getGradingFailureReview(id), review);
    assert.deepEqual(reads, [], "review-only reread does not fetch a manifest or metadata");
    await assert.rejects(recordGradingFailureReview(id, { ...disposition, observation: "server_failure_time_match" }), /FAILURE_REVIEW_CONFLICT/);
    for (const invalid of [
      { decision: "recovered", reason: "technical_failure", evidence: "metadata_only" },
      { decision: "closed_without_recovery", reason: "expected_validation", evidence: "metadata_only" },
      { decision: "closed_without_recovery", reason: "duplicate", evidence: "synthetic_regression" },
      { ...disposition, observation: secret },
    ]) await assert.rejects(recordGradingFailureReview(id, invalid as Parameters<typeof recordGradingFailureReview>[1]), /FAILURE_REVIEW_INVALID/);
    now = originalExpiry + 1000;
    assert.equal(await getGradingFailureReview(id), null);
    await assert.rejects(recordGradingFailureReview(id, disposition), /FAILURE_NOT_FOUND/);
    assert.equal(hashes.has(key), false, "expired originals must not be recreated");
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previousEnv)) delete process.env[key];
    Object.assign(process.env, previousEnv);
  }
});

test("internal timestamp review and bounded counts keep individual IDs entirely inside storage", async t => {
  const previousEnv = { ...process.env };
  for (const map of [hashes, sorted, expires, counts, lists]) map.clear();
  reads.length = 0; scriptCalls.length = 0;
  process.env.ENTITLEMENT_SESSION_SECRET = "synthetic-encryption-key";
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
  let now = 1_700_000_000_000;
  t.mock.method(Date, "now", () => now);
  const input: GradingFailureInput = {
    requestId: "private request", stage: "rubric_structuring", code: "RUBRIC_TOTAL_MISMATCH", accountEmail: null,
    clientIp: "192.0.2.5", mode: "standard", language: "en", files: [],
    inputs: { rubricSource: "provided", rubricId: null, rubricText: "private rubric", assignmentText: "private assignment", assignmentInstructions: "", extractedRubricText: null, extractedAssignmentText: null },
  };
  try {
    const captured = now, id = (await saveGradingFailure(input))!;
    const record = [...hashes.keys()].find(key => key.endsWith(":record:" + id))!;
    hashes.get(record)!.delete("admin_metadata"); // realistic legacy record
    const expiry = expires.get(record)!;
    now++;
    const ambiguousTime = now;
    const duplicateIds = [(await saveGradingFailure(input))!, (await saveGradingFailure(input))!];
    delete process.env.ENTITLEMENT_SESSION_SECRET;
    reads.length = 0; scriptCalls.length = 0;
    const initial = await getGradingFailureReviewCounts();
    assert.equal(initial.active, 3); assert.equal(initial.open, 3); assert.equal(initial.closed, 0);
    assert.equal(initial.nextOffset, null, "numeric -1 wire sentinel becomes an explicit null");
    countsAsObject = true;
    assert.deepEqual(await getGradingFailureReviewCounts(), initial, "Upstash automatic object deserialization also works");
    countsAsObject = false;
    const firstPage = await getGradingFailureReviewCounts(0, 1);
    assert.equal(firstPage.scanned, 1); assert.equal(firstPage.nextOffset, 1);
    const nextPage = await getGradingFailureReviewCounts(firstPage.nextOffset!, 1);
    assert.equal(nextPage.scanned, 1); assert.equal(nextPage.nextOffset, 2);
    const disposition = { decision: "closed_without_recovery", reason: "technical_failure", evidence: "metadata_only", observation: "rubric_structure_time_match" } as const;
    assert.deepEqual(await recordGradingFailureReviewByTimestamp(captured, disposition), { outcome: "recorded", matchedRecords: 1, decision: "closed_without_recovery" });
    const repeated = await recordGradingFailureReviewByTimestamp(captured, disposition);
    assert.equal(repeated.outcome, "already_recorded");
    assert.equal((await recordGradingFailureReviewByTimestamp(captured, { ...disposition, observation: "rubric_total_mismatch_time_match" })).outcome, "conflict");
    assert.equal((await recordGradingFailureReviewByTimestamp(ambiguousTime, disposition)).outcome, "ambiguous");
    assert.equal((await recordGradingFailureReviewByTimestamp(captured - 1234, disposition)).outcome, "not_found");
    const final = await getGradingFailureReviewCounts();
    assert.equal(final.active, initial.active); assert.equal(final.open, 2); assert.equal(final.closedWithoutRecovery, 1);
    assert.equal(final.recovered, 0);
    assert.equal(expires.get(record), expiry);
    assert.deepEqual(reads, [], "operator helpers never fetch even an encrypted manifest into the app");
    for (const value of [initial, repeated, final, scriptCalls.map(call => ({ keys: call.keys, args: call.args }))]) {
      const exported = JSON.stringify(value);
      for (const hidden of [id, ...duplicateIds, input.requestId, input.inputs.rubricText!, input.inputs.assignmentText!]) assert.ok(!exported.includes(hidden));
    }
    const rawReview = JSON.parse([...lists.values()][0][0]);
    assert.equal(rawReview.code, "UNKNOWN");
    assert.equal(rawReview.observation, "rubric_structure_time_match");
    now = expiry + 1;
    assert.equal((await recordGradingFailureReviewByTimestamp(captured, disposition)).outcome, "not_found");
    assert.equal(await getGradingFailureMetadata(id), null);
    assert.equal(hashes.has(record), false);
    await assert.rejects(getGradingFailureReviewCounts(-1), /FAILURE_REVIEW_INVALID/);
    await assert.rejects(getGradingFailureReviewCounts(0, 101), /FAILURE_REVIEW_INVALID/);
  } finally {
    countsAsObject = false;
    for (const key of Object.keys(process.env)) if (!(key in previousEnv)) delete process.env[key];
    Object.assign(process.env, previousEnv);
  }
});
