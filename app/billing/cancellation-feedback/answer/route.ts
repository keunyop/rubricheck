import { NextRequest, NextResponse } from "next/server";
import { getCreditEmailFromCookie } from "../../../../src/lib/creditSession";
import { isSurveyReason } from "../../../../src/lib/cancellationSurveyPolicy";
import { CANCEL_SURVEY_COOKIE, saveCancellationSurvey } from "../../../../src/lib/cancellationSurveyServer";
export const runtime = "nodejs";

async function readAnswer(request: NextRequest) {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let encoded = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 256) { await reader.cancel(); return null; }
      encoded += decoder.decode(value, { stream: true });
    }
    const fields = new URLSearchParams(encoded + decoder.decode());
    return fields.size === 1 ? fields.get("reason") : null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: NextRequest) {
  // This endpoint is exclusively for the same-site form, never a cancellation request.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new NextResponse(null, { status: 403 });
  const email = getCreditEmailFromCookie(request);
  const token = request.cookies.get(CANCEL_SURVEY_COOKIE)?.value;
  if (!email || !token) return new NextResponse(null, { status: 401 });
  const answer = await readAnswer(request).catch(() => null);
  if (!isSurveyReason(answer) && answer !== "skip") return new NextResponse(null, { status: 400 });
  await saveCancellationSurvey(email, token, answer === "skip" ? null : answer).catch(() => false);
  const response = new NextResponse(null, { status: 303, headers: { Location: "/pricing", "Cache-Control": "no-store" } });
  response.cookies.set(CANCEL_SURVEY_COOKIE, "", { path: "/billing/cancellation-feedback", maxAge: 0 });
  return response;
}
