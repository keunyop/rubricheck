import { pathToFileURL } from "node:url";

export async function pipeline(commands) {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) throw Error("CONFIG_MISSING");
  const response = await fetch(url + "/pipeline", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    redirect: "error", body: JSON.stringify(commands), signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error("REDIS_HTTP_" + response.status);
  const data = await response.json();
  if (data.length !== commands.length) throw Error("INVALID_PIPELINE_LENGTH");
  return data.map(({ result, error }, i) => {
    if (error) throw Error("REDIS_FAILED_" + commands[i][0]);
    return result;
  });
}

export async function scan(pattern = "*") {
  const keys = new Set();
  let cursor = "0";
  do {
    const [[next, page]] = await pipeline([["SCAN", cursor, "MATCH", pattern, "COUNT", 500]]);
    for (const key of page) keys.add(key);
    cursor = String(next);
  } while (cursor !== "0");
  return [...keys];
}

export function category(key) {
  if (["rubric_cache_hit", "rubric_cache_miss", "rubric_cache_skipped_no_user"].includes(key)) return "cache-metrics";
  if (key.startsWith("rubric_struct_cache:")) return "structure-cache";
  if (!key.startsWith("rubricheck:")) return "other";
  const [, kind, sub, detail] = key.split(":");
  if (kind === "rubrics") return detail === "data" ? "rubric-data" : detail === "pending" ? "rubric-upload" : "rubric-library";
  if (kind === "workspace") return detail === "result" ? "assignment-results" : "workspace";
  if (kind === "quiz") return detail ? "quiz-temporary" : "quiz";
  if (kind === "{grading-failures}") return sub === "record" ? "diagnostics" : "diagnostic-index-and-reviews";
  if (kind === "trial" && sub === "result") return "trial-result";
  return ["trial", "preferences", "evaluation", "evaluationCheckout", "{feedback}", "credits", "entitlement",
    "customerByEmail", "stripeLookupByEmail", "stripe", "cancel-survey", "usage", "rl", "restore", "fallback", "abuse"].includes(kind) ? kind : "unknown";
}

export async function audit() {
  const [info, size, time] = await pipeline([["INFO"], ["DBSIZE"], ["TIME"]]);
  const keys = await scan();
  const groups = {};
  let total = 0, files = 0, chunks = 0, referenced = 0, orphaned = 0, pending = 0;
  for (let i = 0; i < keys.length; i += 100) {
    const batch = keys.slice(i, i + 100);
    const results = await pipeline(batch.flatMap(key => [["MEMORY", "USAGE", key], ["TTL", key], ["TYPE", key]]));
    const hashes = [];
    batch.forEach((key, j) => {
      const [bytes, ttl, type] = results.slice(j * 3, j * 3 + 3);
      if (ttl === -2) return;
      if (!Number.isFinite(bytes)) throw Error("MEMORY_UNAVAILABLE");
      const name = category(key) + "/" + type;
      const group = groups[name] ??= { count: 0, memory: 0, persistent: 0, maxTtl: 0, payload: 0 };
      group.count++;
      group.memory += bytes;
      total += bytes;
      if (ttl === -1) group.persistent++;
      group.maxTtl = Math.max(group.maxTtl, ttl);
      if (type === "hash" || type === "string") hashes.push({ key, type, group });
    });
    if (!hashes.length) continue;
    const lengths = await pipeline(hashes.map(({ key, type }) => type === "string" ? ["STRLEN", key] : ["HKEYS", key]));
    const fields = [];
    hashes.forEach(({ key, type, group }, j) => {
      if (type === "string") { group.payload += lengths[j]; return; }
      for (const field of lengths[j]) fields.push({ key, field, group });
      if (category(key) === "diagnostics" && lengths[j].includes("pending")) pending++;
    });
    for (let offset = 0; offset < fields.length; offset += 300) {
      const part = fields.slice(offset, offset + 300);
      const bytes = await pipeline(part.map(({ key, field }) => ["HSTRLEN", key, field]));
      part.forEach(({ key, field, group }, j) => {
        group.payload += bytes[j];
        if (category(key) === "rubric-data" && field.startsWith("f:")) files += bytes[j];
        if (category(key) === "diagnostics" && field.startsWith("c:")) chunks += bytes[j];
      });
    }
    const records = batch.filter(k => category(k) === "rubric-data");
    if (records.length) {
      const matches = await pipeline(records.map(k => ["HEXISTS", ...k.split(":data:")]));
      for (const found of matches) { if (found) referenced++; else orphaned++; }
    }
  }
  console.log({ asOf: new Date(Number(time[0]) * 1000).toISOString(), size, scanned: keys.length, total, files, chunks, referenced, orphaned, pending });
  console.log(info.split(/\r?\n/).filter(l => /^(used_memory|maxmemory|.*data_size|.*disk_size|.*storage_size|.*dataset_size|db0):/.test(l)));
  console.table(Object.fromEntries(Object.entries(groups).sort((a, b) => b[1].memory - a[1].memory)));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await audit();
