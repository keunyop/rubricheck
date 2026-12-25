import { pathToFileURL } from "node:url";
import { rubricFileLua } from "../src/lib/rubricFileRetention.ts";
import { pipeline, scan } from "./redis-storage.mjs";

// Read and decide inside one script per rubric. The scan is only a list of
// candidates. A concurrent grade, re-upload or removal wins before this runs.
export const inspectRubric = `
  ${rubricFileLua}
  local raw = redis.call('HGET', KEYS[1], ARGV[1])
  if not raw then return {'gone', 0, 0, 0, 0} end
  local item = cjson.decode(raw)
  local clock = redis.call('TIME')
  local now = tonumber(clock[1])*1000 + math.floor(tonumber(clock[2])/1000)
  if item.id ~= ARGV[1] or type(item.lastUsedAt) ~= 'number' or
    item.lastUsedAt < 1700000000000 or item.lastUsedAt > now + 60000 or
    item.lastUsedAt ~= math.floor(item.lastUsedAt) or
    redis.call('HEXISTS', KEYS[2], 'record') ~= 1 or redis.call('PTTL', KEYS[2]) ~= -1 then
    return {'invalid', 0, 0, 0, 0}
  end
  local fields = fileFields(KEYS[2])
  if #fields == 0 then return {'noFiles', 0, 0, 0, 0} end
  local files, bytes, mismatch = {}, 0, 0
  local deadline = item.lastUsedAt + retention
  local deadlines = redis.call('HPEXPIRETIME', KEYS[2], 'FIELDS', #fields, unpack(fields))
  for i, field in ipairs(fields) do
    files[string.match(field, '^f:(%d+):')] = true
    bytes = bytes + redis.call('HSTRLEN', KEYS[2], field)
    if deadlines[i] ~= deadline then mismatch = mismatch + 1 end
  end
  local count = 0
  for _ in pairs(files) do count = count + 1 end
  if type(item.files) ~= 'table' or #item.files ~= count then return {'invalid', count, #fields, bytes, mismatch} end
  local expired = deadline <= now
  if ARGV[2] == 'apply' then
    if expired then
      local record = redis.call('HGET', KEYS[2], 'record')
      item.files = {}
      local listing = cjson.encode(item)
      local removed = removeFiles(KEYS[2], fields)
      if removed ~= #fields or redis.call('HGET', KEYS[2], 'record') ~= record then
        error('RUBRIC_CLEANUP_FAILED')
      end
      redis.call('HSET', KEYS[1], ARGV[1], listing)
    elseif mismatch > 0 then
      expireFiles(KEYS[2], fields, item.lastUsedAt)
    end
  end
  return {expired and 'expired' or 'active', count, #fields, bytes, mismatch}
`;

export async function inspectLibraries(apply = false) {
  const keys = (await scan("rubricheck:rubrics:{*}")).filter(key => /^rubricheck:rubrics:\{[a-f0-9]{64}\}$/.test(key));
  const summary = {};
  for (let i = 0; i < keys.length; i += 40) {
    const batch = keys.slice(i, i + 40);
    const ids = await pipeline(batch.map(key => ["HKEYS", key]));
    const commands = ids.flatMap((fields, index) => fields.map(id => {
      if (!/^[a-f0-9]{64}$/.test(id)) throw Error("UNEXPECTED_RUBRIC_ID");
      const key = batch[index];
      return ["EVAL", inspectRubric, 2, key, key + ":data:" + id, id, apply ? "apply" : "inspect"];
    }));
    for (let j = 0; j < commands.length; j += 40) {
      const results = await pipeline(commands.slice(j, j + 40));
      for (const [status, files, chunks, bytes, mismatched] of results) {
        const group = summary[status] ??= { rubrics: 0, files: 0, chunks: 0, bytes: 0, mismatched: 0 };
        group.rubrics++;
        group.files += files;
        group.chunks += chunks;
        group.bytes += bytes;
        group.mismatched += mismatched;
      }
    }
  }
  console.log(apply ? "Applied" : "Inspected", { accounts: keys.length, summary });
  if (summary.invalid) throw Error("INVALID_RUBRIC_RECORDS");
  return summary;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await inspectLibraries();
  if (process.argv[2] === "--apply") {
    await inspectLibraries(true);
    const check = await inspectLibraries();
    if (check.active?.mismatched || check.expired) throw Error("VERIFY_RETENTION");
  }
}
