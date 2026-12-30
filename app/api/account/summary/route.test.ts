import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { FREE_TRIAL_LIMIT } from "../../../../src/config/plans";

const calls: string[] = [];
let email: string | null = null;
let balance = 0;
let pro = false;
let inactive: { currentPeriodEnd: number; status: string } | null = null;
let releaseBalance: () => void;
const pending = new Promise<void>(resolve => { releaseBalance = resolve; });

mock.module("../../../../src/lib/creditSession.ts", { namedExports: {
  getCreditEmailFromCookie: () => email,
} });
mock.module("../../../../src/lib/credits.ts", { namedExports: {
  getCreditBalanceForRequest: async () => { calls.push("balance"); await pending; return balance; },
} });
mock.module("../../../../src/lib/accountEntitlements.ts", { namedExports: {
  hasAccountEntitlementStore: () => true,
  getAccountEntitlementByEmail: async () => { calls.push("plan"); return pro || inactive; },
  isActiveProAccountEntitlement: (active: unknown) => active === true,
  isAccountEntitlementStoreUnavailableError: () => false,
} });
mock.module("../../../../src/lib/freeUsage.ts", { namedExports: {
  getFreeEvaluateUsageCount: async () => { calls.push("usage"); return 1; },
} });
const { GET } = await import("./route");
const read = () => GET(new Request("http://localhost/api/account/summary"));

test("account checks overlap and preserve guest, paid and free allowances", async () => {
  email = "student@example.invalid";
  const response = read();
  assert.deepEqual(calls, ["balance", "plan"], "do not wait for credit storage to start the plan lookup");
  releaseBalance();
  const free = await (await response).json();
  assert.equal(free.signedIn, true);
  assert.equal(free.plan, "free");
  assert.equal(free.checkRenewal, false);
  assert.equal(free.remainingEvaluations, FREE_TRIAL_LIMIT - 1);

  balance = 5;
  const pack = await (await read()).json();
  assert.equal(pack.plan, "topup");
  assert.equal(pack.remainingEvaluations, FREE_TRIAL_LIMIT - 1 + balance);
  calls.length = 0;
  pro = true;
  const active = await (await read()).json();
  assert.equal(active.plan, "pro");
  assert.equal(active.checkRenewal, false);
  assert.equal(active.remainingEvaluations, null);
  assert.deepEqual(calls, ["balance", "plan"]);

  calls.length = 0;
  email = null;
  balance = 0;
  const guest = await (await read()).json();
  assert.equal(guest.signedIn, false);
  assert.ok(!guest.checkRenewal);
  assert.equal(guest.plan, "free");
  assert.deepEqual(calls, ["balance"]);
});

test("inactive access can prompt a separate renewal check without affecting credits", async () => {
  releaseBalance();
  email = "student@example.invalid";
  balance = 4;
  pro = false;
  const now = Math.floor(Date.now() / 1000);
  for (const [status, seconds, expected] of [
    ["canceled", 86400, true], ["active", -86400, true], ["canceled", -86400, false],
    ["active", -40 * 86400, false],
  ] as const) {
    inactive = { status, currentPeriodEnd: now + seconds };
    const response = await read();
    const data = await response.json();
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(data.checkRenewal, expected);
    assert.equal(data.plan, "topup");
    assert.equal(data.remainingEvaluations, FREE_TRIAL_LIMIT - 1 + balance);
  }
});
