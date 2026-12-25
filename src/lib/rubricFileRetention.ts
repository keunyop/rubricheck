export const RUBRIC_FILE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// Shared with the backfill. Only binary fields get an expiry. The "record"
// field and the account's library index must survive the last file expiring.
export const rubricFileLua = `
  local retention = ${RUBRIC_FILE_RETENTION_MS}
  local function fileFields(key)
    local fields = {}
    for _, field in ipairs(redis.call('HKEYS', key)) do
      if string.match(field, '^f:%d+:%d+$') then table.insert(fields, field) end
    end
    return fields
  end
  local function expireFiles(key, fields, used)
    if #fields == 0 then return end
    local statuses = redis.call('HPEXPIREAT', key, used + retention, 'FIELDS', #fields, unpack(fields))
    for _, status in ipairs(statuses) do
      if status ~= 1 then error('RUBRIC_EXPIRY_FAILED') end
    end
  end
  local function removeFiles(key, fields)
    if #fields == 0 then return 0 end
    return redis.call('HDEL', key, unpack(fields))
  end
`;
