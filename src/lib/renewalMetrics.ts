import { Redis } from "@upstash/redis";
import { timingSafeEqual } from "node:crypto";
import type Stripe from "stripe";
import * as growth from "./growthServer";

const DAY = 86400000;
const steps = ["shown", "blocked", "opened", "restored"] as const;
type Step = typeof steps[number];
const keys = steps.map(step => "rubricheck:{renewal-v1}:" + step);
const invoiceKey = (id: string) => growth.growthHash("renewal-invoice:" + id);

// A short-lived signed receipt proves that the server found a payable renewal.
// It provides no access to billing and never contains a customer or invoice ID.
export function noticeReceipt(request: Request, email: string, invoiceId: string) {
  if (!growth.growthEnabled() || !growth.growthConsent(request)) return null;
  const body = invoiceKey(invoiceId) + "." + (Date.now() + 30 * 60000);
  return body + "." + growth.growthHash("notice:" + email + ":" + body);
}

export function verifyReceipt(token: unknown, email: string) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}\.\d{13}\.[a-f0-9]{64}$/.test(token)) return null;
  const [key, expiry, sig] = token.split(".");
  if (Number(expiry) < Date.now()) return null;
  const expected = growth.growthHash("notice:" + email + ":" + key + "." + expiry);
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? key : null;
}

// One opaque member per invoice. Do not store unobserved auto-renewals.
// Record clicks as views too if the browser visibility request is still in flight.
const TOUCH = `
local member, step, at = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3])
if step == 4 and not redis.call('ZSCORE', KEYS[1], member) then return 0 end
if step ~= 4 then redis.call('ZADD', KEYS[1], 'NX', at, member) end
redis.call('ZADD', KEYS[step], 'NX', at, member)
for _,key in ipairs(KEYS) do
  redis.call('ZREMRANGEBYSCORE', key, '-inf', ARGV[4])
  redis.call('EXPIRE', key, 7776000)
end
return 1`;

async function bounded<T>(work: () => Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work(), new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ms); })]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function touchRenewal(key: string, step: Step, at = Date.now()) {
  return bounded(() => Redis.fromEnv().eval(TOUCH, keys, [key, steps.indexOf(step) + 1, at, Date.now() - 90 * DAY]), 500);
}

export async function recordInvoiceOpen(request: Request, id: string) {
  if (growth.growthEnabled() && growth.growthConsent(request)) await touchRenewal(invoiceKey(id), "opened");
}

// Only called from verified invoice.payment_succeeded handling. Do not infer
// recovery from a portal return, a new subscription or a different paid invoice.
export async function recordRestoredRenewal(invoice: Stripe.Invoice, sub: Stripe.Subscription) {
  const latest = typeof sub.latest_invoice === "string" ? sub.latest_invoice : sub.latest_invoice?.id;
  if (sub.status !== "active" || !invoice.id || latest !== invoice.id || invoice.billing_reason !== "subscription_cycle" ||
      invoice.status !== "paid" || !(invoice.amount_paid > 0) || !invoice.status_transitions.paid_at) return;
  await touchRenewal(invoiceKey(invoice.id), "restored", invoice.status_transitions.paid_at * 1000);
}

type Row = [string, number, number | null, number | null, number | null];
export function summarizeRenewals(rows: Row[], from: number, to: number) {
  function cohort(blockedOnly: boolean) {
    let shown = 0, opened = 0, restored = 0, restoredAfterOpen = 0;
    for (const [, seen, blocked, click, paid] of rows) {
      const start = blockedOnly ? blocked : seen;
      if (!start || start < from || start >= to) continue;
      // Stripe paid_at has second precision.
      const recovered = paid !== null && paid + 999 >= start && paid < to;
      const followed = click !== null && click >= start && click < to && (!recovered || click <= paid! + 999);
      if (paid !== null && paid + 999 < start) continue;
      shown++;
      if (followed) opened++;
      if (recovered) restored++;
      if (followed && recovered) restoredAfterOpen++;
    }
    return { shown, opened, restored, restoredAfterOpen, rate: shown ? restored / shown : null };
  }
  return { all: cohort(false), grading: cohort(true) };
}

export async function readRenewalMetrics(from: number, to: number) {
  return bounded(async () => {
    const redis = Redis.fromEnv();
    const data = await Promise.all(keys.map(key => redis.zrange<(string | number)[]>(key, 0, 10000, { withScores: true })));
    if (data.some(values => values.length > 20000)) return null;
    const maps = data.map(values => {
      const map = new Map<string, number>();
      for (let i = 0; i < values.length; i += 2) map.set(String(values[i]), Number(values[i + 1]));
      return map;
    });
    return summarizeRenewals(Array.from(maps[0], ([id, seen]) =>
      [id, seen, maps[1].get(id) ?? null, maps[2].get(id) ?? null, maps[3].get(id) ?? null]), from, to);
  }, 1600);
}
