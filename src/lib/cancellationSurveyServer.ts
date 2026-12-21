import { createHash, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { includesProLookupKey } from "../config/proCheckout";
import { getStripeClient } from "./stripeServer";
import { canStartCancellationSurvey, confirmedCancellationAt, type CancellationReason } from "./cancellationSurveyPolicy";

export const CANCEL_SURVEY_COOKIE = "rubricheck_cancel_survey";
export const CANCEL_SURVEY_TTL = 60 * 60;
const RETENTION_SECONDS = 90 * 86400;
type Attempt = { owner: string; customerId: string; subscriptions: string[]; startedAt: number };
const key = (token: string) => "rubricheck:cancel-survey:attempt:" + token;
const currentTime = () => Math.floor(Date.now() / 1000);
const hash = (input: string) => createHash("sha256").update(input).digest("hex");
const ownerKey = (token: string, sessionEmail: string) => hash(token + ":" + sessionEmail);

export function cancellationSurveyEnabled() {
  return process.env.BILLING_CANCEL_SURVEY_ENABLED === "1";
}
function surveyStore() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) throw new Error("CANCEL_SURVEY_STORE_UNAVAILABLE");
  return new Redis({ url, token, retry: { retries: 0 }, signal: AbortSignal.timeout(1_500) });
}

export async function beginCancellationSurvey(email: string, customerId: string): Promise<string | null> {
  if (!cancellationSurveyEnabled()) return null;
  const startedAt = currentTime();
  const stripe = getStripeClient();
  const { data, has_more } = await stripe.subscriptions.list(
    { customer: customerId, limit: 10, status: "all" }, { timeout: 1_500, maxNetworkRetries: 0 },
  );
  if (has_more) return null;
  const subscriptions = data.filter((sub) =>
    canStartCancellationSurvey(sub) &&
    includesProLookupKey(sub.items.data.map((item) => item.price?.lookup_key ?? "")),
  ).map((sub) => sub.id);
  if (!subscriptions.length) return null;
  const token = randomUUID();
  const stored = await surveyStore().set(key(token), {
    owner: ownerKey(token, email), customerId, subscriptions, startedAt,
  } satisfies Attempt, { ex: CANCEL_SURVEY_TTL, nx: true });
  return stored === "OK" ? token : null;
}

async function verifiedResponse(email: string, token?: string) {
  if (!cancellationSurveyEnabled() || !token || !/^[a-f0-9-]{36}$/.test(token)) return null;
  const store = surveyStore();
  const attempt = await store.get<Attempt>(key(token));
  if (!attempt || attempt.owner !== ownerKey(token, email) || currentTime() - attempt.startedAt >= CANCEL_SURVEY_TTL) return null;
  const stripe = getStripeClient();
  const matches = (await Promise.all(attempt.subscriptions.map(async (id) => {
    const sub = await stripe.subscriptions.retrieve(id, {}, { timeout: 1_500, maxNetworkRetries: 0 });
    if (sub.customer !== attempt.customerId) return null;
    const confirmedAt = confirmedCancellationAt(sub, attempt.startedAt, currentTime());
    return confirmedAt === null ? null : "rubricheck:cancel-survey:response:" + hash(sub.id + ":" + confirmedAt);
  }))).filter((value): value is string => value !== null);
  if (matches.length !== 1 || await store.exists(matches[0])) return null;
  return { store, responseKey: matches[0] };
}

export async function canShowCancellationSurvey(email: string, token?: string): Promise<boolean> {
  return Boolean(await verifiedResponse(email, token));
}
export async function saveCancellationSurvey(email: string, token: string | undefined, reason: CancellationReason | null) {
  const verified = await verifiedResponse(email, token);
  if (!verified) return false;
  const { store, responseKey } = verified;
  const result = await store.set(responseKey, { reason, day: new Date().toISOString().slice(0, 10) },
    { ex: RETENTION_SECONDS, nx: true });
  return result === "OK";
}
