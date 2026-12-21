export const CANCELLATION_REASONS = ["no_current_need", "price", "feedback", "other"] as const;
export type CancellationReason = (typeof CANCELLATION_REASONS)[number];
export type CancellationSnapshot = {
  status: string;
  cancel_at?: number | null;
  canceled_at?: number | null;
  cancel_at_period_end?: boolean;
  cancellation_details?: { reason?: string | null; feedback?: string | null; comment?: string | null } | null;
};
export function isSurveyReason(value: unknown): value is CancellationReason {
  return CANCELLATION_REASONS.some((reason) => reason === value);
}
export function canStartCancellationSurvey(snapshot: CancellationSnapshot): boolean {
  return ["active", "trialing"].includes(snapshot.status) && !snapshot.cancel_at &&
    !snapshot.canceled_at && !snapshot.cancel_at_period_end;
}
export function confirmedCancellationAt(snapshot: CancellationSnapshot, startedAt: number, now: number): number | null {
  const at = snapshot.canceled_at;
  const detail = snapshot.cancellation_details;
  if (typeof at !== "number" || !Number.isSafeInteger(at) || at < startedAt || at > now) return null;
  if (detail?.reason !== "cancellation_requested" || detail.feedback || detail.comment?.trim()) return null;
  if (snapshot.status === "canceled") return at;
  if (["active", "trialing"].includes(snapshot.status) &&
      (snapshot.cancel_at_period_end || (typeof snapshot.cancel_at === "number" && snapshot.cancel_at > now))) return at;
  return null;
}
