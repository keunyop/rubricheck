import { createHash, randomUUID } from "node:crypto";
import { gradingFailureCode, queueGradingFailure } from "../../../src/lib/gradingFailureCapture";
import type { GradingFailureInput } from "../../../src/lib/gradingFailures";
import type { GradingFailureStage } from "../../../src/lib/gradingFailureTypes";
import { getRequestIp } from "../../../src/lib/freeUsageActor";
import { instrumentGrade } from "../../../src/lib/growthServer";
import { LOCALES, type Locale } from "../../../src/i18n/config";
import { getLanguagePreferences } from "../../../src/lib/languagePreferences";
import { generalRubric, ASSIGNMENT_INSTRUCTIONS_LIMIT } from "../../../lib/generalRubric";
import { editSavedRubric, getSavedRubric, saveRubric, validRubricId } from "../../../src/lib/rubricLibrary";
import { trialIdentity, reserveTrial, releaseTrial, completeTrial, setTrialCookie, TRIAL_TEXT_LIMIT, type TrialReservation } from "../../../src/lib/guestTrial";
import { saveEvaluation } from "../../../src/lib/evaluationRecovery";
import { archiveAssignment, getProject } from "../../../src/lib/assignmentWorkspace";
import { assignmentTitle } from "../../../src/lib/assignmentWorkspaceTypes";
import { NextResponse } from "next/server";
import { z } from "zod";

import { evaluateAssignment } from "../../../lib/evaluation";
import { buildFinalEvaluation, type FeedbackAccessTier } from "../../../lib/gradeFinalization";
import { detectHiddenAiAlert } from "../../../lib/hiddenAiAlert";
import { FileParseValidationError, parseFile } from "../../../lib/parse";
import { hashNormalizedEmail, structureRubric } from "../../../lib/rubricStructuring";
import { canReuseScoringBasis, reviewFirstRowImage, reviewScoreMismatch } from "../../../lib/rubricScoreReview";
import { verifiedRubricText } from "../../../lib/imageRubricTotal";
import { RUBRIC_CACHE_VERSION } from "../../../lib/rubricVersion";
import { GradingModeSchema, type GradingMode } from "../../../lib/schema";
import { createRequestContext, errorResponse } from "../../../src/lib/apiError";
import { canUseStrictMode, resolveAccountFeatureTier } from "../../../src/lib/accountFeatureAccess";
import { getCreditEmailFromCookie } from "../../../src/lib/creditSession";
import { getCreditBalanceForRequest, resolveCreditStorageTarget } from "../../../src/lib/credits";
import { buildFreeLimitReachedPayload } from "../../../src/lib/evaluateLimitPayload";
import {
  buildUsageLimitHeaders,
  checkUsageLimit,
  settleUsageReservation,
  type UsageCheckResult,
} from "../../../src/lib/usageLimit";
import {
  getAccountEntitlementByEmail,
  hasAccountEntitlementStore,
  isActiveProAccountEntitlement,
} from "../../../src/lib/accountEntitlements";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_FIELD_UPLOAD_BYTES = 30 * 1024 * 1024;
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const GradeRequestSchema = z.object({
  resultLanguage: z.enum(LOCALES).optional(),
  mode: GradingModeSchema.default("standard"),
  rubricSource: z.enum(["provided", "general", "saved"]).default("provided"),
  rubricId: z.string().refine(validRubricId).optional(),
  assignmentInstructions: z.string().trim().max(ASSIGNMENT_INSTRUCTIONS_LIMIT).default(""),
});
const JsonGradeRequestSchema = GradeRequestSchema.extend({
  rubricText: z.string().trim().optional(),
  assignmentText: z.string().trim().min(1),
}).refine(data => data.rubricSource !== "provided" || Boolean(data.rubricText));

type FieldName = "rubric" | "assignment";

type UploadedFileValidationResult =
  | { code: "FILE_TOO_LARGE"; field: FieldName }
  | { code: "FILE_TOTAL_TOO_LARGE"; field: FieldName }
  | { code: "MULTI_FILE_IMAGES_ONLY"; field: FieldName };

function getUploadedFiles(formData: FormData, fieldName: FieldName): File[] {
  return formData.getAll(fieldName).filter((value): value is File => value instanceof File && value.size > 0);
}

function normalizeFormText(value: string): string {
  // Multipart serialization expands textarea line breaks to CRLF.
  return value.replace(/\r\n/g, "\n");
}

function getTextInput(formData: FormData, fieldName: "rubricText" | "assignmentText"): string | null {
  const value = formData.get(fieldName);
  return typeof value === "string" && value.trim() ? normalizeFormText(value) : null;
}

function getFileExtension(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

function isImageFile(file: File): boolean {
  return IMAGE_EXTENSIONS.has(getFileExtension(file.name));
}

function validateUploadedFiles(files: File[], fieldName: FieldName): UploadedFileValidationResult | null {
  if (files.some((file) => file.size > MAX_FILE_SIZE_BYTES)) {
    return { code: "FILE_TOO_LARGE", field: fieldName };
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > MAX_TOTAL_FIELD_UPLOAD_BYTES) {
    return { code: "FILE_TOTAL_TOO_LARGE", field: fieldName };
  }

  if (files.length > 1 && !files.every((file) => isImageFile(file))) {
    return { code: "MULTI_FILE_IMAGES_ONLY", field: fieldName };
  }

  return null;
}

function mapFieldParseError(error: unknown, field: FieldName): never {
  if (error instanceof Error && error.message === "TEXT_EXTRACTION_FAILED") {
    throw new Error(`FILE_PARSE_FAILED:${field}`);
  }

  if (error instanceof Error && error.message === "UNSUPPORTED_FILE_TYPE") {
    throw new Error(`UNSUPPORTED_FILE_TYPE:${field}`);
  }

  if (error instanceof Error && error.message === "GOOGLE_VISION_OCR_UNAVAILABLE") {
    throw new Error(`OCR_UNAVAILABLE:${field}`);
  }

  if (error instanceof Error && error.message === "PROTECTED_FILE") {
    throw new Error(`PROTECTED_FILE:${field}`);
  }

  if (error instanceof Error && error.message === "IMAGE_TOO_SMALL") {
    throw new Error(`IMAGE_TOO_SMALL:${field}`);
  }

  if (error instanceof Error && error.message === "EXTERNAL_DOCX_IMAGE") {
    throw new Error(`EXTERNAL_DOCX_IMAGE:${field}`);
  }

  throw error;
}

async function resolveFieldText(field: FieldName, textValue: string | null, files: File[], onVerifiedImageTotal?: (total: number) => void): Promise<string> {
  if (textValue !== null) {
    return textValue;
  }

  if (files.length === 0) {
    throw new Error("MISSING_INPUT");
  }

  if (files.length > 1) {
    if (!files.every((file) => isImageFile(file))) {
      throw new Error(`MULTI_FILE_IMAGES_ONLY:${field}`);
    }

    const chunks: string[] = [];
    for (const file of files) {
      try {
        const parsed = await parseFile(file, { field, requireMeaningfulText: false, onVerifiedImageTotal });
        const trimmed = parsed.trim();
        if (trimmed.length > 0) {
          chunks.push(trimmed);
        }
      } catch (error) {
        mapFieldParseError(error, field);
      }
    }

    if (chunks.length === 0) {
      throw new Error(`FILE_PARSE_FAILED:${field}`);
    }

    return chunks.join("\n\n");
  }

  try {
    return await parseFile(files[0], { field, onVerifiedImageTotal });
  } catch (error) {
    mapFieldParseError(error, field);
  }
}

function readCustomerIdFromRequest(request: Request): string | null {
  const headerValue = request.headers.get("x-stripe-customer-id")?.trim() ?? "";
  return headerValue ? headerValue : null;
}

async function resolveRubricCacheIdentity(
  request: Request,
): Promise<{ userIdType: "customer" | "emailhash"; userIdValue: string } | null> {
  const customerIdFromRequest = readCustomerIdFromRequest(request);
  if (customerIdFromRequest) {
    return {
      userIdType: "customer",
      userIdValue: customerIdFromRequest,
    };
  }

  const creditEmail = getCreditEmailFromCookie(request);
  const email = creditEmail;
  if (!email) {
    return null;
  }

  const target = await resolveCreditStorageTarget({ email });
  if (target?.type === "customer") {
    return {
      userIdType: "customer",
      userIdValue: target.customerId,
    };
  }

  return {
    userIdType: "emailhash",
    userIdValue: hashNormalizedEmail(email),
  };
}

async function resolveCurrentFeedbackTier(
  request: Request,
  signedInEmail: string,
): Promise<FeedbackAccessTier> {
  let plan: "free" | "pro" = "free";

  if (hasAccountEntitlementStore()) {
    try {
      const entitlement = await getAccountEntitlementByEmail(signedInEmail);
      plan = isActiveProAccountEntitlement(entitlement) ? "pro" : "free";
    } catch {
      plan = "free";
    }
  }

  const creditsBalance = await getCreditBalanceForRequest(request);
  return resolveAccountFeatureTier({
    plan,
    creditsBalance,
  });
}

export function POST(request: Request) { return instrumentGrade(request, runGrade); }

async function runGrade(request: Request) {
  const context = createRequestContext(request);
  let usage: UsageCheckResult | undefined;
  let trialReservation: TrialReservation | undefined;
  let evaluationSucceeded = false;
  let reservationReleased = false;
  let stage = "validation";
  let diagnosticInput: GradingFailureInput | undefined;
  let diagnosticCode: string | undefined;
  const usageHeaders: Record<string, string> = {};
  const releaseReservation = async () => {
    if (!usage?.allowed || evaluationSucceeded || reservationReleased || (!usage.freeReservation && !usage.creditReservation)) return;
    try {
      await settleUsageReservation(usage, false);
      reservationReleased = true;
      Object.assign(usageHeaders, buildUsageLimitHeaders(usage));
      console.info("EVALUATION_RESERVATION_RELEASED", { requestId: context.requestId, stage, billingSource: usage.billingSource });
    } catch (error) {
      console.error("EVALUATION_RESERVATION_RELEASE_FAILED", { requestId: context.requestId, stage, billingSource: usage.billingSource, error });
    }
  };

  try {
    const signedInEmail = getCreditEmailFromCookie(request);

    const projectId = request.headers.get("x-project-id")?.trim() || null;
    if (projectId && !signedInEmail) return errorResponse(context, 401, "AUTH_REQUIRED", "Log in to use projects.");
    if (projectId && signedInEmail) {
      try {
        if (!await getProject(signedInEmail, projectId)) return errorResponse(context, 404, "PROJECT_NOT_FOUND", "This project is no longer available. Choose another project.");
      } catch {
        return errorResponse(context, 503, "WORKSPACE_UNAVAILABLE", "Could not open this project. Try again.");
      }
    }

    const contentType = request.headers.get("content-type") ?? "";
    let mode: GradingMode = "standard";
    let resultLanguage: Locale | undefined;
    let rubricSource: "provided" | "general" | "saved" = "provided";
    let rubricId: string | undefined;
    let assignmentInstructions = "";
    let savedRubric: Awaited<ReturnType<typeof getSavedRubric>> = null;
    let rubricFiles: File[] = [];
    let assignmentFiles: File[] = [];
    let rubricTextInput: string | null = null;
    let assignmentTextInput: string | null = null;
    let originalRubricText: string | null = null;
    let originalAssignmentText: string | null = null;
    let originalInstructions = "";

    if (contentType.includes("application/json")) {
      let payload: unknown;
      try {
        payload = await request.json();
      } catch {
        return errorResponse(context, 400, "INVALID_JSON", "Request body must be valid JSON.");
      }

      const parsedRequest = JsonGradeRequestSchema.safeParse(payload);
      if (!parsedRequest.success) {
        return errorResponse(context, 400, "INVALID_INPUT", "Please provide valid rubric and assignment inputs.", parsedRequest.error.flatten());
      }

      mode = parsedRequest.data.mode;
      resultLanguage = parsedRequest.data.resultLanguage;
      rubricSource = parsedRequest.data.rubricSource;
      rubricId = parsedRequest.data.rubricId;
      assignmentInstructions = parsedRequest.data.assignmentInstructions;
      rubricTextInput = parsedRequest.data.rubricText || null;
      assignmentTextInput = parsedRequest.data.assignmentText;
      const original = payload as Record<string, unknown>;
      originalRubricText = typeof original.rubricText === "string" ? original.rubricText : null;
      originalAssignmentText = typeof original.assignmentText === "string" ? original.assignmentText : null;
      originalInstructions = typeof original.assignmentInstructions === "string" ? original.assignmentInstructions : "";
    } else {
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        // A missing multipart boundary is a malformed client request, not a
        // grading outage. No usage reservation or diagnostic original exists yet.
        console.warn("INVALID_FORM_DATA", {
          requestId: context.requestId,
          multipart: /^multipart\/form-data\b/i.test(contentType),
          boundary: /;\s*boundary=[^;\s]+/i.test(contentType),
          aborted: request.signal.aborted,
        });
        return errorResponse(context, 400, "INVALID_FORM_DATA", "The upload could not be read. Please retry the upload or paste the text.");
      }
      const modeInput = formData.get("mode");
      const instructions = formData.get("assignmentInstructions");
      const parsedRequest = GradeRequestSchema.safeParse({
        mode: typeof modeInput === "string" ? modeInput : undefined,
        resultLanguage: formData.get("resultLanguage") ?? undefined,
        rubricSource: formData.get("rubricSource") ?? undefined,
        rubricId: formData.get("rubricId") ?? undefined,
        assignmentInstructions: typeof instructions === "string" ? normalizeFormText(instructions) : instructions ?? undefined,
      });

      if (!parsedRequest.success) {
        const invalidMode = parsedRequest.error.issues.some(issue => issue.path[0] === "mode");
        return errorResponse(context, 400, invalidMode ? "INVALID_MODE" : "INVALID_INPUT",
          invalidMode ? "Invalid grading mode. Select Standard or Strict mode." : "Please provide valid grading options and assignment instructions (up to 5,000 characters).");
      }

      mode = parsedRequest.data.mode;
      resultLanguage = parsedRequest.data.resultLanguage;
      rubricSource = parsedRequest.data.rubricSource;
      rubricId = parsedRequest.data.rubricId;
      assignmentInstructions = parsedRequest.data.assignmentInstructions;
      rubricFiles = getUploadedFiles(formData, "rubric");
      assignmentFiles = getUploadedFiles(formData, "assignment");
      rubricTextInput = getTextInput(formData, "rubricText");
      assignmentTextInput = getTextInput(formData, "assignmentText");
      const originalRubric = formData.get("rubricText"), originalAssignment = formData.get("assignmentText");
      originalRubricText = typeof originalRubric === "string" ? originalRubric : null;
      originalAssignmentText = typeof originalAssignment === "string" ? originalAssignment : null;
      originalInstructions = typeof instructions === "string" ? instructions : "";
    }

    if (!resultLanguage && signedInEmail) {
      try { resultLanguage = (await getLanguagePreferences(signedInEmail))?.resultLanguage; }
      catch { /* Preserve grading availability for existing clients during a preference-store outage. */ }
    }
    resultLanguage ??= "en";

    if ((rubricSource === "saved") !== Boolean(rubricId) ||
        (rubricSource !== "provided" && (rubricTextInput || rubricFiles.length)) ||
        (rubricSource !== "general" && assignmentInstructions)) {
      return errorResponse(context, 400, "INVALID_INPUT", "Choose one rubric source.");
    }
    if (rubricSource === "saved") {
      if (!signedInEmail) return errorResponse(context, 401, "AUTH_REQUIRED", "Log in to use your saved rubrics.");
      try {
        savedRubric = await getSavedRubric(signedInEmail, rubricId!);
        if (!savedRubric) return errorResponse(context, 404, "RUBRIC_NOT_FOUND", "This rubric is no longer available. Choose another rubric.");
      } catch {
        return errorResponse(context, 503, "RUBRIC_LIBRARY_UNAVAILABLE", "Could not open your rubric. Try again.");
      }
    }

    const rubricValidation = validateUploadedFiles(rubricFiles, "rubric");
    if (rubricValidation?.code === "FILE_TOO_LARGE") {
      return errorResponse(context, 400, "FILE_TOO_LARGE", "Rubric file is too large. Max size is 10MB per file.", {
        field: rubricValidation.field,
      });
    }
    if (rubricValidation?.code === "FILE_TOTAL_TOO_LARGE") {
      return errorResponse(
        context,
        400,
        "FILE_TOTAL_TOO_LARGE",
        "Rubric upload is too large. Keep total uploads under 30MB.",
        { field: rubricValidation.field },
      );
    }
    if (rubricValidation?.code === "MULTI_FILE_IMAGES_ONLY") {
      return errorResponse(
        context,
        400,
        "MULTI_FILE_IMAGES_ONLY",
        "Multiple rubric files are supported for photos only. Upload one PDF/DOCX/TXT file or multiple images.",
        { field: rubricValidation.field },
      );
    }

    const assignmentValidation = validateUploadedFiles(assignmentFiles, "assignment");
    if (assignmentValidation?.code === "FILE_TOO_LARGE") {
      return errorResponse(context, 400, "FILE_TOO_LARGE", "Assignment file is too large. Max size is 10MB per file.", {
        field: assignmentValidation.field,
      });
    }
    if (assignmentValidation?.code === "FILE_TOTAL_TOO_LARGE") {
      return errorResponse(
        context,
        400,
        "FILE_TOTAL_TOO_LARGE",
        "Assignment upload is too large. Keep total uploads under 30MB.",
        { field: assignmentValidation.field },
      );
    }
    if (assignmentValidation?.code === "MULTI_FILE_IMAGES_ONLY") {
      return errorResponse(
        context,
        400,
        "MULTI_FILE_IMAGES_ONLY",
        "Multiple assignment files are supported for photos only. Upload one PDF/DOCX/TXT file or multiple images.",
        { field: assignmentValidation.field },
      );
    }

    if (rubricSource === "provided" && !rubricTextInput && rubricFiles.length === 0) {
      return errorResponse(context, 400, "MISSING_INPUT", "Please provide both a rubric and an assignment.");
    }

    if (!assignmentTextInput && assignmentFiles.length === 0) {
      return errorResponse(context, 400, "MISSING_INPUT", "Please provide both a rubric and an assignment.");
    }

    if (!signedInEmail) {
      if (mode !== "standard") return errorResponse(context, 403, "STRICT_MODE_LOCKED", "The guest preview uses Standard mode. Sign up for more options.");
      try {
        trialReservation = await reserveTrial(trialIdentity(request));
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "TRIAL_LIMIT_REACHED") return errorResponse(context, 429, code, "Your free preview has been used. Sign up for 3 free checks · No card required.");
        if (code === "TRIAL_PENDING") return errorResponse(context, 409, code, "Your preview is already running. Please wait before trying again.");
        return errorResponse(context, 503, "TRIAL_UNAVAILABLE", "The preview is temporarily unavailable. Please retry shortly.");
      }
    }

    stage = "file_parsing";
    // Keep references in memory only. Persistence is scheduled only from a failing
    // processing path, after quota restoration and the error response are ready.
    diagnosticInput = {
      requestId: context.requestId, stage: "file_parsing", code: "INTERNAL_SERVER_ERROR",
      accountEmail: signedInEmail, clientIp: getRequestIp(request), mode, language: resultLanguage,
      inputs: {
        rubricSource, rubricId: rubricId ?? null, rubricText: savedRubric?.text ?? originalRubricText,
        assignmentText: originalAssignmentText, assignmentInstructions: originalInstructions,
        extractedRubricText: null, extractedAssignmentText: null,
      },
      files: [...rubricFiles.map(file => ({ field: "rubric" as const, file })), ...assignmentFiles.map(file => ({ field: "assignment" as const, file }))],
    };
    const cacheIdentityPromise = (signedInEmail ? resolveRubricCacheIdentity(request) : Promise.resolve(null)).catch((error) => {
      console.warn("RUBRIC_CACHE_IDENTITY_RESOLUTION_FAILED", {
        requestId: context.requestId,
        reason: error instanceof Error ? error.message : "unknown",
      });
      return null;
    });
    const verifiedTotals: number[] = [];
    const [rawRubricText, assignmentText] = await Promise.all([
      rubricSource === "general" ? Promise.resolve(JSON.stringify(generalRubric(assignmentInstructions))) :
        savedRubric ? Promise.resolve(savedRubric.text) : resolveFieldText("rubric", rubricTextInput, rubricFiles, total => verifiedTotals.push(total)),
      resolveFieldText("assignment", assignmentTextInput, assignmentFiles),
    ]);
    // An upload may contain bytes but no usable text. Reject it before reserving account usage.
    if (!rawRubricText.trim() || !assignmentText.trim()) {
      return errorResponse(context, 400, "MISSING_INPUT", "This file is empty. Choose a different file or paste the text.", {
        field: !rawRubricText.trim() ? "rubric" : "assignment",
      });
    }
    const verified = verifiedRubricText(rawRubricText, verifiedTotals);
    const rubricText = verified?.text ?? rawRubricText;
    diagnosticInput.inputs.extractedRubricText = rawRubricText;
    diagnosticInput.inputs.extractedAssignmentText = assignmentText;
    if (!signedInEmail && (rubricText.length > TRIAL_TEXT_LIMIT || assignmentText.length > TRIAL_TEXT_LIMIT)) {
      return errorResponse(context, 400, "TRIAL_INPUT_TOO_LONG", `Use up to ${TRIAL_TEXT_LIMIT.toLocaleString("en-US")} characters per preview input, or sign up to keep the full draft.`, {
        limit: TRIAL_TEXT_LIMIT,
        ...(rubricText.length > TRIAL_TEXT_LIMIT ? { rubricLength: rubricText.length } : {}),
        ...(assignmentText.length > TRIAL_TEXT_LIMIT ? { assignmentLength: assignmentText.length } : {}),
      });
    }
    const hiddenAiAlert = detectHiddenAiAlert({ rubricText, assignmentText });

    const currentFeedbackTier = signedInEmail ? await resolveCurrentFeedbackTier(request, signedInEmail) : "free";
    if (mode === "strict" && !canUseStrictMode(currentFeedbackTier)) {
      return errorResponse(
        context,
        403,
        "STRICT_MODE_LOCKED",
        "Strict Mode is available with Pro or purchased top-ups. Buy credits or upgrade to continue.",
      );
    }

    let feedbackTier: FeedbackAccessTier = "free";
    if (signedInEmail) {
      stage = "reservation";
      // Scope retry keys to the parsed inputs and mode, never trust a caller's key alone.
      const requestKey = createHash("sha256").update(JSON.stringify([
        request.headers.get("idempotency-key") || randomUUID(), mode, rubricText, assignmentText, resultLanguage,
        ...(rubricSource === "provided" ? [] : [rubricSource, rubricId ?? null]),
      ])).digest("hex");
      usage = await checkUsageLimit(request, "evaluate", undefined, requestKey);
      Object.assign(usageHeaders, buildUsageLimitHeaders(usage));
      if (usage.degradedCode === "REDIS_UNAVAILABLE") {
        usageHeaders["x-rubricheck-warning"] = "REDIS_UNAVAILABLE";
      }

      feedbackTier =
        currentFeedbackTier === "pro"
          ? "pro"
          : currentFeedbackTier === "topup" || usage.billingSource === "credit"
            ? "topup"
            : "free";

      if (!usage.allowed) {
        if (usage.errorCode === "EVALUATION_PENDING" || usage.errorCode === "EVALUATION_ALREADY_COMPLETED") {
          return errorResponse(context, 409, usage.errorCode, usage.errorMessage ?? "Please retry shortly.", undefined, usageHeaders);
        }
        if (usage.errorCode === "FREE_LIMIT_REACHED" && usage.action === "SHOW_INTERSTITIAL") {
          return NextResponse.json(buildFreeLimitReachedPayload(usage.limit), {
            status: 429,
            headers: usageHeaders,
          });
        }

        if (usage.errorCode === "REDIS_UNAVAILABLE") {
          return errorResponse(context, 503, "REDIS_UNAVAILABLE", usage.errorMessage ?? "Usage checks are temporarily unavailable. Please retry shortly.", undefined, usageHeaders);
        }

        if (usage.errorCode === "FREE_USAGE_STORE_UNAVAILABLE") {
          return errorResponse(
            context,
            503,
            "SERVICE_UNAVAILABLE",
            usage.errorMessage ?? "Free evaluation tracking is temporarily unavailable. Please retry shortly.",
            undefined,
            usageHeaders,
          );
        }

        return errorResponse(context, 429, usage.errorCode ?? "RATE_LIMITED", usage.errorMessage ?? `Free trial limit reached (${usage.limit}). Upgrade to continue.`, undefined, usageHeaders);
      }
    }
    const cacheIdentity = await cacheIdentityPromise;
    stage = "rubric_structuring";
    if (!verified && rubricSource === "provided" && !rubricTextInput && rubricFiles.length === 1 && isImageFile(rubricFiles[0])) {
      const partial = reviewFirstRowImage(rubricText);
      if (partial) {
        await releaseReservation();
        return errorResponse(context, 400, "RUBRIC_INCOMPLETE",
          "Only the first criterion was readable. Add the remaining rubric images or paste the complete table.",
          { field: "rubric", ...partial }, { ...usageHeaders, "Cache-Control": "private, no-store" });
      }
    }
    let structuredRubric;
    try {
      // Previously saved estimates may have missed an unnumbered scoring row.
      const reusable = savedRubric && savedRubric.structureVersion === RUBRIC_CACHE_VERSION &&
        canReuseScoringBasis(rubricText, savedRubric.rubric) ? savedRubric.rubric : undefined;
      structuredRubric = rubricSource === "general" ? generalRubric(assignmentInstructions) : reusable ?? await structureRubric(rubricText, {
        verifiedTotal: verified?.total,
        cacheIdentity,
        requestId: context.requestId,
      });
    } catch (error) {
      diagnosticCode = gradingFailureCode(error, "RUBRIC_STRUCTURE_FAILED");
      await releaseReservation();

      if (error instanceof Error && (error.message === "RUBRIC_INCOMPLETE" || error.message === "RUBRIC_POINTS_CONFLICT")) {
        diagnosticCode = undefined;
        const message = error.message === "RUBRIC_INCOMPLETE"
          ? "Part of the scoring table is missing. Upload all rubric pages or paste the complete table, including every criterion and its points."
          : "The rubric gives conflicting point totals. Ask your instructor which total and criterion points to use, then provide the corrected rubric.";
        return errorResponse(context, 400, error.message, message, { field: "rubric" }, usageHeaders);
      }

      if (error instanceof Error && error.message === "RUBRIC_CRITERIA_NOT_FOUND") {
        // This is input validation, not a failed grading job. Do not archive student
        // originals again or evaluate against invented criteria.
        diagnosticCode = undefined;
        return errorResponse(context, 400, "RUBRIC_CRITERIA_NOT_FOUND",
          "No grading criteria were found in the rubric input. Check whether the rubric and assignment were swapped, or provide the assessment instructions.",
          { field: "rubric" }, usageHeaders);
      }

      if (error instanceof Error && error.message === "OPENAI_TIMEOUT") {
        return errorResponse(
          context,
          504,
          "OPENAI_TIMEOUT",
          "Our AI reviewer is taking longer than usual. Please retry in a moment.",
          undefined, usageHeaders,
        );
      }
      if (error instanceof Error && error.message === "RUBRIC_MODEL_UNAVAILABLE") {
        return errorResponse(context, 503, "RUBRIC_MODEL_UNAVAILABLE", "The AI rubric reader is temporarily unavailable. Please try again shortly.", undefined, usageHeaders);
      }
      if (diagnosticCode === "RUBRIC_TOTAL_MISMATCH" || diagnosticCode === "RUBRIC_RETRY_TOTAL_MISSING") {
        const uploaded = rubricSource === "provided" && !rubricTextInput && rubricFiles.length > 0;
        const review = reviewScoreMismatch(rubricText, uploaded && rubricFiles.every(isImageFile));
        if (review) {
          diagnosticCode = undefined;
          // Return editable text only to the workspace submitting this upload.
          // Never return saved rubrics, assignment content or model responses.
          const editable = uploaded && request.headers.get("x-rubric-review") === "text" && rubricText.length <= TRIAL_TEXT_LIMIT;
          return errorResponse(context, 400, "RUBRIC_POINTS_CONFLICT",
            review.reason === "image_total" ? "Check the total read from the rubric image." : "Check the listed weights and the rubric total.",
            { field: "rubric", ...review, ...(editable ? { extractedRubric: rubricText } : {}) },
            { ...usageHeaders, "Cache-Control": "private, no-store" });
        }
        return errorResponse(context, 503, "RUBRIC_STRUCTURE_FAILED",
          "We could not reconcile the extracted criterion points with the rubric total. Paste the complete rubric table or upload a clearer copy.",
          { field: "rubric", reason: "model_total_mismatch" }, usageHeaders);
      }
      console.error("RUBRIC_STRUCTURE_FAILED", { requestId: context.requestId, error });
      return errorResponse(context, 503, "RUBRIC_STRUCTURE_FAILED", "We could not finish reading the rubric. Please retry, or provide a clearer copy of the same rubric.", undefined, usageHeaders);
    }

    try {
      stage = "ai_evaluation";
      const evaluation = await evaluateAssignment(structuredRubric, assignmentText, mode, {
        requestId: context.requestId,
        detailLevel: feedbackTier === "free" ? "diagnostic" : "detailed",
        language: resultLanguage,
      });
      stage = "finalization";
      const finalEvaluation = {
        ...buildFinalEvaluation(structuredRubric, evaluation, mode, feedbackTier, resultLanguage),
        language: resultLanguage,
        ...(rubricSource === "general" ? { grading_basis: "general" as const } : {}),
        title: assignmentTitle(assignmentText, assignmentFiles.map(file => file.name)),
      };
      if (!signedInEmail && trialReservation) {
        stage = "trial_result_storage";
        const preview = await completeTrial(trialReservation, { rubric: structuredRubric, assignmentText, result: hiddenAiAlert ? { ...finalEvaluation, hidden_ai_alert: hiddenAiAlert } : finalEvaluation });
        evaluationSucceeded = true;
        return setTrialCookie(NextResponse.json(preview, { headers: { "x-request-id": context.requestId } }), trialReservation);
      }
      if (!signedInEmail || !usage) throw new Error("EVALUATION_FAILED");
      // The user receives a valid result even if confirmation storage is temporarily down.
      // Idempotent retries handle a lost confirmation response without double charging.
      evaluationSucceeded = true;
      stage = "confirmation";
      try {
        await settleUsageReservation(usage, true);
      } catch {
        try { await settleUsageReservation(usage, true); }
        catch (error) {
          console.error("EVALUATION_RESERVATION_CONFIRM_FAILED", { requestId: context.requestId, billingSource: usage.billingSource, error });
        }
      }
      Object.assign(usageHeaders, buildUsageLimitHeaders(usage));
      const headers = new Headers(usageHeaders);
      headers.set("x-request-id", context.requestId);
      headers.set("x-growth-product", usage.billingSource === "credit" ? "credits" : usage.billingSource === "pro" ? "pro" : "free");
      if (rubricSource !== "general") {
        try {
          if (savedRubric) {
            if (!await editSavedRubric(signedInEmail, savedRubric.id, "touch", "", structuredRubric)) throw new Error("RUBRIC_NOT_FOUND");
          } else {
            await saveRubric(signedInEmail, rubricText, structuredRubric, rubricTextInput ? [] : rubricFiles);
          }
        } catch {
          headers.set("x-rubric-library-unavailable", "1");
        }
      }
      const result = hiddenAiAlert ? { ...finalEvaluation, hidden_ai_alert: hiddenAiAlert } : finalEvaluation;
      // A recovery outage must not invalidate a successful, billed evaluation.
      try {
        const saved = await saveEvaluation({ email: signedInEmail, rubric: structuredRubric, assignmentText, mode, result });
        try { await archiveAssignment(signedInEmail, saved, mode, projectId); }
        catch { headers.set("x-history-unavailable", "1"); }
        return NextResponse.json(saved, { headers });
      } catch {
        headers.set("x-recovery-unavailable", "1");
        return NextResponse.json(result, { headers });
      }
    } catch (error) {
      diagnosticCode = gradingFailureCode(error, "EVALUATION_FAILED");
      await releaseReservation();

      if (error instanceof Error && error.message === "OPENAI_TIMEOUT") {
        return errorResponse(
          context,
          504,
          "OPENAI_TIMEOUT",
          "Our AI reviewer is taking longer than usual. Please retry in a moment.",
          undefined,
          usageHeaders,
        );
      }

      console.error("EVALUATION_FAILED", { requestId: context.requestId, error });
      return errorResponse(context, 500, "EVALUATION_FAILED", "We hit an unexpected error while grading. Please retry.", undefined, usageHeaders);
    }
  } catch (error) {
    const inputCode = error instanceof Error ? error.message.split(":", 1)[0] : "";
    const expectedInputError = ["UNSUPPORTED_FILE_TYPE", "PROTECTED_FILE", "IMAGE_TOO_SMALL", "EXTERNAL_DOCX_IMAGE", "MISSING_INPUT", "MULTI_FILE_IMAGES_ONLY"].includes(inputCode);
    diagnosticCode = expectedInputError
      ? undefined
      : gradingFailureCode(error, error instanceof FileParseValidationError ? "FILE_PARSE_FAILED" : "INTERNAL_SERVER_ERROR");
    await releaseReservation();
    if (!expectedInputError) {
      console.error("GRADE_REQUEST_FAILED", { requestId: context.requestId, stage, billingSource: usage?.billingSource, error });
    }
    if (error instanceof Error && error.message === "UPSTASH_REDIS_CONFIG_MISSING") {
      return errorResponse(context, 503, "REDIS_UNAVAILABLE", "Usage verification is temporarily unavailable. Please retry shortly.");
    }

    if (error instanceof Error && error.message === "MISSING_INPUT") {
      return errorResponse(context, 400, "MISSING_INPUT", "Please provide both a rubric and an assignment.");
    }

    if (error instanceof Error && error.message.startsWith("UNSUPPORTED_FILE_TYPE:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(context, 400, "UNSUPPORTED_FILE_TYPE", "Unsupported file type. Upload PDF, DOCX, TXT, PNG, JPG, or JPEG.", { field });
    }

    if (error instanceof Error && error.message.startsWith("FILE_PARSE_FAILED:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(context, 400, "FILE_PARSE_FAILED", "We couldn't extract enough text from that file. Try again, upload another format, or paste text.", {
        field,
        hint: "If this is a photo, retake with better lighting, crop tightly, and keep text straight.",
      });
    }

    if (error instanceof Error && error.message.startsWith("OCR_UNAVAILABLE:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(
        context,
        503,
        "OCR_UNAVAILABLE",
        "Image OCR is temporarily unavailable. Please retry or paste text directly.",
        { field },
      );
    }

    if (error instanceof Error && error.message.startsWith("PROTECTED_FILE:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(
        context,
        400,
        "PROTECTED_FILE",
        "This document is encrypted or protected by your organization. Export an unprotected DOCX or TXT file, or paste the text directly.",
        { field },
      );
    }

    if (error instanceof Error && error.message.startsWith("IMAGE_TOO_SMALL:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(
        context,
        400,
        "IMAGE_TOO_SMALL",
        "This image is too small or blurry for reliable text reading. Upload the original image or a sharper screenshot (ideally 1024x768 or larger), or paste the text directly.",
        { field },
      );
    }

    if (error instanceof Error && error.message.startsWith("EXTERNAL_DOCX_IMAGE:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(context, 400, "EXTERNAL_DOCX_IMAGE",
        "This DOCX links to images that cannot be read. Save a new copy with images embedded, export it as a PDF, or paste the complete text.",
        { field });
    }

    if (error instanceof Error && error.message.startsWith("MULTI_FILE_IMAGES_ONLY:")) {
      const field = error.message.split(":")[1] as FieldName;
      return errorResponse(
        context,
        400,
        "MULTI_FILE_IMAGES_ONLY",
        "Multiple files are supported for photos only. Upload one PDF/DOCX/TXT file or multiple images.",
        { field },
      );
    }

    if (error instanceof FileParseValidationError) {
      return errorResponse(context, 400, "FILE_PARSE_FAILED", "We couldn't parse the uploaded file. Try another format or paste text.", {
        parseError: error.message,
      });
    }

    return errorResponse(context, 500, "INTERNAL_SERVER_ERROR", "Failed to process uploaded files.");
  } finally {
    if (trialReservation && !evaluationSucceeded) {
      try { await releaseTrial(trialReservation); }
      catch { console.error("TRIAL_RELEASE_FAILED", { requestId: context.requestId }); }
    }
    if (diagnosticInput && diagnosticCode && !evaluationSucceeded &&
        ["file_parsing", "rubric_structuring", "ai_evaluation", "finalization", "trial_result_storage"].includes(stage)) {
      queueGradingFailure({ ...diagnosticInput, code: diagnosticCode, stage: stage as GradingFailureStage });
    }
  }
}
