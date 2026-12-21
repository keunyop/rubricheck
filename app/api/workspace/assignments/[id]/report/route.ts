import { revisionReport, REPORT_MIME } from "../../../../../../lib/revisionReport";
import { createRequestContext, errorResponse } from "../../../../../../src/lib/apiError";
import { getArchivedAssignment } from "../../../../../../src/lib/assignmentWorkspace";
import { getCreditEmailFromCookie } from "../../../../../../src/lib/creditSession";
import { getEvaluation } from "../../../../../../src/lib/evaluationRecovery";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = createRequestContext(request);
  const email = getCreditEmailFromCookie(request);
  if (!email) return errorResponse(context, 401, "AUTH_REQUIRED", "Log in to download this report.");
  try {
    const { id } = await params;
    const archived = await getArchivedAssignment(email, id);
    // A successful upgrade may still be waiting for the workspace archive to refresh.
    const record = !archived || archived.result.access_tier === "free"
      ? await getEvaluation(id, email) ?? archived : archived;
    if (!record || record.result.evaluation_id !== id) {
      return errorResponse(context, 404, "ASSIGNMENT_NOT_FOUND", "This assignment is no longer available.");
    }
    const { result, mode } = record;
    if (result.access_tier !== "topup" && result.access_tier !== "pro") {
      return errorResponse(context, 403, "DETAILED_RESULT_REQUIRED", "Reports require a detailed evaluation.");
    }
    return new Response(await revisionReport(result, mode), { headers: {
      "Content-Type": REPORT_MIME,
      "Content-Disposition": 'attachment; filename="RubriCheck-revision.docx"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return errorResponse(context, 503, "REPORT_UNAVAILABLE", "Could not download the report. Try again.");
  }
}
