import assert from "node:assert/strict";
import { mock, test } from "node:test";

const key = "f".repeat(64);
let balance = 9;
const calls: string[] = [];
mock.module("./creditSession.ts", { namedExports: {
  getCreditEmailFromCookie: () => "retry@example.com",
} });
mock.module("./accountEntitlements.ts", { namedExports: {
  hasAccountEntitlementStore: () => false,
  getAccountEntitlementByEmail: async () => null,
  isActiveProAccountEntitlement: () => false,
} });
mock.module("./supabaseRest.ts", { namedExports: {
  hasSupabaseConfig: () => true,
  selectSupabaseRows: async () => [],
  updateSupabaseRows: async () => [],
  callSupabaseRpc: async (name: string, args: Record<string, unknown>) => {
    if (name === "rubricheck_credit_balance") return balance;
    if (name === "rubricheck_reserve_free_evaluate") return { status: "exhausted", remaining: 0 };
    assert.equal(name, "rubricheck_reserve_one_credit");
    assert.equal(args.p_request_key, key);
    calls.push(name);
    return { reserved: false, duplicate: true, balance_after: balance };
  },
} });

test("paid evaluation retries keep their request key and never show a purchase prompt, even at zero balance", async () => {
  const saved = process.env;
  try {
    process.env = { ...saved, UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "" };
    const { checkUsageLimit } = await import("./usageLimit.ts");
    const req = new Request("https://example.com/api/grade");
    for (balance of [9, 0]) {
      const result = await checkUsageLimit(req, "evaluate", undefined, key);
      assert.equal(result.allowed, false);
      assert.equal(result.errorCode, "EVALUATION_ALREADY_COMPLETED");
      assert.equal(result.creditsBalance, balance);
      assert.equal(result.action, undefined);
      assert.equal(result.creditReservation, undefined);
    }
    assert.equal(calls.length, 2);
  } finally {
    process.env = saved;
  }
});
