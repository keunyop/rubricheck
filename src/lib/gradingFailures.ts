import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { FAILURE_METADATA_CODES, GRADING_FAILURE_RETENTION_DAYS, validFailureReview, type FailureReview, type FailureReviewInput, type GradingFailureDetail, type GradingFailureMetadata, type GradingFailureMetadataPage, type GradingFailurePage, type GradingFailureSummary } from "./gradingFailureTypes";

const TTL = GRADING_FAILURE_RETENTION_DAYS * 86400;
const PREFIX = "rubricheck:{grading-failures}";
const INDEX = PREFIX + ":index";
const CHUNK_SIZE = 192 * 1024;
const MAX_INPUT_BYTES = 64 * 1024 * 1024;
const PAGE_SIZE = 25;
const recordKey = (id: string) => `${PREFIX}:record:${id}`;
const reviewKey = (id: string) => `${PREFIX}:review:${id}`;
const ownerKey = (email: string) => `${PREFIX}:owner:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex")}`;
export const validFailureId = (id: unknown): id is string => typeof id === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);

export type GradingFailureInput = Omit<GradingFailureSummary, "id" | "createdAt" | "expiresAt" | "captureStatus"> & {
  inputs: GradingFailureDetail["inputs"];
  files: { field: "rubric" | "assignment"; file: File }[];
  // Used only for a keyed rate-limit hash; never retained with the record.
  clientIp: string;
};
type FailureArchive = GradingFailureDetail & { fileContents: string[] };
type Manifest = { item: GradingFailureSummary; chunks: number };

function encryptionKey() {
  const secret = process.env.ENTITLEMENT_SESSION_SECRET?.trim();
  if (!secret) throw new Error("FAILURE_STORAGE_KEY_MISSING");
  return Buffer.from(hkdfSync("sha256", secret, "rubricheck", "grading-failure-archive-v1", 32));
}
function encrypt(value: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}
function decrypt(value: string, context: string): string {
  const bytes = Buffer.from(value, "base64");
  const cipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8");
}
function redis(timeout = 20000) {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) throw new Error("FAILURE_STORAGE_UNAVAILABLE");
  return new Redis({ url, token, retry: { retries: 0 }, signal: AbortSignal.timeout(timeout) });
}
function decodeManifest(raw: string | null, id: string): Manifest | null {
  if (!raw) return null;
  const manifest = JSON.parse(decrypt(raw, id + ":manifest")) as Manifest;
  return manifest.item.id === id && manifest.item.expiresAt > Date.now() ? manifest : null;
}

const stages = ["file_parsing", "rubric_structuring", "ai_evaluation", "finalization", "trial_result_storage"] as const;
function safeMetadata(value: unknown, id: string, legacyMetadata: boolean): GradingFailureMetadata {
  const item = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const time = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
  const createdAt = time(item.createdAt), expiresAt = time(item.expiresAt);
  const captureStatus = item.captureStatus === "complete" || item.captureStatus === "metadata_only" ? item.captureStatus : "unknown";
  return {
    id, createdAt, expiresAt,
    stage: stages.includes(item.stage as typeof stages[number]) ? item.stage as typeof stages[number] : "unknown",
    code: FAILURE_METADATA_CODES.includes(item.code as typeof FAILURE_METADATA_CODES[number]) ? item.code as typeof FAILURE_METADATA_CODES[number] : "UNKNOWN",
    mode: item.mode === "standard" || item.mode === "strict" ? item.mode : "unknown",
    captureStatus, legacyMetadata, metadataAvailable: createdAt !== null && expiresAt !== null,
    originalsRetained: captureStatus === "complete",
    review: null, reviewCount: 0,
  };
}
function safeReview(raw: unknown, id: string): FailureReview {
  const value = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!value || typeof value !== "object") throw new Error("FAILURE_REVIEW_INVALID");
  const input = value as FailureReview;
  if (input.id !== id || !validFailureReview(input) || !Number.isSafeInteger(input.createdAt) || input.createdAt <= 0) throw new Error("FAILURE_REVIEW_INVALID");
  // Construct, never spread, even when reading older or malformed stored data.
  const metadata = safeMetadata(input, id, false);
  return { id, createdAt: input.createdAt, decision: input.decision, reason: input.reason, evidence: input.evidence, ...(input.observation ? { observation: input.observation } : {}), stage: metadata.stage, code: metadata.code };
}

export async function getGradingFailureMetadata(id: string): Promise<GradingFailureMetadata | null> {
  if (!validFailureId(id)) return null;
  const client = redis();
  const safe = await client.hget<unknown>(recordKey(id), "admin_metadata");
  let item: GradingFailureMetadata;
  if (safe !== null && safe !== undefined) {
    item = safeMetadata(typeof safe === "string" ? JSON.parse(safe) : safe, id, false);
    if (item.expiresAt !== null && item.expiresAt <= Date.now()) return null;
  } else {
    const raw = await client.hget<string>(recordKey(id), "manifest");
    if (!raw) return null;
    // Legacy manifests are AES-GCM encrypted, so Redis cannot project them.
    // Decrypt only the small manifest inside the store boundary; never read
    // archive chunks, files, inputs or the full diagnostic payload here.
    const manifest = decodeManifest(raw, id);
    if (!manifest) return null;
    item = safeMetadata(manifest.item, id, true);
  }
  item.review = await getGradingFailureReview(id);
  item.reviewCount = item.review ? 1 : 0;
  return item;
}

export async function getGradingFailureReview(id: string): Promise<FailureReview | null> {
  if (!validFailureId(id)) return null;
  const reviews = await redis().lrange<unknown[]>(reviewKey(id), 0, -1);
  if (reviews.length > 1) throw new Error("FAILURE_REVIEW_INVALID");
  return reviews.length ? safeReview(reviews[0], id) : null;
}

export async function listGradingFailureMetadata(offset = 0): Promise<GradingFailureMetadataPage> {
  const client = redis();
  // A read must not prune the retained index or update any TTL. Ignore old
  // scores in the query, preserving the index and original records untouched.
  const ids = await client.eval<unknown[], string[]>(`-- failure:metadata-page
    return redis.call('ZREVRANGEBYSCORE', KEYS[1], '+inf', ARGV[1], 'LIMIT', ARGV[2], ARGV[3])`,
  [INDEX], [Date.now() - TTL * 1000, offset, PAGE_SIZE + 1]);
  const records = await Promise.all(ids.slice(0, PAGE_SIZE).filter(validFailureId).map(getGradingFailureMetadata));
  return { items: records.flatMap(item => item ? [item] : []), nextOffset: ids.length > PAGE_SIZE ? offset + PAGE_SIZE : null };
}

const appendReviewLua = `
  local function append_review(record_key, review_key, proposed_json)
    local current = redis.call('LINDEX', review_key, -1)
    if current then
      local previous = cjson.decode(current)
      local proposed = cjson.decode(proposed_json)
      if previous.decision == proposed.decision and previous.reason == proposed.reason and previous.evidence == proposed.evidence and previous.observation == proposed.observation then return {2, current} end
      return {0, current}
    end
    local ttl = redis.call('PTTL', record_key)
    if ttl <= 0 or redis.call('HEXISTS', record_key, 'manifest') == 0 then return {-1, ''} end
    redis.call('RPUSH', review_key, proposed_json)
    redis.call('PEXPIRE', review_key, ttl)
    return {1, proposed_json}
  end`;

export async function recordGradingFailureReview(id: string, input: FailureReviewInput): Promise<FailureReview> {
  if (!validFailureId(id) || !validFailureReview(input)) throw new Error("FAILURE_REVIEW_INVALID");
  // A disposition write must not decrypt or even fetch a legacy manifest.
  // Safe metadata may be absent on older records; do not infer its fields.
  const safe = await redis().hget<unknown>(recordKey(id), "admin_metadata");
  const metadata = safeMetadata(typeof safe === "string" ? JSON.parse(safe) : safe, id, false);
  const review: FailureReview = { id, createdAt: Date.now(), decision: input.decision, reason: input.reason, evidence: input.evidence, ...(input.observation ? { observation: input.observation } : {}), stage: metadata.stage, code: metadata.code };
  const result = await redis().eval<unknown[], [number, unknown]>(`-- failure:review-append
    ${appendReviewLua}
    return append_review(KEYS[1], KEYS[2], ARGV[1])`, [recordKey(id), reviewKey(id)], [JSON.stringify(review)]);
  if (result[0] === -1) throw new Error("FAILURE_NOT_FOUND");
  if (result[0] === 0) throw new Error("FAILURE_REVIEW_CONFLICT");
  return safeReview(result[1], id);
}

export type TimestampReviewResult = {
  outcome: "recorded" | "already_recorded" | "not_found" | "ambiguous" | "conflict";
  matchedRecords: number;
  decision: FailureReviewInput["decision"];
};

/** Internal operator helper. Record IDs and legacy manifests never leave Redis.
 * Exact capture times must already have been reviewed; this is not a discovery
 * or timestamp-based public write API. */
export async function recordGradingFailureReviewByTimestamp(capturedAtMs: number, input: FailureReviewInput): Promise<TimestampReviewResult> {
  if (!Number.isSafeInteger(capturedAtMs) || capturedAtMs <= 0 || !validFailureReview(input)) throw new Error("FAILURE_REVIEW_INVALID");
  const proposed = { createdAt: Date.now(), decision: input.decision, reason: input.reason, evidence: input.evidence, ...(input.observation ? { observation: input.observation } : {}) };
  const result = await redis().eval<unknown[], [number, number]>(`-- failure:review-by-timestamp
    ${appendReviewLua}
    local ids = redis.call('ZRANGEBYSCORE', KEYS[1], ARGV[1], ARGV[1], 'LIMIT', 0, 2)
    if #ids == 0 then return {-1, 0} end
    if #ids ~= 1 then return {-3, 2} end
    local id = ids[1]
    local record_key = '${PREFIX}:record:' .. id
    if redis.call('PTTL', record_key) <= 0 or redis.call('HEXISTS', record_key, 'manifest') == 0 then return {-1, 0} end
    local proposed = cjson.decode(ARGV[2])
    proposed.id = id
    proposed.stage = 'unknown'
    proposed.code = 'UNKNOWN'
    local safe = redis.call('HGET', record_key, 'admin_metadata')
    if safe then
      local ok, metadata = pcall(cjson.decode, safe)
      if ok and type(metadata) == 'table' then
        local stages = {${stages.map(stage => `['${stage}']=true`).join(",")}}
        local codes = {${FAILURE_METADATA_CODES.map(code => `['${code}']=true`).join(",")}}
        if stages[metadata.stage] then proposed.stage = metadata.stage end
        if codes[metadata.code] then proposed.code = metadata.code end
      end
    end
    local result = append_review(record_key, '${PREFIX}:review:' .. id, cjson.encode(proposed))
    return {result[1], 1}`, [INDEX], [capturedAtMs, JSON.stringify(proposed)]);
  const outcome = ({ 1: "recorded", 2: "already_recorded", 0: "conflict", "-1": "not_found", "-3": "ambiguous" } as const)[result[0] as 1 | 2 | 0 | -1 | -3];
  if (!outcome || ![0, 1, 2].includes(result[1])) throw new Error("FAILURE_REVIEW_INVALID");
  return { outcome, matchedRecords: result[1], decision: input.decision };
}

export type FailureReviewCounts = { scanned: number; active: number; open: number; closed: number; recovered: number; closedWithoutRecovery: number; unavailable: number; nextOffset: number | null };
/** Bounded, read-only operator observation; no ID or diagnostic payload return. */
export async function getGradingFailureReviewCounts(offset = 0, limit = 100): Promise<FailureReviewCounts> {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error("FAILURE_REVIEW_INVALID");
  const now = Date.now();
  const raw = await redis().eval<unknown[], unknown>(`-- failure:review-counts
    local ids = redis.call('ZREVRANGEBYSCORE', KEYS[1], ARGV[1], ARGV[2], 'LIMIT', ARGV[3], tonumber(ARGV[4]) + 1)
    local n = math.min(#ids, tonumber(ARGV[4]))
    local counts = {scanned=n,active=0,open=0,closed=0,recovered=0,closedWithoutRecovery=0,unavailable=0,nextOffset=-1}
    if #ids > n then counts.nextOffset = tonumber(ARGV[3]) + n end
    for i = 1, n do
      local record_key = '${PREFIX}:record:' .. ids[i]
      if redis.call('PTTL', record_key) > 0 and redis.call('HEXISTS', record_key, 'manifest') == 1 then
        counts.active = counts.active + 1
        local current = redis.call('LINDEX', '${PREFIX}:review:' .. ids[i], -1)
        if not current then counts.open = counts.open + 1
        else
          local ok, review = pcall(cjson.decode, current)
          if ok and type(review) == 'table' and review.decision == 'recovered' then
            counts.closed = counts.closed + 1; counts.recovered = counts.recovered + 1
          elseif ok and type(review) == 'table' and review.decision == 'closed_without_recovery' then
            counts.closed = counts.closed + 1; counts.closedWithoutRecovery = counts.closedWithoutRecovery + 1
          else counts.unavailable = counts.unavailable + 1 end
        end
      else counts.unavailable = counts.unavailable + 1 end
    end
    return cjson.encode(counts)`, [INDEX], [now, now - TTL * 1000, offset, limit]);
  const value = (typeof raw === "string" ? JSON.parse(raw) : raw) as Record<string, unknown>;
  const result = {} as FailureReviewCounts;
  for (const name of ["scanned", "active", "open", "closed", "recovered", "closedWithoutRecovery", "unavailable"] as const) {
    if (!Number.isSafeInteger(value?.[name]) || Number(value[name]) < 0 || Number(value[name]) > limit) throw new Error("FAILURE_REVIEW_INVALID");
    result[name] = value[name] as number;
  }
  // Redis/REST clients differ in how cjson.null is represented. The script uses
  // an integer sentinel so an omitted/null/object value cannot hide pagination.
  if (value.nextOffset !== -1 && (!Number.isSafeInteger(value.nextOffset) || Number(value.nextOffset) !== offset + limit)) throw new Error("FAILURE_REVIEW_INVALID");
  result.nextOffset = value.nextOffset === -1 ? null : value.nextOffset as number;
  return result;
}

export async function saveGradingFailure(input: GradingFailureInput): Promise<string | null> {
  const client = redis();
  const now = Date.now();
  const actor = createHmac("sha256", encryptionKey()).update(input.accountEmail ? "account:" + input.accountEmail.trim().toLowerCase() : "ip:" + input.clientIp).digest("hex");
  const allowed = await client.eval<unknown[], number>(`-- failure:limit
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then redis.call('EXPIRE', KEYS[1], 3600) end
    return count <= 5 and 1 or 0`, [`${PREFIX}:limit:${actor}:${Math.floor(now / 3600000)}`], []);

  const id = randomUUID();
  const size = Object.values(input.inputs).reduce<number>((sum, value) => sum + (typeof value === "string" ? Buffer.byteLength(value) : 0), 0)
    + input.files.reduce((sum, { file }) => sum + file.size, 0);
  const complete = Boolean(allowed) && size <= MAX_INPUT_BYTES;
  const item: GradingFailureSummary = {
    id, requestId: input.requestId.slice(0, 200), createdAt: now, expiresAt: now + TTL * 1000,
    stage: input.stage, code: input.code, accountEmail: input.accountEmail,
    mode: input.mode, language: input.language, captureStatus: complete ? "complete" : "metadata_only",
  };
  const archive: FailureArchive = {
    ...item,
    inputs: complete ? input.inputs : { rubricSource: input.inputs.rubricSource, rubricId: input.inputs.rubricId, rubricText: null, assignmentText: null, assignmentInstructions: "", extractedRubricText: null, extractedAssignmentText: null },
    files: input.files.map(({ field, file }) => ({ field, name: file.name, type: file.type, size: file.size })),
    fileContents: [],
    structureModel: process.env.STRUCTURE_MODEL?.trim() || null,
    evaluationModel: process.env.EVALUATION_MODEL?.trim() || null,
    deployment: process.env.VERCEL_GIT_COMMIT_SHA || null,
    captureNote: complete ? null : !allowed ? "The five-originals-per-hour collection limit was reached; only metadata was retained." : "Input exceeded the 64 MiB diagnostic archive limit; only metadata was retained.",
  };
  if (complete) {
    for (const { file } of input.files) archive.fileContents.push(Buffer.from(await file.arrayBuffer()).toString("base64"));
  }
  const encrypted = encrypt(JSON.stringify(archive), id + ":archive");
  const chunks = Math.ceil(encrypted.length / CHUNK_SIZE);
  const key = recordKey(id);
  const expires = Math.floor(item.expiresAt / 1000);
  let committed = false;
  try {
    // Every partial record expires even if the worker is interrupted mid-write.
    await client.eval(`-- failure:init
      redis.call('HSET', KEYS[1], 'pending', '1')
      redis.call('EXPIREAT', KEYS[1], ARGV[1]); return 1`, [key], [expires]);
    for (let offset = 0; offset < chunks; offset += 8) {
      const args: string[] = [];
      for (let i = offset; i < Math.min(chunks, offset + 8); i++) args.push("c:" + i, encrypted.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
      const written = await client.eval(`-- failure:chunks
        if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
        redis.call('HSET', KEYS[1], unpack(ARGV)); return 1`, [key], args);
      if (!written) throw new Error("FAILURE_ARCHIVE_EXPIRED");
    }
    const manifest = encrypt(JSON.stringify({ item, chunks } satisfies Manifest), id + ":manifest");
    const owner = input.accountEmail ? ownerKey(input.accountEmail) : INDEX;
    const saved = await client.eval(`-- failure:commit
      if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
      redis.call('HSET', KEYS[1], 'manifest', ARGV[1], 'admin_metadata', ARGV[6]); redis.call('HDEL', KEYS[1], 'pending')
      for i = 2, 3 do
        redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', ARGV[5])
        redis.call('ZADD', KEYS[i], ARGV[3], ARGV[2]); redis.call('EXPIRE', KEYS[i], ARGV[4])
      end
      return 1`, [key, INDEX, owner], [manifest, id, now, TTL, now - TTL * 1000, JSON.stringify(safeMetadata(item, id, false))]);
    if (!saved) throw new Error("FAILURE_ARCHIVE_EXPIRED");
    committed = true;
    return id;
  } finally {
    if (!committed) await redis(2000).del(key).catch(() => {});
  }
}

export async function listGradingFailures(offset = 0): Promise<GradingFailurePage> {
  const client = redis();
  const ids = await client.zrange<string[]>(INDEX, offset, offset + PAGE_SIZE, { rev: true });
  const records = await Promise.all(ids.slice(0, PAGE_SIZE).map(async id => decodeManifest(await client.hget<string>(recordKey(id), "manifest"), id)));
  return { items: records.flatMap(record => record ? [record.item] : []), nextOffset: ids.length > PAGE_SIZE ? offset + PAGE_SIZE : null };
}

export async function getGradingFailure(id: string): Promise<FailureArchive | null> {
  if (!validFailureId(id)) return null;
  const client = redis();
  const manifest = decodeManifest(await client.hget<string>(recordKey(id), "manifest"), id);
  if (!manifest) return null;
  const parts: string[] = [];
  for (let offset = 0; offset < manifest.chunks; offset += 8) {
    const batch = await Promise.all(Array.from({ length: Math.min(8, manifest.chunks - offset) }, (_, i) => client.hget<string>(recordKey(id), "c:" + (offset + i))));
    if (batch.some(part => typeof part !== "string")) throw new Error("FAILURE_ARCHIVE_INCOMPLETE");
    parts.push(...batch as string[]);
  }
  if (manifest.item.expiresAt <= Date.now()) return null;
  return JSON.parse(decrypt(parts.join(""), id + ":archive")) as FailureArchive;
}

export async function deleteGradingFailure(id: string): Promise<void> {
  if (!validFailureId(id)) return;
  const client = redis();
  const manifest = decodeManifest(await client.hget<string>(recordKey(id), "manifest"), id);
  await client.eval(`-- failure:delete
    redis.call('DEL', KEYS[1]); redis.call('ZREM', KEYS[2], ARGV[1]); redis.call('ZREM', KEYS[3], ARGV[1]); return 1`,
  [recordKey(id), INDEX, manifest?.item.accountEmail ? ownerKey(manifest.item.accountEmail) : INDEX], [id]);
}

export async function deleteGradingFailuresForAccount(email: string): Promise<void> {
  const client = redis();
  const index = ownerKey(email);
  const ids = await client.zrange<string[]>(index, 0, -1);
  for (const id of ids) await deleteGradingFailure(id);
  await client.del(index);
}
