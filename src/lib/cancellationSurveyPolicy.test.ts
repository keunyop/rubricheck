import test from "node:test";
import assert from "node:assert/strict";
import { canStartCancellationSurvey, confirmedCancellationAt, isSurveyReason } from "./cancellationSurveyPolicy.ts";

const start = 200;
const now = 215;
const requested = { reason: "cancellation_requested" };
const trial = { status: "trialing", canceled_at: 210, cancel_at: 500, cancel_at_period_end: false, cancellation_details: requested };
test("the actual Stripe trial shape qualifies even though cancel_at_period_end is false", () => {
  assert.equal(confirmedCancellationAt(trial, start, now), 210);
});
test("return without cancel, ordinary visit or abandoned Stripe flow must not yield a survey", () => {
  assert.equal(confirmedCancellationAt({ status: "trialing" }, start, now), null);
  assert.equal(confirmedCancellationAt({ status: "active", cancel_at: 500 }, start, now), null);
});
test("confirmed active period-end and immediate cases qualify independently", () => {
  assert.equal(confirmedCancellationAt({ ...trial, status: "active", cancel_at: null, cancel_at_period_end: true }, start, now), 210);
  assert.equal(confirmedCancellationAt({ ...trial, status: "canceled", cancel_at: null }, start, now), 210);
});
test("decisions can’t be taken from a prior cancellation, future event or reversed schedule", () => {
  assert.equal(confirmedCancellationAt({ ...trial, canceled_at: 190 }, start, now), null);
  assert.equal(confirmedCancellationAt({ ...trial, canceled_at: 220 }, start, now), null);
  assert.equal(confirmedCancellationAt({ ...trial, cancel_at: null }, start, now), null);
});
test("avoid duplicate feedback including Stripe-hosted feedback and comments", () => {
  assert.equal(confirmedCancellationAt({ ...trial, cancellation_details: { ...requested, feedback: "too_expensive" } }, start, now), null);
  assert.equal(confirmedCancellationAt({ ...trial, cancellation_details: { ...requested, comment: "done" } }, start, now), null);
});
test("payment failure, missing confirmation reason and non-active subscriptions exclude the survey", () => {
  assert.equal(confirmedCancellationAt({ ...trial, status: "canceled", cancellation_details: { reason: "payment_failed" } }, start, now), null);
  assert.equal(confirmedCancellationAt({ ...trial, cancellation_details: null }, start, now), null);
  assert.equal(confirmedCancellationAt({ ...trial, status: "incomplete" }, start, now), null);
});
test("baseline survey tracking is limited to active or trial subscriptions not already ending", () => {
  assert.equal(canStartCancellationSurvey({ status: "trialing" }), true);
  assert.equal(canStartCancellationSurvey({ status: "active", cancel_at_period_end: true }), false);
  assert.equal(canStartCancellationSurvey({ status: "active", cancel_at: 500 }), false);
  assert.equal(canStartCancellationSurvey({ status: "canceled" }), false);
  assert.equal(canStartCancellationSurvey({ status: "incomplete" }), false);
});
test("only approved enum values, never arbitrary text or PII, are accepted", () => {
  for (const value of ["no_current_need", "price", "feedback", "other"]) assert.equal(isSurveyReason(value), true);
  for (const value of [undefined, null, "skip", "PRICE", "person@example.invalid", [], {}]) assert.equal(isSurveyReason(value), false);
});
