"use client";
import { flushGrowth, trackGrowth } from "../src/lib/growthClient";
import { AssignmentQuizCard } from "./components/AssignmentQuizCard";
import { safeQuizReturn } from "../src/lib/quizTypes";
import { practiceRubricFor } from "../src/config/practiceRubrics";
import { PlanChoices, PlanFitNote } from "./components/PlanFitNote";
import { RevisionReportDownload } from "./components/RevisionReportDownload";
import { VersionComparison } from "./components/VersionComparison";


import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "./components/LanguageProvider";
import { translate } from "../src/i18n/translate";
import type { Locale } from "../src/i18n/config";
import { ResultLanguageSelect, useResultTranslation } from "./components/ResultLanguageSelect";
import { useAccountSummary } from "./components/AccountSummaryProvider";
import { GradingRenewalGate, WorkspaceRenewalNotice } from "./components/RenewalNotice";
import { AccountStatusPill } from "./components/AccountStatusPill";
import { ProBadge } from "./components/ProBadge";
import { AssignmentSidebar, WorkspaceIcon } from "./components/AssignmentSidebar";
import { SiteFooter } from "./components/SiteFooter";
import { RubricLibrary, RubricDownloads } from "./components/RubricLibrary";
import type { SavedRubricDetail } from "../src/lib/rubricLibraryTypes";
import { generalRubric, ASSIGNMENT_INSTRUCTIONS_LIMIT } from "../lib/generalRubric";
import { GuestChoices, SampleExperience, GuestSummary } from "./components/GuestExperience";
import { isTrialPreview, TRIAL_TEXT_LIMIT, type TrialPreview } from "../src/lib/trialPreview";
import { uploadedTextLength } from "../lib/uploadText";
import { AssignmentProjectView } from "./components/AssignmentProjectView";
import { useAssignmentWorkspace } from "./components/useAssignmentWorkspace";
import { projectVersions, type AssignmentHistoryItem, type AssignmentProject } from "../src/lib/assignmentWorkspaceTypes";
import workspaceStyles from "./components/assignmentWorkspace.module.css";
import type { FinalEvaluation } from "../lib/gradeFinalization";
import { formatOverallScoreDisplay, explainScoreCalculation, listedBasisNotice, SCORE_RANGE_NOTICE, SCORE_COMPARISON_NOTICE } from "../src/lib/scorePresentation";
import type { HiddenAiAlertSource } from "../lib/hiddenAiAlert";
import { isKnownAdminEmail } from "../src/config/admin";
import { ACTIVE_LANDING_COPY } from "../src/config/copy";
import { QuickStartGuide } from "./components/QuickStartGuide";
import { HomeResources } from "./components/HomeResources";
import { Modal } from "./components/Modal";
import styles from "./home.module.css";
import {
  canAccessDetailedFeedback,
  canAccessRewriteSuggestions,
  canUseStrictMode,
  getVisibleTopImprovementsCount,
  type AccountFeatureTier,
} from "../src/lib/accountFeatureAccess";
import { DRAFT_KEY, parseDraft, saveDraftFiles, loadDraftFiles, type EvaluationDraft } from "../src/lib/evaluationDraft";
import { getEvaluateInterstitialDecision } from "../src/lib/evaluateInterstitial";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_FIELD_UPLOAD_BYTES = 30 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".png", ".jpg", ".jpeg"];
const MULTI_UPLOAD_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const MAX_ADMIN_REAL_IMAGE_SIZE_BYTES = 8 * 1024 * 1024;

type InputMode = "file" | "text";
type InputField = "rubric" | "assignment";
type GradingMode = "standard" | "strict";
type LoadingStep =
  | "idle"
  | "uploading"
  | "parsing"
  | "structuringRubric"
  | "evaluatingAssignment";

type GradeErrorResponse = {
  code?: string;
  action?: string;
  freeLimit?: number;
  error?: string;
  message?: string;
  requestId?: string;
  details?: Record<string, unknown>;
  field?: "rubric" | "assignment";
};

type StoredEvaluationResultSnapshot = {
  ownerEmail?: string;
  gradeResult: GradeResult;
  resultMode: GradingMode | null;
  savedAt: number;
};

type CriteriaResult = {
  name: string;
  max_score: number;
  score?: number;
  rationale?: string;
  estimated_range: [number, number];
  feedback: string;
  evidence?: string[];
  detailed_breakdown?: string;
  example_revisions?: string[];
  detailed_breakdown_locked?: boolean;
};

type GradeResult = {
  language?: import("../src/i18n/config").Locale;
  evaluation_id?: string;
  title: string;
  access_tier: AccountFeatureTier;
  overall_range: [number, number];
  score_calculation?: FinalEvaluation["score_calculation"];
  score_adjustments?: FinalEvaluation["score_adjustments"];
  grading_basis?: FinalEvaluation["grading_basis"];
  listed_basis?: FinalEvaluation["listed_basis"];
  summary: string;
  top_improvements: string[];
  criteria: CriteriaResult[];
  hidden_ai_alert?: {
    code: "HIDDEN_AI_TEXT";
    sources: HiddenAiAlertSource[];
    message: string;
  };
};

type EntitlementStatusResponse = {
  plan?: string;
  status?: string;
};

type CheckoutConfirmResponse = {
  ok?: boolean;
  status?: string;
  mode?: string;
  plan?: string;
  packId?: string;
  creditsAdded?: number;
  evaluationId?: string;
  code?: string;
  error?: string;
};

type RestoreStartResponse = {
  ok?: boolean;
  message?: string;
  devCode?: string;
  code?: string;
  error?: string;
};

type RestoreVerifyResponse = {
  ok?: boolean;
  plan?: string;
  status?: string;
  code?: string;
  message?: string;
  error?: string;
};

type RestoreStep = "email" | "code";
type ShareFeedbackState = "idle" | "copied" | "downloaded" | "failed";
type AuthVerificationPurpose = "login" | "restore";
type ComparisonImage = {
  name: string;
  src: string;
};

type ComparisonImagesResponse = {
  images?: ComparisonImage[];
};

const NEXT_PUBLIC_APP_ENV = process.env.NEXT_PUBLIC_APP_ENV?.trim().toLowerCase() ?? "development";
const NEXT_PUBLIC_VERCEL_ENV = process.env.NEXT_PUBLIC_VERCEL_ENV?.trim().toLowerCase() ?? "";
const NODE_ENV = process.env.NODE_ENV?.trim().toLowerCase() ?? "";
const SHOW_PRO_FEATURES = true;
const SHOW_ACCOUNT_AND_PRICING = true;

const loadingStepLabels: Record<Exclude<LoadingStep, "idle">, string> = {
  uploading: "Uploading...",
  parsing: "Parsing files...",
  structuringRubric: "Structuring rubric...",
  evaluatingAssignment: "Reviewing your assignment against the rubric...",
};

const evaluationRotatingMessages = [
  "Reviewing your assignment against the rubric...",
  "Identifying strengths and improvement areas...",
  "Estimating a score range...",
];
const rubricFileInputId = "rubric-file-input";
const rubricCameraInputId = "rubric-camera-input";
const assignmentFileInputId = "assignment-file-input";
const assignmentCameraInputId = "assignment-camera-input";
const GRADING_MODE_STORAGE_KEY = "rubricheck_grading_mode";
const LOCKED_DETAILED_FEEDBACK_NOTICE = "Detailed feedback is locked. Buy credits or upgrade to Pro to unlock.";
const LOCKED_TOP_IMPROVEMENTS_NOTICE = "Buy credits or upgrade to Pro to unlock the remaining improvement priorities.";
const FREE_TRIAL_EVALUATIONS = 3;
const EVALUATION_RESULT_STORAGE_KEY = "rubricheck_evaluation_result_v1";
const EVALUATION_RESULT_TTL_MS = 1000 * 60 * 60 * 24;
const EMAIL_AVATAR_CLASS_NAME = "border-indigo-200 bg-indigo-100 text-indigo-700";

function splitDetailedBreakdownBullets(value: string): string[] {
  return value
    .split(/\r?\n+/)
    .map((line) => line.replace(/^[\-*]\s*/, "").trim())
    .filter((line) => line.length > 0)
    .slice(0, 5);
}

function getCriterionPrimaryFeedbackText(item: CriteriaResult): string {
  const rationaleText = item.rationale?.trim();
  if (rationaleText) {
    return rationaleText;
  }

  return item.feedback.trim();
}

function getCriterionShareDetailBullets(item: CriteriaResult, accessTier: AccountFeatureTier): string[] {
  if (!item.detailed_breakdown) {
    return [];
  }

  const canShowDetailedBreakdown = SHOW_PRO_FEATURES && canAccessDetailedFeedback(accessTier);
  if (!canShowDetailedBreakdown) {
    return [];
  }

  return splitDetailedBreakdownBullets(item.detailed_breakdown).slice(0, 4);
}

function MobileCriterionBrief({ item, result }: { item: CriteriaResult; result: GradeResult }) {
  const { t } = useLanguage();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 dir="auto" className="break-words text-start text-sm font-semibold text-slate-900">
          {result.grading_basis === "general" ? t(item.name) : item.name}
        </h4>
        <span className="inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-sm font-medium text-indigo-700">
          {formatEstimatedRangeDisplay(item.estimated_range, "-")}
        </span>
      </div>
      <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">{t("Max score:")} {item.max_score}</p>
      <p dir="auto" lang={result.language} className="mt-2 whitespace-normal break-words text-start text-sm text-slate-700">
        {getCriterionPrimaryFeedbackText(item)}
      </p>
    </>
  );
}

function getVisibleTopImprovements(result: GradeResult): string[] {
  return result.top_improvements.slice(0, getVisibleTopImprovementsCount(result.access_tier));
}

function getLockedTopImprovementsCount(result: GradeResult): number {
  return Math.max(0, 3 - getVisibleTopImprovements(result).length);
}

function formatHiddenAiAlertSources(sources: HiddenAiAlertSource[]): string {
  if (sources.length === 2) {
    return "Rubric and assignment";
  }

  return sources[0] === "rubric" ? "Rubric" : "Assignment";
}

function formatEstimatedRangeDisplay(range: [number, number], separator: "~" | "-"): string {
  const [low, high] = range;
  if (low === high) {
    return String(low);
  }

  return `${low}${separator}${high}`;
}

function parseScoreValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return null;
  }

  return Math.round(parsed * 10) / 10;
}

function calculateMatchPercentage(range: [number, number], realScore: number): number {
  const [low, high] = range;
  if (realScore >= low && realScore <= high) {
    return 100;
  }

  const distance = realScore < low ? low - realScore : realScore - high;
  return Math.max(0, Math.round(100 - distance));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }

  return `${(kb / 1024).toFixed(2)} MB`;
}

function getFileExtension(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

function validateFiles(files: File[]): string | null {
  if (files.some(file => file.size === 0)) return "This file is empty. Choose a different file or paste the text.";
  if (files.length === 0) {
    return "Please select at least one file.";
  }

  const hasUnsupportedType = files.some((file) => {
    const extension = getFileExtension(file.name);
    return !ACCEPTED_EXTENSIONS.includes(extension);
  });
  if (hasUnsupportedType) {
    return "Unsupported file type. Please upload PDF, DOCX, TXT, PNG, JPG, or JPEG.";
  }

  if (files.length > 1) {
    const allImages = files.every((file) => MULTI_UPLOAD_IMAGE_EXTENSIONS.has(getFileExtension(file.name)));
    if (!allImages) {
      return "Multiple files are supported for photos only. Upload one PDF/DOCX/TXT file or multiple images.";
    }
  }

  const hasOversizedFile = files.some((file) => file.size > MAX_FILE_SIZE_BYTES);
  if (hasOversizedFile) {
    return "File is too large. Max size is 10MB per file.";
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > MAX_TOTAL_FIELD_UPLOAD_BYTES) {
    return "Total upload is too large. Keep each section under 30MB.";
  }

  return null;
}

function isValidEmail(email: string): boolean {
  if (!email || email.length > 320) {
    return false;
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getEmailInitial(email: string): string {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) {
    return "?";
  }

  const firstCharacter = normalizedEmail.charAt(0).toUpperCase();
  return /^[A-Z0-9]$/.test(firstCharacter) ? firstCharacter : "?";
}

function getEmailInitialAvatarClassName(email: string): string {
  if (!email.trim()) {
    return EMAIL_AVATAR_CLASS_NAME;
  }

  return EMAIL_AVATAR_CLASS_NAME;
}

function restoreBrowserFocus() {
  if (typeof window === "undefined") {
    return;
  }

  requestAnimationFrame(() => {
    window.focus();
  });

  setTimeout(() => {
    window.focus();
  }, 120);
}

function shouldShowEnvDebugFooter(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const searchParams = new URLSearchParams(window.location.search);
  return searchParams.get("debug") === "1";
}

function removeCheckoutSessionIdFromUrl() {
  if (typeof window === "undefined") {
    return;
  }

  const url = new URL(window.location.href);
  if (!url.searchParams.has("checkout_session_id")) {
    return;
  }

  url.searchParams.delete("checkout_session_id");
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState({}, "", nextUrl);
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={styles.mode}
    >
      {children}
    </button>
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) {
    return [];
  }

  const lines: string[] = [];
  let currentLine = words[0];

  for (let index = 1; index < words.length; index += 1) {
    const nextWord = words[index];
    const candidate = `${currentLine} ${nextWord}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = nextWord;
    }
  }

  lines.push(currentLine);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getWrappedTextHeight(lines: string[], lineHeight: number): number {
  return lines.length > 0 ? lines.length * lineHeight : 0;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
): number {
  let cursorY = y;
  for (const line of lines) {
    ctx.fillText(line, x, cursorY);
    cursorY += lineHeight;
  }

  return cursorY;
}

function drawShareLogoMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const bars = [
    { yOffset: 0, width: 44, height: 8, radius: 4, color: "#f8fafc" },
    { yOffset: 14, width: 50, height: 7, radius: 3.5, color: "#cbd5e1" },
    { yOffset: 27, width: 36, height: 6, radius: 3, color: "#818cf8" },
  ];

  for (const bar of bars) {
    drawRoundedRect(ctx, x, y + bar.yOffset, bar.width, bar.height, bar.radius);
    ctx.fillStyle = bar.color;
    ctx.fill();
  }
}

function buildShareFallbackCanvas(result: GradeResult, locale: Locale = "en"): HTMLCanvasElement {
  const t = (message: string, values?: Record<string, string | number>) => translate(locale, message, values);
  const width = 1320;
  const outerPadding = 40;
  const panelInset = 28;
  const gutter = 24;
  const leftColumnWidth = 350;
  const innerPanelWidth = width - (outerPadding + panelInset) * 2;
  const rightPanelWidth = innerPanelWidth - leftColumnWidth - gutter;
  const criteriaCardWidth = rightPanelWidth - 68;
  const criteriaTextWidth = criteriaCardWidth - 32;
  const scoreLineHeight = 92;
  const bodyLineHeight = 30;
  const detailLineHeight = 26;
  const sectionGap = 22;
  const leftBottomPadding = 40;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("CANVAS_CONTEXT_MISSING");
  }

  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  const scoreText = formatOverallScoreDisplay(result.overall_range);
  const criteriaItems = result.criteria.slice(0, 4);
  const summaryWidth = leftColumnWidth - 64;

  ctx.font = "500 26px system-ui, -apple-system, Segoe UI, sans-serif";
  const summaryLines = wrapCanvasText(ctx, result.summary, summaryWidth);

  ctx.font = "500 24px system-ui, -apple-system, Segoe UI, sans-serif";
  const improvementLines = getVisibleTopImprovements(result).map((item) => wrapCanvasText(ctx, item, summaryWidth - 28));
  const lockedImprovementCount = getLockedTopImprovementsCount(result);
  const lockedImprovementsNote =
    lockedImprovementCount > 0
      ? wrapCanvasText(ctx, t("{count} more improvement priorities are locked.", { count: lockedImprovementCount }), summaryWidth - 8)
      : [];

  const criteriaCards = criteriaItems.map((item) => {
    ctx.font = "700 24px system-ui, -apple-system, Segoe UI, sans-serif";
    const estimatedRangeText = formatEstimatedRangeDisplay(item.estimated_range, "~");
    const titleText = `${result.grading_basis === "general" ? t(item.name) : item.name} (${estimatedRangeText} / ${item.max_score})`;
    const titleLines = wrapCanvasText(ctx, titleText, criteriaTextWidth);

    ctx.font = "400 21px system-ui, -apple-system, Segoe UI, sans-serif";
    const feedbackLines = wrapCanvasText(ctx, getCriterionPrimaryFeedbackText(item), criteriaTextWidth);
    ctx.font = "500 18px system-ui, -apple-system, Segoe UI, sans-serif";
    const detailLineGroups = getCriterionShareDetailBullets(item, result.access_tier).map((bullet) =>
      wrapCanvasText(ctx, `- ${bullet}`, criteriaTextWidth),
    );
    const detailHeight =
      detailLineGroups.length > 0
        ? detailLineGroups.reduce((sum, lines) => sum + getWrappedTextHeight(lines, 22), 0) + 12
        : 0;
    const height =
      26 +
      getWrappedTextHeight(titleLines, bodyLineHeight) +
      12 +
      getWrappedTextHeight(feedbackLines, detailLineHeight) +
      detailHeight +
      24;
    return { titleLines, feedbackLines, detailLineGroups, height };
  });

  ctx.font = "600 18px system-ui, -apple-system, Segoe UI, sans-serif";
  const rangeNoticeLines = wrapCanvasText(ctx, [listedBasisNotice(result.listed_basis, locale), t("AI estimate - not a calibrated confidence interval")].filter(Boolean).join(" "), summaryWidth);
  const summaryHeight = getWrappedTextHeight(summaryLines, bodyLineHeight);
  const improvementsHeight = improvementLines.reduce(
    (total, lines) => total + Math.max(bodyLineHeight, getWrappedTextHeight(lines, detailLineHeight)) + 16,
    0,
  ) + (lockedImprovementsNote.length > 0 ? getWrappedTextHeight(lockedImprovementsNote, 22) + 18 : 0);
  const leftColumnHeight = 316 + getWrappedTextHeight(rangeNoticeLines, 23) + summaryHeight + improvementsHeight + sectionGap * 2 + leftBottomPadding;
  const rightColumnHeight =
    124 + criteriaCards.reduce((total, card) => total + card.height, 0) + Math.max(0, criteriaCards.length - 1) * 16;
  const height = Math.max(760, outerPadding * 2 + Math.max(leftColumnHeight, rightColumnHeight));
  canvas.width = width;
  canvas.height = height;

  const bgGradient = ctx.createLinearGradient(0, 0, width, height);
  bgGradient.addColorStop(0, "#e0f2fe");
  bgGradient.addColorStop(0.48, "#f8fafc");
  bgGradient.addColorStop(1, "#fef3c7");
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(14,165,233,0.10)";
  ctx.beginPath();
  ctx.arc(width - 120, 96, 132, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(250,204,21,0.14)";
  ctx.beginPath();
  ctx.arc(132, height - 118, 148, 0, Math.PI * 2);
  ctx.fill();

  drawRoundedRect(ctx, outerPadding, outerPadding, width - outerPadding * 2, height - outerPadding * 2, 34);
  ctx.fillStyle = "rgba(255,255,255,0.90)";
  ctx.fill();
  ctx.strokeStyle = "rgba(148,163,184,0.18)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const leftX = outerPadding + panelInset;
  const rightX = leftX + leftColumnWidth + gutter;
  const panelTop = outerPadding + panelInset;

  drawRoundedRect(ctx, leftX, panelTop, leftColumnWidth, height - outerPadding * 2 - 56, 28);
  ctx.fillStyle = "rgba(8,47,73,0.96)";
  ctx.fill();

  drawRoundedRect(ctx, rightX, panelTop, rightPanelWidth, height - outerPadding * 2 - 56, 28);
  ctx.fillStyle = "rgba(255,255,255,0.76)";
  ctx.fill();
  ctx.strokeStyle = "rgba(148,163,184,0.22)";
  ctx.stroke();

  let leftCursorY = panelTop + 28;
  const leftTextX = leftX + 30;
  drawShareLogoMark(ctx, leftTextX, leftCursorY + 6);
  ctx.fillStyle = "rgba(248,250,252,0.96)";
  ctx.font = "700 24px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("RubriCheck", leftTextX + 62, leftCursorY + 22);
  ctx.textBaseline = "top";

  leftCursorY += 96;
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 78px system-ui, -apple-system, Segoe UI, sans-serif";
  drawWrappedText(ctx, [scoreText], leftTextX, leftCursorY, scoreLineHeight);

  leftCursorY += 96;
  ctx.fillStyle = "rgba(224,242,254,0.78)";
  ctx.font = "600 18px system-ui, -apple-system, Segoe UI, sans-serif";
  leftCursorY = drawWrappedText(ctx, rangeNoticeLines, leftTextX, leftCursorY, 23);

  leftCursorY += 46;
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "700 16px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(t("Summary"), leftTextX, leftCursorY);

  leftCursorY += 28;
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "500 26px system-ui, -apple-system, Segoe UI, sans-serif";
  leftCursorY = drawWrappedText(ctx, summaryLines, leftTextX, leftCursorY, bodyLineHeight);

  leftCursorY += sectionGap;
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = "700 16px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(t("Top improvements"), leftTextX, leftCursorY);

  leftCursorY += 28;
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "500 22px system-ui, -apple-system, Segoe UI, sans-serif";
  for (const lines of improvementLines) {
    if (lines.length === 0) {
      continue;
    }

    ctx.fillStyle = "#67e8f9";
    ctx.fillText("-", leftTextX, leftCursorY);
    ctx.fillStyle = "#e2e8f0";
    leftCursorY = drawWrappedText(ctx, lines, leftTextX + 20, leftCursorY, detailLineHeight) + 10;
  }

  if (lockedImprovementsNote.length > 0) {
    ctx.fillStyle = "rgba(226,232,240,0.72)";
    ctx.font = "500 18px system-ui, -apple-system, Segoe UI, sans-serif";
    leftCursorY += 4;
    leftCursorY = drawWrappedText(ctx, lockedImprovementsNote, leftTextX, leftCursorY, 22);
  }

  let rightCursorY = panelTop + 42;
  const rightTextX = rightX + 22;
  const criteriaCardX = rightTextX;

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 28px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(t("Criteria"), rightTextX, rightCursorY);

  rightCursorY += 16;
  ctx.fillStyle = "#475569";
  ctx.font = "500 17px system-ui, -apple-system, Segoe UI, sans-serif";
  rightCursorY = drawWrappedText(
    ctx,
    wrapCanvasText(ctx, t("A compact summary designed for sharing before you revise and resubmit."), rightPanelWidth - 84),
    rightTextX,
    rightCursorY + 22,
    22,
  );

  rightCursorY += 18;
  for (const card of criteriaCards) {
    drawRoundedRect(ctx, criteriaCardX, rightCursorY, criteriaCardWidth, card.height, 20);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "rgba(14,165,233,0.18)";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    let cardCursorY = rightCursorY + 18;
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 24px system-ui, -apple-system, Segoe UI, sans-serif";
    cardCursorY = drawWrappedText(ctx, card.titleLines, criteriaCardX + 16, cardCursorY, bodyLineHeight);

    cardCursorY += 8;
    ctx.fillStyle = "#475569";
    ctx.font = "400 21px system-ui, -apple-system, Segoe UI, sans-serif";
    cardCursorY = drawWrappedText(ctx, card.feedbackLines, criteriaCardX + 16, cardCursorY, detailLineHeight);

    if (card.detailLineGroups.length > 0) {
      cardCursorY += 12;
      ctx.fillStyle = "#334155";
      ctx.font = "500 18px system-ui, -apple-system, Segoe UI, sans-serif";
      for (const lines of card.detailLineGroups) {
        cardCursorY = drawWrappedText(ctx, lines, criteriaCardX + 16, cardCursorY, 22) + 6;
      }
    }

    rightCursorY += card.height + 16;
  }

  return canvas;
}

async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), "image/png");
  });

  if (blob) {
    return blob;
  }

  const dataUrl = canvas.toDataURL("image/png");
  const dataResponse = await fetch(dataUrl);
  return dataResponse.blob();
}

function downloadShareImage(blob: Blob): void {
  const pngUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = pngUrl;
  anchor.download = `rubricheck-summary-${new Date().toISOString().slice(0, 10)}.png`;

  if ("download" in HTMLAnchorElement.prototype) {
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } else {
    window.open(pngUrl, "_blank", "noopener,noreferrer");
  }

  setTimeout(() => {
    URL.revokeObjectURL(pngUrl);
  }, 30_000);
}

async function copyImageToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !window.isSecureContext ||
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    !("ClipboardItem" in window)
  ) {
    return false;
  }

  try {
    const clipboardItem = new window.ClipboardItem({
      [blob.type || "image/png"]: blob,
    });
    await navigator.clipboard.write([clipboardItem]);
    return true;
  } catch {
    return false;
  }
}

async function readImageFileAsDataUrl(file: File): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("IMAGE_READ_FAILED"));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string" || result.length === 0) {
        reject(new Error("IMAGE_READ_FAILED"));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

async function loadImageForCanvas(source: string): Promise<HTMLImageElement> {
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("IMAGE_LOAD_FAILED"));
    image.src = source;
  });
}

function drawImageContained(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const offsetX = x + (width - drawWidth) / 2;
  const offsetY = y + (height - drawHeight) / 2;
  context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
}

export default function Home() {
  const { t, href, siteLanguage, resultLanguage, preferencesLoading } = useLanguage();
  const languageRef = useRef(siteLanguage);
  languageRef.current = siteLanguage;
  const evaluationAttemptRef = useRef<{ inputs: unknown[]; key: string } | null>(null);
  const rubricInputRef = useRef<HTMLInputElement | null>(null);
  const rubricCameraInputRef = useRef<HTMLInputElement | null>(null);
  const assignmentInputRef = useRef<HTMLInputElement | null>(null);
  const assignmentChooserRef = useRef<HTMLButtonElement | null>(null);
  const assignmentCameraInputRef = useRef<HTMLInputElement | null>(null);
  const evaluationHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const evaluationCaptureRef = useRef<HTMLElement | null>(null);
  const {
    signedInEmail,
    accountPlan,
    remainingEvaluations,
    creditBalance,
    hasLoadedAccountSummary,
    refreshAccountSummary,
    clearAccountSummary,
    invalidateAccountSummary,
  } = useAccountSummary();

  const [rubricMode, setRubricMode] = useState<EvaluationDraft["rubricMode"]>("file");
  const [savedRubric, setSavedRubric] = useState<SavedRubricDetail | null>(null);
  const [showRubricLibrary, setShowRubricLibrary] = useState(false);
  const [assignmentInstructions, setAssignmentInstructions] = useState("");
  const starterRef = useRef("");
  const pasteFocusPending = useRef(false);
  const [assignmentMode, setAssignmentMode] = useState<InputMode>("file");

  const [rubricFiles, setRubricFiles] = useState<File[]>([]);
  const [assignmentFiles, setAssignmentFiles] = useState<File[]>([]);
  const [oversizedUploads, setOversizedUploads] = useState<{ files: File[]; length: number }[]>([]);
  const [unreadableUpload, setUnreadableUpload] = useState<{ rubric: File[] | null; assignment: File[] | null } | null>(null);
  const [rubricText, setRubricText] = useState("");
  const [assignmentText, setAssignmentText] = useState("");
  const [gradingMode, setGradingMode] = useState<GradingMode>("standard");
  const [resultMode, setResultMode] = useState<GradingMode | null>(null);

  const [rubricDragOver, setRubricDragOver] = useState(false);
  const [assignmentDragOver, setAssignmentDragOver] = useState(false);

  const [loadingStep, setLoadingStep] = useState<LoadingStep>("idle");
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const translation = useResultTranslation(gradeResult, gradeResult?.evaluation_id);
  const displayedResult = translation.result;
  const [sampleSelected, setSampleSelected] = useState(false);
  const [trialPreview, setTrialPreview] = useState<TrialPreview | null>(null);
  const [trialUsed, setTrialUsed] = useState(false);
  const [trialRestoreAttempt, setTrialRestoreAttempt] = useState(0);
  const [previewLogin, setPreviewLogin] = useState<"idle" | "loading" | "retry">("idle");
  const [trialClaimError, setTrialClaimError] = useState("");
  const trialPreviewRef = useRef<TrialPreview | null>(null);
  // Only the live guest submission can identify these inputs. A restored
  // browser draft or another assignment in Recents may contain different work.
  const draftInputs = [rubricMode, rubricText, rubricFiles, assignmentInstructions, assignmentMode, assignmentText, assignmentFiles] as const;
  const liveTrial = useRef<{ preview: TrialPreview; inputs: typeof draftInputs; growthAttempt?: string } | null>(null);
  const [editableClaim, setEditableClaim] = useState<{ id: string; inputs: typeof draftInputs } | null>(null);
  const claimedFeedbackId = useRef<string | null>(null);
  const improvementsHeading = useRef<HTMLHeadingElement>(null);
  const evaluationInFlightRef = useRef(false);
  const [resultOwnerEmail, setResultOwnerEmail] = useState<string | null>(null);
  const [draftOwnerEmail, setDraftOwnerEmail] = useState<string | null>(null);
  const [workspaceView, setWorkspaceView] = useState<"compose" | "project" | "result">("compose");
  const growthResultId = displayedResult?.evaluation_id;
  // The sign-up dialog can leave a long result scrolled halfway down the
  // criteria. Start at the first new feedback, below the existing preview.
  useEffect(() => {
    if (!growthResultId || claimedFeedbackId.current !== growthResultId ||
        !signedInEmail || resultOwnerEmail !== signedInEmail || workspaceView !== "result") return;
    const frame = requestAnimationFrame(() => {
      const heading = improvementsHeading.current;
      if (!heading || claimedFeedbackId.current !== growthResultId) return;
      claimedFeedbackId.current = null;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [growthResultId, resultOwnerEmail, signedInEmail, workspaceView]);
  const visibleGuestPreview = !sampleSelected && !signedInEmail ? trialPreview : null;
  // Opening the editor keeps the same report visible underneath it.
  const growthResultHidden = sampleSelected || workspaceView === "project";
  useEffect(() => {
    if (growthResultHidden) return;
    if (growthResultId && resultOwnerEmail === signedInEmail) trackGrowth("evaluation_result_viewed", { evaluation: growthResultId });
    else if (visibleGuestPreview) {
      // A restored preview has no live attempt. Let the server match it to
      // this visitor's recent completion instead of reusing another attempt.
      const live = liveTrial.current;
      trackGrowth("evaluation_result_viewed", live?.preview === visibleGuestPreview ? { attempt: live.growthAttempt } : {});
    }
  }, [growthResultId, visibleGuestPreview, resultOwnerEmail, signedInEmail, growthResultHidden]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [draftProjectId, setDraftProjectId] = useState<string | null>(null);
  const [openingAssignment, setOpeningAssignment] = useState(false);
  const [workspaceNotice, setWorkspaceNotice] = useState("");
  const openRequestRef = useRef(0);
  const currentAccountRef = useRef(signedInEmail);
  currentAccountRef.current = signedInEmail;
  const workspace = useAssignmentWorkspace(signedInEmail, resultOwnerEmail === signedInEmail ? gradeResult?.evaluation_id : undefined);
  const activeProject = workspace.data.projects.find(project => project.id === activeProjectId);
  const activeAssignment = workspace.data.assignments.find(item => item.id === gradeResult?.evaluation_id);
  const workspaceBusy = loadingStep !== "idle" || openingAssignment;
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [editableRubric, setEditableRubric] = useState<{ files: File[]; text: string } | null>(null);
  const extraRubricImages = useRef<HTMLInputElement>(null);
  const [openAiTimeoutCount, setOpenAiTimeoutCount] = useState(0);
  const [showRedisWarning, setShowRedisWarning] = useState(false);
  const [showDailyLimitAlert, setShowDailyLimitAlert] = useState<boolean | "compare">(false);
  const [limitSaveFailed, setLimitSaveFailed] = useState(false);
  const [lastFreeResult, setLastFreeResult] = useState<string | null>(null);
  const [dailyLimitValue, setDailyLimitValue] = useState<number | null>(null);
  const [evaluationMessageIndex, setEvaluationMessageIndex] = useState(0);
  const [expandedRewriteSections, setExpandedRewriteSections] = useState<Record<string, boolean>>(
    {},
  );
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<ShareFeedbackState>("idle");
  const [comparisonImages, setComparisonImages] = useState<ComparisonImage[]>([]);
  const [isComparisonCollapsed, setIsComparisonCollapsed] = useState(false);
  const [selectedComparisonImage, setSelectedComparisonImage] = useState<ComparisonImage | null>(null);
  const [canScrollComparisonLeft, setCanScrollComparisonLeft] = useState(false);
  const [canScrollComparisonRight, setCanScrollComparisonRight] = useState(false);
  const [showAdminCombineModal, setShowAdminCombineModal] = useState(false);
  const [adminRealScoreInput, setAdminRealScoreInput] = useState("");
  const [adminRealScoreImageFile, setAdminRealScoreImageFile] = useState<File | null>(null);
  const [adminCombineError, setAdminCombineError] = useState("");
  const [isAdminCombining, setIsAdminCombining] = useState(false);
  const [hasProAccess, setHasProAccess] = useState(false);
  const showResultOffer = SHOW_PRO_FEATURES && process.env.NEXT_PUBLIC_GROWTH_POSITIONING_ENABLED !== "false"
    && !hasProAccess && accountPlan !== "pro" && displayedResult?.access_tier === "free"
    && Boolean(displayedResult.evaluation_id) && !sampleSelected;
  const [entitlementStatus, setEntitlementStatus] = useState<"active" | "needs_restore">("needs_restore");
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [signupEntry, setSignupEntry] = useState(false);
  const [showStrictModeUpgradeModal, setShowStrictModeUpgradeModal] = useState(false);
  const [restoreStep, setRestoreStep] = useState<RestoreStep>("email");
  const [restoreEmail, setRestoreEmail] = useState("");
  const [restoreCode, setRestoreCode] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [restoreInfo, setRestoreInfo] = useState("");
  const [isStartingRestore, setIsStartingRestore] = useState(false);
  const [isVerifyingRestore, setIsVerifyingRestore] = useState(false);
  const [loginModalPurpose, setLoginModalPurpose] = useState<AuthVerificationPurpose>("login");
  const canAccessAdmin = isKnownAdminEmail(signedInEmail);
  const canUseCurrentStrictMode = canUseStrictMode(accountPlan);
  const [proRestoreNotice, setProRestoreNotice] = useState("");
  const [showEnvDebugFooter, setShowEnvDebugFooter] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showBillingMenu, setShowBillingMenu] = useState(false);
  const [shouldFocusEvaluationHeading, setShouldFocusEvaluationHeading] = useState(false);
  const [draftRestoreNotice, setDraftRestoreNotice] = useState("");
  // Once a draft write fails, keep this tab alive through pricing. A later
  // successful text write doesn't imply that the files were saved too.
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comparisonGalleryRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const accountSettingsDialog = useRef<HTMLDialogElement | null>(null);
  const accountSettingsReturnFocus = useRef<HTMLButtonElement | null>(null);
  const billingMenuRef = useRef<HTMLDivElement | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const verifiedGuestDraftEmail = useRef<string | null>(null);
  const [resultReady, setResultReady] = useState(false);
  const [isResumingCheckout, setIsResumingCheckout] = useState(false);
  const draftFileKey = useRef("");
  const draftFilesSave = useRef<Promise<void>>(Promise.resolve());

  const isLoading = loadingStep !== "idle";
  const loadingMessage = useMemo(() => {
    if (loadingStep === "idle") {
      return "";
    }

    if (loadingStep === "evaluatingAssignment") {
      return evaluationRotatingMessages[evaluationMessageIndex];
    }

    return loadingStepLabels[loadingStep];
  }, [evaluationMessageIndex, loadingStep]);

  const refreshEntitlementStatus = useCallback(async () => {
    if (!SHOW_PRO_FEATURES) {
      setHasProAccess(false);
      setEntitlementStatus("needs_restore");
      return;
    }

    try {
      const response = await fetch("/api/entitlement", {
        method: "GET",
        cache: "no-store",
      });
      const data: EntitlementStatusResponse = await response.json().catch(() => ({}));
      const isActive = response.ok && data.plan === "pro" && data.status === "active";
      setHasProAccess(isActive);
      setEntitlementStatus(isActive ? "active" : "needs_restore");
    } catch {
      setHasProAccess(false);
      setEntitlementStatus("needs_restore");
    }
  }, []);

  function openLoginModal(infoMessage?: string, signup = false) {
    setSignupEntry(signup);
    setShowStrictModeUpgradeModal(false);
    setShowAccountMenu(false);
    setShowBillingMenu(false);
    setLoginModalPurpose("login");
    setRestoreStep("email");
    setRestoreCode("");
    setRestoreError("");
    setRestoreInfo(infoMessage ?? "");
    setShowLoginModal(true);
  }

  function ensureEvaluationAccess(selectedMode: GradingMode): boolean {

    if (!hasLoadedAccountSummary) {
      setError(t("Checking login status. Please try again."));
      setErrorCode("");
      return false;
    }

    if (!signedInEmail && selectedMode === "standard") {
      if (!resultReady) { setError(t("Checking preview availability. Please try again.")); return false; }
      if (trialUsed) {
        openLoginModal(t("Your free preview has been used. Sign up for 3 free checks · No card required."));
        return false;
      }
      return true;
    }
    if (!signedInEmail) {
      setError(t("Log in before requesting an evaluation."));
      setErrorCode("AUTH_REQUIRED");
      maybeOpenLoginModal(t("Log in before requesting an evaluation."));
      return false;
    }

    return true;
  }

  function shouldShowLoginModal(): boolean {
    return SHOW_ACCOUNT_AND_PRICING;
  }

  function canShowAccountActions(): boolean {
    return SHOW_ACCOUNT_AND_PRICING;
  }

  function maybeOpenLoginModal(infoMessage?: string, signup = false) {
    if (!shouldShowLoginModal()) {
      return;
    }

    openLoginModal(infoMessage, signup);
  }

  function openStrictModeUpgradeModal() {
    setShowLoginModal(false);
    setShowAccountMenu(false);
    setShowBillingMenu(false);
    setShowStrictModeUpgradeModal(true);
  }

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    let storedMode: string | null = null;
    try { storedMode = window.localStorage.getItem(GRADING_MODE_STORAGE_KEY); } catch {}
    if (storedMode === "standard" || storedMode === "strict") {
      setGradingMode(storedMode);
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedAccountSummary) return;
    let active = true;
    setResultReady(false);
    setTrialClaimError("");
    claimedFeedbackId.current = null;
    setEditableClaim(null);
    setGradeResult(null);
    setResultMode(null);
    setActiveProjectId(null);
    setWorkspaceView("compose");
    setWorkspaceNotice("");
    openRequestRef.current++;
    setOpeningAssignment(false);
    setResultOwnerEmail(null);
    const restore = async () => {
      if (!signedInEmail) {
        setTrialPreview(null);
        trialPreviewRef.current = null;
        liveTrial.current = null;
        try {
          const response = await fetch("/api/trial", { cache: "no-store" });
          if (!response.ok) return;
          const data = await response.json();
          if (!active) return;
          setTrialUsed(data.used === true);
          if (isTrialPreview(data.result)) {
            setTrialPreview(data.result);
            trialPreviewRef.current = data.result;
            try { window.sessionStorage.setItem("rubricheck_pending_trial", "1"); } catch {}
          }
        } catch { /* Submission will recheck availability on the server. */ }
        return;
      }
      let pendingTrial = Boolean(trialPreviewRef.current);
      try { pendingTrial ||= window.sessionStorage.getItem("rubricheck_pending_trial") === "1"; } catch {}
      if (pendingTrial) {
        try {
          const response = await fetch("/api/trial", { method: "POST" });
          const data = await response.json();
          if (!active) return;
          if (response.ok && isGradeResult(data.result, "standard")) {
            const submitted = liveTrial.current;
            if (submitted && submitted.preview === trialPreviewRef.current && data.result.evaluation_id &&
                data.result.access_tier === "free" && data.result.title === submitted.preview.title &&
                data.result.summary === submitted.preview.summary &&
                submitted.preview.overall_range.every((score, i) => score === data.result.overall_range[i])) {
              setEditableClaim({ id: data.result.evaluation_id, inputs: submitted.inputs });
            }
            liveTrial.current = null;
            claimedFeedbackId.current = data.result.evaluation_id ?? null;
            setGradeResult(data.result); setResultMode("standard"); setWorkspaceView("result");
            setTrialPreview(null); trialPreviewRef.current = null;
            try { window.sessionStorage.removeItem("rubricheck_pending_trial"); } catch {}
            const url = new URL(window.location.href);
            url.searchParams.set("evaluation_id", data.result.evaluation_id);
            window.history.replaceState({}, "", url.pathname + url.search);
            if (response.headers.get("x-history-unavailable") === "1") setWorkspaceNotice("Your feedback is ready, but could not be added to Recents. Try reopening it shortly.");
            return;
          }
          if (response.status === 404) {
            liveTrial.current = null;
            setTrialPreview(null); trialPreviewRef.current = null;
            try { window.sessionStorage.removeItem("rubricheck_pending_trial"); } catch {}
            setWorkspaceNotice(data.message || "This preview has expired. Your free account checks are ready to use.");
          } else {
            setTrialClaimError("Could not open your preview. Please retry.");
          }
        } catch { if (active) setTrialClaimError("Could not open your preview. Please retry."); }
      }
      try {
        const raw = window.sessionStorage.getItem(EVALUATION_RESULT_STORAGE_KEY) ?? window.localStorage.getItem(EVALUATION_RESULT_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<StoredEvaluationResultSnapshot>;
        if (!parsed.savedAt || Date.now() - parsed.savedAt > EVALUATION_RESULT_TTL_MS) return;
        if (parsed.ownerEmail && parsed.ownerEmail !== signedInEmail) return;
        let candidate = parsed.gradeResult;
        let mode = parsed.resultMode ?? "standard";
        // Legacy browser snapshots must be verified by the account-bound server.
        if (!parsed.ownerEmail) {
          if (!candidate?.evaluation_id) return;
          const response = await fetch("/api/evaluations/" + encodeURIComponent(candidate.evaluation_id), { cache: "no-store" });
          if (!response.ok) return;
          const data = await response.json();
          candidate = data.result; mode = data.mode;
        }
        const params = new URLSearchParams(window.location.search);
        if (params.get("evaluation_id") && params.get("evaluation_id") !== candidate?.evaluation_id) return;
        if (active && isGradeResult(candidate, mode)) {
          setGradeResult(candidate);
          setResultMode(mode);
          if (params.get("evaluation_id") === candidate.evaluation_id && !params.has("checkout_session_id") && !params.has("checkout_canceled") && params.get("from") !== "pricing") setWorkspaceView("result");
        }
      } catch { /* Storage may be unavailable in private browsing. */ }
    };
    void restore().finally(() => { if (active) { setResultOwnerEmail(signedInEmail); setResultReady(true); } });
    return () => { active = false; };
  }, [hasLoadedAccountSummary, signedInEmail, trialRestoreAttempt]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!resultReady || !signedInEmail || resultOwnerEmail !== signedInEmail) return;
    if (!gradeResult) {
      try {
        window.sessionStorage.removeItem(EVALUATION_RESULT_STORAGE_KEY);
        window.localStorage.removeItem(EVALUATION_RESULT_STORAGE_KEY);
      } catch {}
      return;
    }

    const snapshot: StoredEvaluationResultSnapshot = {
      ownerEmail: signedInEmail,
      gradeResult,
      resultMode,
      savedAt: Date.now(),
    };

    try {
      window.sessionStorage.setItem(EVALUATION_RESULT_STORAGE_KEY, JSON.stringify(snapshot));
      // Preserve existing result recovery after closing and reopening the browser.
      window.localStorage.setItem(EVALUATION_RESULT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota/private mode storage failures.
    }
  }, [gradeResult, resultMode, resultReady, signedInEmail, resultOwnerEmail]);

  useEffect(() => {
    if (!hasLoadedAccountSummary) return;
    setDraftReady(false);
    setShowRubricLibrary(false);
    // The length warning can lead to signup before a preview exists. Only
    // carry the mounted guest form into the account verified in this tab.
    const verifiedGuest = verifiedGuestDraftEmail.current === signedInEmail.toLowerCase();
    verifiedGuestDraftEmail.current = null;
    if (signedInEmail && (verifiedGuest || (liveTrial.current && liveTrial.current.preview === trialPreviewRef.current))) {
      setDraftOwnerEmail(signedInEmail);
      setDraftReady(true);
      return;
    }
    // An unavailable or expired snapshot must not leave the previous
    // account's inputs in the editor after logout or an account switch.
    setRubricText(""); setAssignmentText(""); setRubricFiles([]); setAssignmentFiles([]);
    setRubricMode("file"); setAssignmentMode("file"); setGradingMode("standard");
    setDraftProjectId(null); setDraftRestoreNotice("");
    setEditableRubric(null); setOversizedUploads([]); setUnreadableUpload(null);
    setSavedRubric(null);
    setAssignmentInstructions("");
    draftFileKey.current = "";
    let active = true;
    async function restoreDraft() {
      try {
        let key = window.sessionStorage.getItem("rubricheck_draft_files_key");
        if (!key) {
          key = crypto.randomUUID();
          window.sessionStorage.setItem("rubricheck_draft_files_key", key);
        }
        draftFileKey.current = key;
        const draft = parseDraft(window.sessionStorage.getItem(DRAFT_KEY) ?? window.localStorage.getItem(DRAFT_KEY));
        if (!active || !draft || (draft.ownerEmail && draft.ownerEmail !== signedInEmail)) return;
        setDraftProjectId(draft.projectId ?? null);
        if (!new URLSearchParams(window.location.search).has("evaluation_id")) setActiveProjectId(draft.projectId ?? null);
        setRubricText(draft.rubricText);
        setAssignmentText(draft.assignmentText);
        setRubricMode(draft.rubricMode);
        setSavedRubric(draft.savedRubric ?? null);
        setAssignmentInstructions(typeof draft.assignmentInstructions === "string" ? draft.assignmentInstructions : "");
        setAssignmentMode(draft.assignmentMode);
        setGradingMode(draft.gradingMode);
        const files = await loadDraftFiles(key).catch(() => null);
        if (!active) return;
        setRubricFiles(files?.rubric ?? []);
        setAssignmentFiles(files?.assignment ?? []);
        const missing = (draft.hadRubricFile && !files?.rubric.length) || (draft.hadAssignmentFile && !files?.assignment.length);
        setDraftRestoreNotice(missing
          ? "Your text inputs were restored. Please re-select files that could not be saved."
          : "Your inputs were restored. You can continue where you left off.");
      } catch {
        // Keep the editor usable when browser storage is blocked.
      } finally {
        if (active) { setDraftOwnerEmail(signedInEmail); setDraftReady(true); }
      }
    }
    void restoreDraft();
    return () => { active = false; };
  }, [hasLoadedAccountSummary, signedInEmail]);

  useEffect(() => {
    if (!draftReady) return;
    const url = new URL(window.location.href);
    const quizReturn = safeQuizReturn(url.searchParams.get("returnTo"));
    if (signedInEmail && quizReturn) { window.location.assign(quizReturn); return; }
    const start = url.searchParams.get("start");
    const entry = start + ":" + (signedInEmail || "guest");
    if (!start || starterRef.current === entry || url.searchParams.has("evaluation_id") || url.searchParams.has("checkout_session_id")) return;
    const practice = practiceRubricFor(start);
    const paste = start === "paste-general" && url.searchParams.get("from") === "blog-paste";
    if (practice || paste) {
      // A guest preview or saved result can finish restoring after the draft.
      if (!resultReady || draftOwnerEmail !== signedInEmail || resultOwnerEmail !== signedInEmail) return;
      const occupied = rubricText || assignmentText || assignmentInstructions || savedRubric ||
        rubricFiles.length || assignmentFiles.length || rubricMode === "library" || (!paste && rubricMode === "general") ||
        draftProjectId || activeProjectId || draftSaveFailed ||
        (draftRestoreNotice && draftRestoreNotice !== "Your inputs were restored. You can continue where you left off.");
      const otherFlow = workspaceView !== "compose" || gradeResult || trialPreview || trialClaimError ||
        sampleSelected || showLoginModal || showRubricLibrary || isResumingCheckout || isLoading ||
        url.searchParams.get("from") === "pricing" || Array.from(url.searchParams.keys()).some(key => key !== "start" && key !== "from");
      if (!occupied && !otherFlow && paste && !trialUsed) {
        setRubricMode("general");
        setAssignmentMode("text");
        pasteFocusPending.current = true;
      } else if (!occupied && !otherFlow && practice) {
        setRubricMode("text");
        setRubricText(practice);
        setAssignmentMode("text");
        setDraftRestoreNotice("Practice rubric loaded. Paste your paragraph under Assignment and review it before submitting.");
      }
    }
    starterRef.current = entry;
    if (start === "login" && !signedInEmail) setShowLoginModal(true);
    if (start === "general") { setRubricMode("general"); setSavedRubric(null); setSampleSelected(false); }
    if (start === "library") {
      if (signedInEmail) setShowRubricLibrary(true);
      else { setShowLoginModal(true); return; }
    }
    url.searchParams.delete("start");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    if (!pasteFocusPending.current) {
      requestAnimationFrame(() => document.getElementById("rubric-checker")?.scrollIntoView({ block: "start" }));
    }
  }, [draftReady, signedInEmail, resultReady, draftOwnerEmail, resultOwnerEmail, rubricText, assignmentText,
    assignmentInstructions, savedRubric, rubricFiles, assignmentFiles, rubricMode, draftProjectId, activeProjectId,
    draftSaveFailed, draftRestoreNotice, workspaceView, gradeResult, trialPreview, trialClaimError, trialUsed,
    sampleSelected, showLoginModal, showRubricLibrary, isResumingCheckout, isLoading]);

  // Wait for React to replace the file chooser with the textarea before focusing it.
  useEffect(() => {
    if (!pasteFocusPending.current || rubricMode !== "general" || assignmentMode !== "text") return;
    pasteFocusPending.current = false;
    const editor = document.getElementById("assignment-entry-control");
    if (!(editor instanceof HTMLTextAreaElement) || editor.matches(":disabled") || !editor.getClientRects().length) return;
    editor.focus({ preventScroll: true });
    editor.scrollIntoView({ block: "center" });
    if (document.activeElement === editor) trackGrowth("blog_paste_ready");
  }, [rubricMode, assignmentMode, draftReady, resultReady, signedInEmail, draftOwnerEmail, resultOwnerEmail]);

  useEffect(() => {
    if (!draftReady || draftOwnerEmail !== signedInEmail) return;
    const snapshot: EvaluationDraft = {
      ownerEmail: signedInEmail, projectId: draftProjectId,
      rubricMode, savedRubric, assignmentInstructions, assignmentMode, rubricText, assignmentText, gradingMode,
      hadRubricFile: rubricFiles.length > 0, hadAssignmentFile: assignmentFiles.length > 0,
      savedAt: Date.now(),
    };
    const save = () => {
      try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(snapshot)); }
      catch {
        setDraftSaveFailed(true);
        setDraftRestoreNotice("Browser storage is unavailable. Keep this page open to preserve your inputs.");
      }
    };
    save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [draftReady, signedInEmail, draftOwnerEmail, draftProjectId, rubricMode, savedRubric, assignmentInstructions, assignmentMode, rubricText, assignmentText, gradingMode, rubricFiles.length, assignmentFiles.length]);

  useEffect(() => {
    if (!draftReady || !draftFileKey.current) return;
    draftFilesSave.current = draftFilesSave.current.catch(() => {}).then(() =>
      saveDraftFiles(draftFileKey.current, rubricFiles, assignmentFiles),
    );
    void draftFilesSave.current.catch(() => {
      setDraftSaveFailed(true);
      setDraftRestoreNotice("Files could not be saved in this browser. Re-select them after returning.");
    });
  }, [draftReady, rubricFiles, assignmentFiles]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try { window.localStorage.setItem(GRADING_MODE_STORAGE_KEY, gradingMode); } catch {}
  }, [gradingMode]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncDebugFlag = () => {
      setShowEnvDebugFooter(shouldShowEnvDebugFooter());
    };

    syncDebugFlag();
    window.addEventListener("popstate", syncDebugFlag);
    return () => {
      window.removeEventListener("popstate", syncDebugFlag);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const sessionId = searchParams.get("checkout_session_id")?.trim() ?? "";
    if (!sessionId || !draftReady || !resultReady) {
      return;
    }

    let cancelled = false;

    async function finalizeCheckoutReturn() {
      setIsResumingCheckout(true);
      setDraftRestoreNotice("Finalizing your purchase...");

      try {
        let lastData: CheckoutConfirmResponse = {};

        for (let attempt = 0; attempt < 4; attempt += 1) {
          const response = await fetch("/api/checkout/confirm", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ sessionId }),
          });

          const data: CheckoutConfirmResponse = await response.json().catch(() => ({}));
          lastData = data;

          if (response.ok && data.ok === true) {
            await refreshAccountSummary();
            await refreshEntitlementStatus();
            if (cancelled) {
              return;
            }

            if (data.evaluationId) {
              setDraftRestoreNotice("Purchase confirmed. Preparing detailed feedback for your original assignment...");
              const upgrade = await fetch("/api/evaluations/upgrade", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sessionId }),
              });
              const detail = await upgrade.json();
              if (cancelled) return;
              if (upgrade.status === 410) {
                setDraftRestoreNotice("Purchase confirmed. The saved result has expired. Your restored inputs are available for a new evaluation.");
                removeCheckoutSessionIdFromUrl();
                return;
              }
              if (!upgrade.ok || !isGradeResult(detail.result, detail.mode ?? "standard")) {
                setDraftRestoreNotice("Purchase confirmed. Detailed feedback is still pending. Refresh to retry without another purchase or credit charge.");
                return;
              }
              setResultOwnerEmail(currentAccountRef.current);
              setGradeResult(detail.result);
              setResultMode(detail.mode);
              setWorkspaceView("result");
              setShouldFocusEvaluationHeading(true);
              setDraftRestoreNotice("Upgrade complete. Detailed feedback for your original assignment is ready.");
              removeCheckoutSessionIdFromUrl();
              return;
            }
            setDraftRestoreNotice(
              data.mode === "credits"
                ? data.creditsAdded && data.creditsAdded > 0
                  ? translate(languageRef.current, "Top-up applied. {count} evaluation credits were added to your account.", { count: data.creditsAdded })
                  : "Top-up is now available on this account."
                : "Pro is now active on this device.",
            );
            removeCheckoutSessionIdFromUrl();
            return;
          }

          if (!(response.ok && data.ok === false && data.status === "pending")) {
            throw new Error(data.code ?? data.error ?? "CHECKOUT_CONFIRM_FAILED");
          }

          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
        }

        if (cancelled) {
          return;
        }

        setDraftRestoreNotice(
          lastData.mode === "pro"
            ? "Your payment confirmation is still processing. Refresh in a moment to check Pro activation."
            : "Your payment confirmation is still processing. Refresh in a moment to check your top-up.",
        );
      } catch {
        if (cancelled) {
          return;
        }

        setDraftRestoreNotice("We could not confirm the purchase yet. Refresh to retry confirmation without starting another checkout.");
      } finally {
        if (!cancelled) setIsResumingCheckout(false);
      }
    }

    void finalizeCheckoutReturn();

    return () => {
      cancelled = true;
    };
  }, [refreshAccountSummary, refreshEntitlementStatus, draftReady, resultReady]);

  useEffect(() => {
    if (!resultReady || !hasLoadedAccountSummary || !signedInEmail) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("evaluation_id");
    if (!id || params.has("checkout_session_id")) return;
    let active = true;
    const navigation = openRequestRef.current;
    void fetch("/api/workspace/assignments/" + encodeURIComponent(id), { cache: "no-store" })
      .then(response => response.status === 404 ? fetch("/api/evaluations/" + encodeURIComponent(id), { cache: "no-store" }) : response)
      .then(async response => {
        const data = await response.json();
        if (!active || navigation !== openRequestRef.current) return;
        if (response.ok && isGradeResult(data.result, data.mode ?? "standard")) {
          setResultOwnerEmail(signedInEmail);
          setGradeResult(data.result);
          setResultMode(data.mode);
          if (!params.has("checkout_canceled") && params.get("from") !== "pricing") setWorkspaceView("result");
        } else {
          setWorkspaceNotice(data.message || "Could not open this assignment.");
        }
      }).catch(() => { /* The browser snapshot remains available during an outage. */ });
    return () => { active = false; };
  }, [resultReady, hasLoadedAccountSummary, signedInEmail]);

  useEffect(() => {
    if (loadingStep !== "evaluatingAssignment") {
      setEvaluationMessageIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setEvaluationMessageIndex((prev) => (prev + 1) % evaluationRotatingMessages.length);
    }, 1200);

    return () => {
      clearInterval(interval);
    };
  }, [loadingStep]);

  useEffect(() => {
    if (!gradeResult || !evaluationHeadingRef.current) {
      return;
    }

    if (!shouldFocusEvaluationHeading) {
      return;
    }

    setShouldFocusEvaluationHeading(false);
    evaluationHeadingRef.current.focus();
    evaluationHeadingRef.current.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    window.getSelection()?.removeAllRanges();
  }, [gradeResult, shouldFocusEvaluationHeading]);

  useEffect(() => {
    let cancelled = false;

    async function loadComparisonImages() {
      try {
        const response = await fetch("/api/comparison-images", {
          method: "GET",
          cache: "no-store",
        });
        const data: ComparisonImagesResponse = await response.json().catch(() => ({}));
        const images = Array.isArray(data.images)
          ? data.images.filter(
              (item) =>
                item &&
                typeof item === "object" &&
                typeof item.name === "string" &&
                typeof item.src === "string",
            )
          : [];

        if (cancelled) {
          return;
        }

        setComparisonImages(images);
      } catch {
        if (!cancelled) {
          setComparisonImages([]);
        }
      }
    }

    void loadComparisonImages();

    return () => {
      cancelled = true;
    };
  }, []);

  const updateComparisonGalleryScrollState = useCallback(() => {
    const galleryElement = comparisonGalleryRef.current;
    if (!galleryElement || isComparisonCollapsed) {
      setCanScrollComparisonLeft(false);
      setCanScrollComparisonRight(false);
      return;
    }

    const maxScrollLeft = galleryElement.scrollWidth - galleryElement.clientWidth;
    setCanScrollComparisonLeft(galleryElement.scrollLeft > 2);
    setCanScrollComparisonRight(galleryElement.scrollLeft < maxScrollLeft - 2);
  }, [isComparisonCollapsed]);

  useEffect(() => {
    const refreshScrollState = () => {
      requestAnimationFrame(() => {
        updateComparisonGalleryScrollState();
      });
    };

    refreshScrollState();
    window.addEventListener("resize", refreshScrollState);
    return () => {
      window.removeEventListener("resize", refreshScrollState);
    };
  }, [comparisonImages.length, isComparisonCollapsed, updateComparisonGalleryScrollState]);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current) {
        clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showAccountMenu && !showBillingMenu) {
      return;
    }

    const handleDocumentPointerDown = (event: MouseEvent) => {
      const targetNode = event.target as Node | null;
      if (
        !targetNode ||
        (!accountMenuRef.current?.contains(targetNode) && !billingMenuRef.current?.contains(targetNode))
      ) {
        setShowAccountMenu(false);
        setShowBillingMenu(false);
      }
    };

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowAccountMenu(false);
        setShowBillingMenu(false);
      }
    };

    document.addEventListener("mousedown", handleDocumentPointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleDocumentPointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [showAccountMenu, showBillingMenu]);

  useEffect(() => {
    void refreshEntitlementStatus();
  }, [refreshEntitlementStatus]);

  // A paid result can point to a completed Checkout session. Reusing it
  // would restore that purchase instead of starting the next one.
  const upgradeId = signedInEmail && resultOwnerEmail === signedInEmail && !sampleSelected
    && workspaceView !== "project" && gradeResult?.access_tier === "free" ? gradeResult.evaluation_id : undefined;
  const pricingHref = href(upgradeId ? "/pricing?evaluation_id=" + encodeURIComponent(upgradeId) : "/pricing");
  // Offer only the current account's free result. A plan link replaces the
  // blurred placeholder and the extra "Show" step for locked rewrites.
  const criterionPlans = showResultOffer && upgradeId && upgradeId === displayedResult?.evaluation_id ? (
    <Link
      href={href(`/pricing?tab=pro&evaluation_id=${encodeURIComponent(upgradeId)}`)}
      prefetch={false}
      target={draftSaveFailed ? "_blank" : undefined}
      rel={draftSaveFailed ? "noopener" : undefined}
      className="mt-2 flex min-h-11 items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-start hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600"
    >
      <span>
        <span className="block text-sm font-semibold text-indigo-700 underline underline-offset-2">{t("Compare Pro and credits")}</span>
        <span className="mt-1 block text-xs leading-5 text-slate-600">{t("Both unlock detailed feedback. Pro also includes rewrite suggestions.")}</span>
        {draftSaveFailed && <span className="mt-1 block text-xs leading-5 text-amber-800">{t("Pricing opens in a new tab. Keep this tab open for your draft.")}</span>}
      </span>
      <span aria-hidden="true" className="text-indigo-700 rtl:rotate-180">→</span>
    </Link>
  ) : null;

  // On phones, deliver the promised brief before the offer. The two plan
  // links replace the first locked row's duplicate comparison link.
  const firstMobileBrief = criterionPlans && displayedResult?.criteria[0]?.detailed_breakdown_locked
    ? displayedResult.criteria[0] : null;

  function goToPricingPage() {
    return openPricingWithDraft(pricingHref);
  }

  async function openPricingWithDraft(destination: string) {
    if (!draftReady) return;
    try {
      const snapshot: EvaluationDraft = {
        ownerEmail: signedInEmail, projectId: draftProjectId,
        rubricMode, savedRubric, assignmentInstructions, assignmentMode, rubricText, assignmentText, gradingMode,
        hadRubricFile: rubricFiles.length > 0, hadAssignmentFile: assignmentFiles.length > 0, savedAt: Date.now(),
      };
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(snapshot));
      await draftFilesSave.current.catch(() => {});
      if (rubricFiles.length || assignmentFiles.length) await saveDraftFiles(draftFileKey.current, rubricFiles, assignmentFiles);
    } catch {
      setDraftSaveFailed(true);
      if (showDailyLimitAlert) setLimitSaveFailed(true);
      else setDraftRestoreNotice("Your browser could not save these inputs. Keep this page open and open Pricing in a new tab.");
      return;
    }
    setShowLoginModal(false);
    setShowStrictModeUpgradeModal(false);
    setShowAccountMenu(false);
    setShowBillingMenu(false);
    window.location.assign(destination);
  }

  function toggleRewriteSection(criteriaKey: string) {
    setExpandedRewriteSections((previous) => ({
      ...previous,
      [criteriaKey]: !previous[criteriaKey],
    }));
  }

  function setShareFeedbackWithReset(nextState: ShareFeedbackState, durationMs = 2200) {
    if (copyResetTimerRef.current) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }

    setShareFeedback(nextState);

    if (nextState === "idle") {
      return;
    }

    copyResetTimerRef.current = setTimeout(() => {
      setShareFeedback("idle");
    }, durationMs);
  }

  function handleScrollComparisonGallery(direction: "left" | "right") {
    const galleryElement = comparisonGalleryRef.current;
    if (!galleryElement) {
      return;
    }

    const scrollAmount = Math.max(260, Math.floor(galleryElement.clientWidth * 0.72));
    const delta = direction === "left" ? -scrollAmount : scrollAmount;
    galleryElement.scrollBy({ left: delta, behavior: "smooth" });
  }

  function openAdminCombineModal() {
    if (!canAccessAdmin || !gradeResult) {
      return;
    }

    setAdminCombineError("");
    setAdminRealScoreInput("");
    setAdminRealScoreImageFile(null);
    setShowAdminCombineModal(true);
  }

  function closeAdminCombineModal() {
    if (isAdminCombining) {
      return;
    }

    setShowAdminCombineModal(false);
    setAdminCombineError("");
    setAdminRealScoreInput("");
    setAdminRealScoreImageFile(null);
  }

  function handleAdminRealImageFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!file) {
      return;
    }

    setAdminCombineError("");
    setAdminRealScoreImageFile(file);
  }

  async function captureEvaluationAreaDataUrl(): Promise<string> {
    if (!gradeResult) {
      throw new Error("GRADE_RESULT_MISSING");
    }

    if (!evaluationCaptureRef.current) {
      const fallbackCanvas = buildShareFallbackCanvas(displayedResult ?? gradeResult, siteLanguage);
      return fallbackCanvas.toDataURL("image/png");
    }

    try {
      const { default: html2canvas } = await import("html2canvas");
      const capturedCanvas = await html2canvas(evaluationCaptureRef.current, {
        backgroundColor: "#ffffff",
        scale: Math.min(1.5, window.devicePixelRatio || 1),
        useCORS: true,
        logging: false,
      });

      const capturedDataUrl = capturedCanvas.toDataURL("image/png");
      if (capturedDataUrl.startsWith("data:image/png")) {
        return capturedDataUrl;
      }
    } catch {
      // Fallback rendering below.
    }

    const fallbackCanvas = buildShareFallbackCanvas(displayedResult ?? gradeResult, siteLanguage);
    return fallbackCanvas.toDataURL("image/png");
  }

  async function buildAdminCombinedImageDataUrl(
    rubricImageSrc: string,
    realImageSrc: string,
    rubricScoreLabel: string,
    realScoreLabel: string,
    matchPercentage: number,
  ): Promise<string> {
    const [rubricImage, realImage] = await Promise.all([
      loadImageForCanvas(rubricImageSrc),
      loadImageForCanvas(realImageSrc),
    ]);

    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 1080;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("COMBINED_CANVAS_CONTEXT_MISSING");
    }

    const outerPadding = 44;
    const cardGap = 28;
    const headerHeight = 170;
    const cardWidth = (canvas.width - outerPadding * 2 - cardGap) / 2;
    const cardHeight = canvas.height - outerPadding * 2 - headerHeight;
    const leftCardX = outerPadding;
    const rightCardX = outerPadding + cardWidth + cardGap;
    const cardY = outerPadding + headerHeight;

    const backgroundGradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    backgroundGradient.addColorStop(0, "#eef2ff");
    backgroundGradient.addColorStop(1, "#f8fafc");
    context.fillStyle = backgroundGradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.textBaseline = "top";
    context.textAlign = "center";
    context.fillStyle = "#1e293b";
    context.font = "800 84px system-ui, -apple-system, Segoe UI, sans-serif";
    context.fillText(`${matchPercentage}%`, canvas.width / 2, 36);
    context.fillStyle = "#475569";
    context.font = "700 30px system-ui, -apple-system, Segoe UI, sans-serif";
    context.fillText("MATCH", canvas.width / 2, 124);
    context.textAlign = "left";

    drawRoundedRect(context, leftCardX, cardY, cardWidth, cardHeight, 24);
    context.fillStyle = "#ffffff";
    context.fill();
    context.strokeStyle = "#e2e8f0";
    context.lineWidth = 2;
    context.stroke();

    drawRoundedRect(context, rightCardX, cardY, cardWidth, cardHeight, 24);
    context.fillStyle = "#ffffff";
    context.fill();
    context.strokeStyle = "#e2e8f0";
    context.lineWidth = 2;
    context.stroke();

    context.fillStyle = "#334155";
    context.font = "700 26px system-ui, -apple-system, Segoe UI, sans-serif";
    context.fillText("RubriCheck", leftCardX + 24, cardY + 20);
    context.fillStyle = "#4338ca";
    context.font = "700 34px system-ui, -apple-system, Segoe UI, sans-serif";
    context.fillText(`${rubricScoreLabel} / 100`, leftCardX + 24, cardY + 58);

    context.fillStyle = "#334155";
    context.font = "700 26px system-ui, -apple-system, Segoe UI, sans-serif";
    context.fillText("Real", rightCardX + 24, cardY + 20);
    context.fillStyle = "#0f766e";
    context.font = "700 34px system-ui, -apple-system, Segoe UI, sans-serif";
    context.fillText(`${realScoreLabel} / 100`, rightCardX + 24, cardY + 58);

    const imageInset = 20;
    const imageTopOffset = 118;
    const imageBoxHeight = cardHeight - imageTopOffset - imageInset;
    drawRoundedRect(
      context,
      leftCardX + imageInset,
      cardY + imageTopOffset,
      cardWidth - imageInset * 2,
      imageBoxHeight,
      16,
    );
    context.fillStyle = "#f8fafc";
    context.fill();

    drawRoundedRect(
      context,
      rightCardX + imageInset,
      cardY + imageTopOffset,
      cardWidth - imageInset * 2,
      imageBoxHeight,
      16,
    );
    context.fillStyle = "#f8fafc";
    context.fill();

    drawImageContained(
      context,
      rubricImage,
      leftCardX + imageInset + 10,
      cardY + imageTopOffset + 10,
      cardWidth - imageInset * 2 - 20,
      imageBoxHeight - 20,
    );
    drawImageContained(
      context,
      realImage,
      rightCardX + imageInset + 10,
      cardY + imageTopOffset + 10,
      cardWidth - imageInset * 2 - 20,
      imageBoxHeight - 20,
    );

    return canvas.toDataURL("image/png");
  }

  async function handleAdminCombineSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAccessAdmin) {
      return;
    }

    if (!gradeResult) {
      setAdminCombineError("Run grading first.");
      return;
    }

    const parsedRealScore = parseScoreValue(adminRealScoreInput);
    if (parsedRealScore === null) {
      setAdminCombineError("Enter a real score between 0 and 100.");
      return;
    }

    if (!adminRealScoreImageFile) {
      setAdminCombineError("Upload a real score image.");
      return;
    }

    if (!adminRealScoreImageFile.type.startsWith("image/")) {
      setAdminCombineError("Only image files are supported.");
      return;
    }

    if (adminRealScoreImageFile.size > MAX_ADMIN_REAL_IMAGE_SIZE_BYTES) {
      setAdminCombineError("Real image must be 8MB or smaller.");
      return;
    }

    setIsAdminCombining(true);
    setAdminCombineError("");

    try {
      const evaluationImageSrc = await captureEvaluationAreaDataUrl();
      const realImageSrc = await readImageFileAsDataUrl(adminRealScoreImageFile);
      const matchPercentage = calculateMatchPercentage(gradeResult.overall_range, parsedRealScore);
      const combinedImageSrc = await buildAdminCombinedImageDataUrl(
        evaluationImageSrc,
        realImageSrc,
        formatOverallScoreDisplay(gradeResult.overall_range),
        String(parsedRealScore),
        matchPercentage,
      );

      const createdImage: ComparisonImage = {
        name: `combined-${Date.now()}.png`,
        src: combinedImageSrc,
      };
      setComparisonImages((previous) => [createdImage, ...previous]);
      setSelectedComparisonImage(createdImage);
      setShowAdminCombineModal(false);
      setAdminRealScoreInput("");
      setAdminRealScoreImageFile(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "COMBINE_FAILED";
      if (message === "IMAGE_READ_FAILED" || message === "IMAGE_LOAD_FAILED") {
        setAdminCombineError("Real image format is not supported. Use PNG, JPG, WEBP, or GIF.");
      } else if (message === "COMBINED_CANVAS_CONTEXT_MISSING") {
        setAdminCombineError("Your browser could not create a canvas image. Please retry.");
      } else {
        setAdminCombineError("Could not create a combined image. Please try again.");
      }
    } finally {
      setIsAdminCombining(false);
    }
  }

  async function handleShareResultsImage() {
    if (!gradeResult) {
      return;
    }

    setIsSharingImage(true);
    setShareFeedbackWithReset("idle");

    try {
      const canvas = buildShareFallbackCanvas(displayedResult ?? gradeResult, siteLanguage);
      const imageBlob = await canvasToBlob(canvas);
      if (!imageBlob || imageBlob.size === 0) {
        throw new Error("IMAGE_BLOB_EMPTY");
      }

      const copied = await copyImageToClipboard(imageBlob);
      if (copied) {
        setShareFeedbackWithReset("copied", 2800);
        return;
      }

      downloadShareImage(imageBlob);
      setShareFeedbackWithReset("downloaded", 3200);
    } catch {
      setShareFeedbackWithReset("failed", 2800);
    } finally {
      setIsSharingImage(false);
    }
  }

  function clearFile(field: InputField, inputRef?: RefObject<HTMLInputElement | null>) {
    if (field === "rubric") {
      setRubricFiles([]);
    } else {
      setAssignmentFiles([]);
    }

    if (inputRef?.current) {
      inputRef.current.value = "";
      return;
    }

    if (field === "rubric") {
      if (rubricInputRef.current) {
        rubricInputRef.current.value = "";
      }
      if (rubricCameraInputRef.current) {
        rubricCameraInputRef.current.value = "";
      }
      return;
    }

    if (assignmentInputRef.current) {
      assignmentInputRef.current.value = "";
    }
    if (assignmentCameraInputRef.current) {
      assignmentCameraInputRef.current.value = "";
    }
  }

  function switchRubricMode(nextMode: EvaluationDraft["rubricMode"]) {
    setSavedRubric(null);
    setRubricMode(nextMode);
    setError("");

    if (nextMode === "text" || nextMode === "general") {
      clearFile("rubric");
      return;
    }

    setRubricText("");
  }

  function switchAssignmentMode(nextMode: InputMode) {
    setAssignmentMode(nextMode);
    setError("");
    // Keep both versions while the user tries an excerpt of a long upload.
    if (uploadLength(assignmentFiles) > TRIAL_TEXT_LIMIT) return;

    if (nextMode === "text") {
      clearFile("assignment");
      return;
    }

    setAssignmentText("");
  }

  function swapRubricAndAssignment() {
    if (isLoading || (rubricMode !== "text" && rubricMode !== "file")) return;
    // Swap the active modes and all draft contents together. The mode-switch
    // helpers intentionally clear inputs, so they must not be used here.
    setRubricMode(assignmentMode);
    setAssignmentMode(rubricMode);
    setRubricText(assignmentText);
    setAssignmentText(rubricText);
    setRubricFiles(assignmentFiles);
    setAssignmentFiles(rubricFiles);
    for (const ref of [rubricInputRef, rubricCameraInputRef, assignmentInputRef, assignmentCameraInputRef]) {
      if (ref.current) ref.current.value = "";
    }
    setError("");
    setErrorCode("");
  }

  function applyFileSelection(field: InputField, selectedFiles: File[], mode: "replace" | "append" = "replace") {
    const existingFiles = field === "rubric" ? rubricFiles : assignmentFiles;
    const nextFiles = mode === "append" ? [...existingFiles, ...selectedFiles] : selectedFiles;
    const validationError = validateFiles(nextFiles);
    if (validationError) {
      setError(validationError);
      // Keep the original pages if adding or replacing a file fails.
      if (existingFiles.length) return;
      clearFile(field);
      return;
    }

    setError("");
    if (field === "rubric") {
      setRubricFiles(nextFiles);
    } else {
      setAssignmentFiles(nextFiles);
    }
  }

  function handleFileInputChange(
    field: InputField,
    event: ChangeEvent<HTMLInputElement>,
    mode: "replace" | "append" = "replace",
  ) {
    const selectedFiles = event.target.files ? Array.from(event.target.files) : [];
    if (selectedFiles.length === 0) {
      restoreBrowserFocus();
      return;
    }

    applyFileSelection(field, selectedFiles, mode);
    restoreBrowserFocus();
  }

  function handleDrop(
    field: InputField,
    event: DragEvent<HTMLDivElement>,
    setDragOver: (value: boolean) => void,
  ) {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);

    const files = event.dataTransfer.files;
    if (!files || files.length === 0) {
      return;
    }

    applyFileSelection(field, Array.from(files));
  }

  function mapApiError(data: GradeErrorResponse): string {
    const message = data.code ?? data.error;

    if (message === "TRIAL_PENDING" || message === "TRIAL_INPUT_TOO_LONG" || message === "TRIAL_UNAVAILABLE") {
      return data.message || t("The preview is temporarily unavailable. Please retry shortly.");
    }

    if (message === "EVALUATION_PENDING") {
      return t("Your evaluation is still running. Please wait a moment and retry.");
    }
    if (message === "EVALUATION_ALREADY_COMPLETED") {
      return t("This evaluation already completed and was only counted once. Check your saved result, or submit again to start a new evaluation.");
    }
    if (message === "OPENAI_TIMEOUT") {
      return t("The AI review is taking longer than expected. Please retry.");
    }

    if (message === "REDIS_UNAVAILABLE") {
      return t("We are temporarily verifying limits in safe mode. Please retry shortly.");
    }

    if (message === "RUBRIC_STRUCTURE_FAILED" && data.details?.reason === "model_total_mismatch") {
      return t("We could not match the points we read to the rubric total. Paste the complete scoring table, including its total if shown, or upload a clearer copy.");
    }

    if (message === "SERVICE_UNAVAILABLE" || message === "RUBRIC_MODEL_UNAVAILABLE" || message === "RUBRIC_STRUCTURE_FAILED") {
      return t("Service is temporarily unavailable. Please try again shortly.");
    }

    if (message === "RUBRIC_CRITERIA_NOT_FOUND") {
      return t('No grading criteria were found in the rubric input. Check whether your rubric and assignment are swapped. Use the assessment instructions as your rubric, or choose "{noRubric}".', { noRubric: t("No rubric") });
    }

    if (message === "RUBRIC_INCOMPLETE") {
      const { reason, weights, total } = data.details ?? {};
      if (reason === "first_row_only" && typeof total === "number" && Number.isFinite(total) &&
          Array.isArray(weights) && weights.length === 1 && Number.isFinite(weights[0])) {
        return t("We could read only the first criterion ({points} points) and a total of {total}. Add the remaining rubric images in order, or paste the complete table as text.", { points: weights[0], total });
      }
      return t("Part of the scoring table is missing. Upload all rubric pages or paste the complete table, including every criterion and its points.");
    }

    if (message === "RUBRIC_POINTS_CONFLICT") {
      const { reason, weights, total } = data.details ?? {};
      if (typeof total === "number" && Number.isFinite(total)) {
        if (reason === "image_total") return t("We read {total} as the total. A slash in the image may look like a 1. Check the total and the rows against the original before grading again.", { total });
        if (Array.isArray(weights) && weights.length && weights.every(Number.isFinite)) {
          const sum = Number(weights.reduce((a, b) => a + b, 0).toFixed(3));
          const equation = weights.join(" + ") + " = " + sum;
          if (reason === "points") return t("The listed points add up to {sum}. The rubric total is {total}. Check each row and the total before grading again.", { sum, total }) + " " + equation;
          if (reason === "percent") return t("The listed weights add up to {sum}%. The rubric shows {total} marks. Check for missing rows or incorrect percentages before grading again.", { sum, total }) + " " + equation + "%";
        }
      }
      return t("The rubric gives conflicting point totals. Ask your instructor which total and criterion points to use, then provide the corrected rubric.");
    }

    if (message === "EVALUATION_FAILED") {
      return t("We could not finish grading this assignment. Please try again in a moment.");
    }

    if (message === "MISSING_INPUT") {
      if (data.details?.field === "rubric" || data.details?.field === "assignment") {
        return emptyFileMessage(data.details.field);
      }
      return t("Please provide both a rubric and an assignment.");
    }

    if (message === "FILE_PARSE_FAILED" || message === "TEXT_EXTRACTION_FAILED") {
      const target = data.field === "rubric" ? t("Rubric") : t("Assignment");
      return t("Text extraction failed for {target}. Try a clearer photo, upload another format, or paste text.", { target });
    }

    if (message === "OCR_UNAVAILABLE") {
      return t("Image OCR is temporarily unavailable. Please retry or paste text directly.");
    }

    if (message === "PROTECTED_FILE") {
      return t("This document is encrypted or protected by your organization. Export an unprotected DOCX or TXT file, or paste the text directly.");
    }

    if (message === "IMAGE_TOO_SMALL") {
      return t("This image is too small or blurry for reliable text reading. Upload the original image or a sharper screenshot (ideally 1024x768 or larger), or paste the text directly.");
    }

    if (message === "EXTERNAL_DOCX_IMAGE") {
      return t("This DOCX links to images that cannot be read. Save a new copy with images embedded, export it as a PDF, or paste the complete text.");
    }

    if (message === "UNSUPPORTED_FILE_TYPE") {
      return t("Unsupported file type. Please upload PDF, DOCX, TXT, PNG, JPG, or JPEG.");
    }

    if (message === "FILE_TOO_LARGE") {
      return t("File is too large. Max size is 10MB per file.");
    }

    if (message === "FILE_TOTAL_TOO_LARGE") {
      return t("Total upload is too large. Keep each section under 30MB.");
    }

    if (message === "MULTI_FILE_IMAGES_ONLY") {
      return t("Multiple files are supported for photos only. Upload one PDF/DOCX/TXT file or multiple images.");
    }

    if (message === "RUBRIC_NOT_FOUND") {
      return t("This saved rubric is no longer available. Choose another rubric from My rubrics.");
    }

    if (message === "RUBRIC_LIBRARY_UNAVAILABLE") {
      return t("Could not open your saved rubric. Please try again.");
    }

    if (message === "INVALID_MODE") {
      return t("Invalid grading mode. Please select Standard or Strict Mode.");
    }

    if (message === "INVALID_JSON" || message === "INVALID_INPUT") {
      return t("Please provide valid rubric and assignment inputs.");
    }

    if (message === "INVALID_FORM_DATA") {
      return t("The upload could not be read. Please retry the upload or paste the text.");
    }

    if (message === "FREE_LIMIT_REACHED") {
      return t("You've used the 3 free trial evaluations for this account. Upgrade to Pro or buy credits to continue.");
    }

    return t("Something went wrong. Please try again.");
  }

  function isGradeResult(value: unknown, mode: GradingMode): value is GradeResult {
    if (!value || typeof value !== "object") {
      return false;
    }

    const candidate = value as Partial<GradeResult>;

    const hasTitle = typeof candidate.title === "string";
    const hasAccessTier =
      candidate.access_tier === "free" || candidate.access_tier === "topup" || candidate.access_tier === "pro";
    const hasSummary = typeof candidate.summary === "string";
    const hasOverallRange =
      Array.isArray(candidate.overall_range) &&
      candidate.overall_range.length === 2 &&
      candidate.overall_range.every((item) => typeof item === "number");
    const hasTopImprovements =
      Array.isArray(candidate.top_improvements) &&
      (candidate.top_improvements.length === 3 ||
        (candidate.access_tier === "free" && candidate.top_improvements.length === 1)) &&
      candidate.top_improvements.every((item) => typeof item === "string");
    const hasCriteria =
      Array.isArray(candidate.criteria) &&
      candidate.criteria.every((item) => {
        if (!item || typeof item !== "object") {
          return false;
        }

        const row = item as Partial<CriteriaResult>;
        return (
          typeof row.name === "string" &&
          typeof row.max_score === "number" &&
          (row.score === undefined || typeof row.score === "number") &&
          (row.rationale === undefined || typeof row.rationale === "string") &&
          Array.isArray(row.estimated_range) &&
          row.estimated_range.length === 2 &&
          row.estimated_range.every((value) => typeof value === "number") &&
          typeof row.feedback === "string" &&
          (row.detailed_breakdown_locked === undefined || typeof row.detailed_breakdown_locked === "boolean") &&
          (row.example_revisions === undefined ||
            (Array.isArray(row.example_revisions) &&
              row.example_revisions.length >= 1 &&
              row.example_revisions.length <= 2 &&
              row.example_revisions.every(
                (revision) => typeof revision === "string" && revision.trim().length > 0,
              ))) &&
          (row.evidence === undefined ||
            (Array.isArray(row.evidence) &&
              row.evidence.length >= 1 &&
              row.evidence.length <= 2 &&
              row.evidence.every((snippet) => typeof snippet === "string" && snippet.trim().length > 0)))
        );
      });
    const hasValidHiddenAiAlert =
      candidate.hidden_ai_alert === undefined ||
      (candidate.hidden_ai_alert !== null &&
        typeof candidate.hidden_ai_alert === "object" &&
        candidate.hidden_ai_alert.code === "HIDDEN_AI_TEXT" &&
        Array.isArray(candidate.hidden_ai_alert.sources) &&
        candidate.hidden_ai_alert.sources.length >= 1 &&
        candidate.hidden_ai_alert.sources.length <= 2 &&
        candidate.hidden_ai_alert.sources.every(
          (source) => source === "rubric" || source === "assignment",
        ) &&
        typeof candidate.hidden_ai_alert.message === "string");

    const hasStrictEvidence =
      mode !== "strict" ||
      (Array.isArray(candidate.criteria) &&
        candidate.criteria.every(
          (item) =>
            Array.isArray(item.evidence) &&
            item.evidence.length >= 1 &&
            item.evidence.length <= 2 &&
            item.evidence.every((snippet) => typeof snippet === "string" && snippet.trim().length > 0),
        ));

    return (
      hasTitle &&
      hasAccessTier &&
      hasSummary &&
      hasOverallRange &&
      hasTopImprovements &&
      hasCriteria &&
      hasValidHiddenAiAlert &&
      hasStrictEvidence
    );
  }

  const canPreviewAsGuest = hasLoadedAccountSummary && !signedInEmail && !trialUsed;
  const activeRubricFiles = rubricMode === "file" ? rubricFiles : null;
  const activeAssignmentFiles = assignmentMode === "file" ? assignmentFiles : null;
  const needsNewUpload = unreadableUpload?.rubric === activeRubricFiles &&
    unreadableUpload?.assignment === activeAssignmentFiles;
  function markUploadUnreadable() {
    // Keep the draft, but allow a change event for the same file on re-selection.
    if (activeRubricFiles && rubricInputRef.current) rubricInputRef.current.value = "";
    if (activeAssignmentFiles && assignmentInputRef.current) assignmentInputRef.current.value = "";
    setUnreadableUpload({ rubric: activeRubricFiles, assignment: activeAssignmentFiles });
  }
  function rememberOversizedFiles(rubricLength: unknown, assignmentLength: unknown) {
    const rejected: { files: File[]; length: number }[] = [];
    if (activeRubricFiles && typeof rubricLength === "number" && rubricLength > TRIAL_TEXT_LIMIT)
      rejected.push({ files: activeRubricFiles, length: rubricLength });
    if (activeAssignmentFiles && typeof assignmentLength === "number" && assignmentLength > TRIAL_TEXT_LIMIT)
      rejected.push({ files: activeAssignmentFiles, length: assignmentLength });
    setOversizedUploads(rejected);
    return rejected.length > 0;
  }
  function uploadLength(files: File[] | null) {
    return oversizedUploads.find(item => item.files === files)?.length ?? 0;
  }
  const rubricLength = rubricMode === "text" ? rubricText.trim().length : uploadLength(activeRubricFiles);
  const assignmentLength = assignmentMode === "text" ? assignmentText.trim().length : uploadLength(activeAssignmentFiles);
  const previewTextTooLong = canPreviewAsGuest && (rubricLength > TRIAL_TEXT_LIMIT || assignmentLength > TRIAL_TEXT_LIMIT);
  const rubricProvided = rubricMode === "general" || (rubricMode === "library" ? Boolean(savedRubric) : rubricMode === "file" ? rubricFiles.length > 0 : rubricText.trim().length > 0);
  const assignmentProvided = assignmentMode === "file" ? assignmentFiles.length > 0 : assignmentText.trim().length > 0;
  const missingRubric = errorCode === "MISSING_RUBRIC" && !rubricProvided;
  const missingAssignment = errorCode === "MISSING_ASSIGNMENT" && !assignmentProvided;

  function focusEntry(field: InputField) {
    requestAnimationFrame(() => {
      const control = document.getElementById(field + "-entry-control");
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: "center" });
    });
  }

  function emptyFileMessage(field: InputField) {
    return t(field === "rubric" ? "Rubric" : "Assignment") + " · " + t("This file is empty. Choose a different file or paste the text.");
  }

  function previewLimitAction(field: InputField, length: number) {
    if (length <= TRIAL_TEXT_LIMIT) return null;
    const upload = field === "rubric" ? activeRubricFiles : activeAssignmentFiles;
    const label = field === "rubric" ? t("Rubric") : t("Assignment");
    const action = upload ? t("Choose a shorter file") : t("Edit text");
    return <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="font-semibold">{label} · {t("{count} characters over the limit", { count: length - TRIAL_TEXT_LIMIT })}</p>
      <button type="button" disabled={isLoading} aria-label={label + " · " + action}
        className="min-h-11 rounded-lg px-2 text-start font-semibold text-indigo-800 underline underline-offset-4"
        onClick={() => {
          if (upload) {
            const chooser = field === "rubric" ? rubricInputRef.current : assignmentInputRef.current;
            chooser?.click();
            return;
          }
          const editor = document.getElementById(field + "-entry-control");
          if (!(editor instanceof HTMLTextAreaElement)) return;
          // Place the caret at the limit. Never select or remove draft text.
          const offset = editor.value.length - editor.value.trimStart().length + TRIAL_TEXT_LIMIT;
          editor.setSelectionRange(offset, offset);
          editor.focus();
          editor.scrollIntoView({ block: "center" });
        }}>{action}</button>
      {upload && field === "assignment" && (
        <button type="button" disabled={isLoading}
          className="min-h-11 rounded-lg px-2 text-start font-semibold text-indigo-800 underline underline-offset-4"
          onClick={() => { switchAssignmentMode("text"); focusEntry("assignment"); }}>
          {t("Paste a shorter section")}
        </button>
      )}
    </div>;
  }

  function beginEvaluation(selectedMode: GradingMode) {
    setGradingMode(selectedMode);
    setEditableClaim(null);
    setEditableRubric(null);
    setShowRedisWarning(false);
    setShowDailyLimitAlert(false);
    setLimitSaveFailed(false);
    setLastFreeResult(null);
    setDraftRestoreNotice("");
    setDailyLimitValue(null);
    setShouldFocusEvaluationHeading(false);
    setGradeResult(null);
    setResultMode(null);
    setExpandedRewriteSections({});
    setIsSharingImage(false);
    setShareFeedback("idle");
    setSelectedComparisonImage(null);
    setShowAdminCombineModal(false);
    setAdminRealScoreInput("");
    setAdminRealScoreImageFile(null);
    setAdminCombineError("");
    setIsAdminCombining(false);
  }

  async function submitGrade(selectedMode: GradingMode) {
    if (preferencesLoading || previewTextTooLong || needsNewUpload) return;
    if (evaluationInFlightRef.current) return;
    if (isLoading || !draftReady || isResumingCheckout) {
      return;
    }

    if (selectedMode === "strict" && !canUseCurrentStrictMode) {
      openStrictModeUpgradeModal();
      return;
    }

    if (!ensureEvaluationAccess(selectedMode)) {
      return;
    }

    const stepTimers: Array<ReturnType<typeof setTimeout>> = [];
    setError("");
    setErrorCode("");

    if (!rubricProvided || !assignmentProvided) {
      setErrorCode(!rubricProvided ? "MISSING_RUBRIC" : "MISSING_ASSIGNMENT");
      focusEntry(!rubricProvided ? "rubric" : "assignment");
      return;
    }

    if (rubricMode === "file") {
      const rubricValidationError = validateFiles(rubricFiles);
      if (rubricValidationError) {
        setError(rubricValidationError);
        return;
      }
    }

    if (assignmentMode === "file") {
      const assignmentValidationError = validateFiles(assignmentFiles);
      if (assignmentValidationError) {
        setError(assignmentValidationError);
        return;
      }
    }

    evaluationInFlightRef.current = true;
    const startedAt = performance.now();
    const startedAtIso = new Date().toISOString();

    try {
      setLoadingStep("uploading");
      setUnreadableUpload(null);
      if (activeRubricFiles || activeAssignmentFiles) {
        const [rubricCount, assignmentCount] = await Promise.all([
          uploadedTextLength(activeRubricFiles ?? []), uploadedTextLength(activeAssignmentFiles ?? []),
        ]).catch(() => [null, null]);
        if (rubricCount === null || assignmentCount === null) {
          markUploadUnreadable();
          return;
        }
        if (rubricCount === 0 || assignmentCount === 0) {
          const field = rubricCount === 0 ? "rubric" : "assignment";
          setError(emptyFileMessage(field));
          focusEntry(field);
          return;
        }
        if (canPreviewAsGuest && ((rubricCount ?? 0) > TRIAL_TEXT_LIMIT || (assignmentCount ?? 0) > TRIAL_TEXT_LIMIT)) {
          rememberOversizedFiles(rubricCount, assignmentCount);
          return;
        }
      }
      // A failed local check must leave the current result and its editor intact.
      beginEvaluation(selectedMode);
      // Preserve the key after failures; changed inputs or a completed result start a new attempt.
      const inputs = [draftProjectId, selectedMode, resultLanguage, rubricMode, savedRubric?.id, assignmentInstructions.trim(), assignmentMode, rubricText.trim(), assignmentText.trim(), ...rubricFiles, ...assignmentFiles];
      const previous = evaluationAttemptRef.current;
      if (!previous || previous.inputs.length !== inputs.length || inputs.some((value, index) => value !== previous.inputs[index])) {
        evaluationAttemptRef.current = { inputs, key: crypto.randomUUID() };
      }
      const attemptKey = evaluationAttemptRef.current!.key;
      await flushGrowth();
      if (evaluationAttemptRef.current?.key !== attemptKey) return;
      let requestPromise: Promise<Response>;

      if (rubricMode !== "file" && assignmentMode === "text") {
        requestPromise = fetch("/api/evaluate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": attemptKey,
            ...(draftProjectId ? { "x-project-id": draftProjectId } : {}),
          },
          body: JSON.stringify({
            rubricSource: rubricMode === "general" ? "general" : rubricMode === "library" ? "saved" : "provided",
            ...(rubricMode === "text" ? { rubricText: rubricText.trim() } : {}),
            ...(rubricMode === "library" ? { rubricId: savedRubric?.id } : {}),
            ...(rubricMode === "general" ? { assignmentInstructions: assignmentInstructions.trim() } : {}),
            assignmentText: assignmentText.trim(),
            mode: selectedMode,
            resultLanguage,
          }),
        });
      } else {
        const formData = new FormData();
        formData.set("rubricSource", rubricMode === "general" ? "general" : rubricMode === "library" ? "saved" : "provided");
        if (rubricMode === "library" && savedRubric) formData.set("rubricId", savedRubric.id);
        if (rubricMode === "general") formData.set("assignmentInstructions", assignmentInstructions.trim());

        if (rubricMode === "file") {
          if (rubricFiles.length === 0) {
            setError(t("Please provide both a rubric and an assignment."));
            return;
          }
          for (const file of rubricFiles) {
            formData.append("rubric", file);
          }
        } else if (rubricMode === "text") {
          formData.append("rubricText", rubricText.trim());
        }

        if (assignmentMode === "file") {
          if (assignmentFiles.length === 0) {
            setError(t("Please provide both a rubric and an assignment."));
            return;
          }
          for (const file of assignmentFiles) {
            formData.append("assignment", file);
          }
        } else {
          formData.append("assignmentText", assignmentText.trim());
        }

        formData.append("mode", selectedMode);
        formData.append("resultLanguage", resultLanguage);

        requestPromise = fetch("/api/evaluate", {
          method: "POST",
          body: formData,
          headers: { "Idempotency-Key": attemptKey, ...(rubricMode === "file" ? { "x-rubric-review": "text" } : {}),
            ...(draftProjectId ? { "x-project-id": draftProjectId } : {}) },
        });
      }

      stepTimers.push(
        setTimeout(() => setLoadingStep("parsing"), 150),
        setTimeout(() => setLoadingStep("structuringRubric"), 650),
        setTimeout(() => setLoadingStep("evaluatingAssignment"), 1250),
      );

      const response = await requestPromise;
      for (const timer of stepTimers) {
        clearTimeout(timer);
      }
      setLoadingStep("evaluatingAssignment");

      const contentType = response.headers.get("content-type") ?? "";
      const data: unknown = contentType.includes("application/json")
        ? await response.json()
        : { error: "INTERNAL_SERVER_ERROR" };
      // The server's guest preview contains no account-owned result. Show it
      // while the account summary refreshes; keep the existing gate elsewhere.
      const guestPreview = response.ok && !signedInEmail && isTrialPreview(data);
      if (evaluationAttemptRef.current?.key !== attemptKey) return;
      if (!guestPreview) {
        await refreshAccountSummary();
        if (evaluationAttemptRef.current?.key !== attemptKey) return;
      }

      const apiErrorResponse = (data ?? {}) as GradeErrorResponse;
      setShowRedisWarning(response.headers.get("x-rubricheck-warning") === "REDIS_UNAVAILABLE");
      const apiError =
        data && typeof data === "object" && "error" in data
          ? String((data as { error?: unknown }).error ?? "")
          : "";
      const apiCode =
        data && typeof data === "object" && "code" in data
          ? String((data as { code?: unknown }).code ?? "")
          : "";
      const apiMessage =
        data && typeof data === "object" && "message" in data
          ? String((data as { message?: unknown }).message ?? "")
          : "";
      if ((apiCode || apiError) === "TRIAL_LIMIT_REACHED") {
        setTrialUsed(true);
        setTrialRestoreAttempt(value => value + 1);
        openLoginModal(t("Your free preview has been used. Sign up for 3 free checks · No card required."));
        return;
      }
      if ((apiCode || apiError) === "SIGN_IN_REQUIRED" || (apiCode || apiError) === "AUTH_REQUIRED") {
        openLoginModal(t("Log in to grade your assignment."));
        setError("");
        setErrorCode("");
        return;
      }
      const limitHeaderRaw = response.headers.get("x-ratelimit-limit");
      const limitFromHeader = limitHeaderRaw ? Number.parseInt(limitHeaderRaw, 10) : Number.NaN;
      const limitFromErrorMatch = (apiMessage || apiError).match(/Free(?: trial)? limit reached \((\d+)\)/i);
      const limitFromError = limitFromErrorMatch?.[1]
        ? Number.parseInt(limitFromErrorMatch[1], 10)
        : Number.NaN;
      const detectedDailyLimit =
        Number.isFinite(limitFromHeader) && limitFromHeader > 0
          ? limitFromHeader
          : Number.isFinite(limitFromError) && limitFromError > 0
            ? limitFromError
            : null;
      const interstitialDecision = getEvaluateInterstitialDecision({
        status: response.status,
        payload: apiErrorResponse,
        fallbackLimit: detectedDailyLimit ?? FREE_TRIAL_EVALUATIONS,
      });

      if (interstitialDecision.show) {
        setDailyLimitValue(interstitialDecision.freeLimit ?? FREE_TRIAL_EVALUATIONS);
        setShowDailyLimitAlert(true);
        setError("");
        return;
      }

      if (response.status === 403 && apiCode === "STRICT_MODE_LOCKED" && signedInEmail) {
        openStrictModeUpgradeModal();
        return;
      }

      if (!response.ok) {
        if (apiCode === "TRIAL_INPUT_TOO_LONG" && canPreviewAsGuest &&
          rememberOversizedFiles(apiErrorResponse.details?.rubricLength, apiErrorResponse.details?.assignmentLength)) return;
        if (apiCode === "INVALID_FORM_DATA" && (activeRubricFiles || activeAssignmentFiles)) {
          markUploadUnreadable();
          return;
        }
        if ((apiCode || apiError) === "EVALUATION_ALREADY_COMPLETED") evaluationAttemptRef.current = null;
        setError(mapApiError((data ?? {}) as GradeErrorResponse));
        const extracted = apiErrorResponse.details?.extractedRubric;
        setEditableRubric(apiCode === "RUBRIC_POINTS_CONFLICT" && activeRubricFiles && typeof extracted === "string" && extracted
          ? { files: activeRubricFiles, text: extracted } : null);
        const code = apiCode || apiError;
        setErrorCode(code === "RUBRIC_STRUCTURE_FAILED" && apiErrorResponse.details?.reason === "model_total_mismatch"
          ? "RUBRIC_TOTAL_MISMATCH" : code);
        if ((apiCode || apiError) === "OPENAI_TIMEOUT") {
          setOpenAiTimeoutCount((prev) => prev + 1);
        } else {
          setOpenAiTimeoutCount(0);
        }
        return;
      }

      setOpenAiTimeoutCount(0);

      if (isTrialPreview(data)) {
        const growthAttempt = response.headers.get("x-growth-attempt") ?? undefined;
        liveTrial.current = { preview: data, inputs: draftInputs, growthAttempt };
        setTrialPreview(data); trialPreviewRef.current = data; setTrialUsed(true);
        setSampleSelected(false);
        try { window.sessionStorage.setItem("rubricheck_pending_trial", "1"); } catch {}
        evaluationAttemptRef.current = null;
        if (guestPreview) void refreshAccountSummary();
        requestAnimationFrame(() => {
          const heading = document.getElementById("guest-evaluation-summary");
          heading?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" }); heading?.focus({ preventScroll: true });
        });
        return;
      }

      if (!isGradeResult(data, selectedMode)) {
        setError(t("Something went wrong. Please try again."));
        return;
      }

      evaluationAttemptRef.current = null;
      setShouldFocusEvaluationHeading(true);
      setResultOwnerEmail(signedInEmail);
      setGradeResult(data);
      // The summary alone can fall back to a credit balance if usage is
      // unavailable. Only offer the next check after a confirmed final one.
      if (data.access_tier === "free" && data.evaluation_id &&
          response.headers.get("x-ratelimit-remaining") === "0" &&
          response.headers.get("x-credits-balance") === "0") {
        setLastFreeResult(data.evaluation_id);
        setDailyLimitValue(detectedDailyLimit ?? FREE_TRIAL_EVALUATIONS);
      }
      const growthAttempt = response.headers.get("x-growth-attempt") ?? undefined;
      if (!data.evaluation_id) requestAnimationFrame(() => trackGrowth("evaluation_result_viewed", { attempt: growthAttempt }));
      setResultMode(selectedMode);
      if (response.headers.get("x-history-unavailable") === "1") {
        setWorkspaceNotice(t("Your result is ready, but could not be added to Recents. Keep this page open and try again."));
      }
      if (response.headers.get("x-recovery-unavailable") === "1") {
        setDraftRestoreNotice(t("Your result is ready, but server recovery is temporarily unavailable. Keep your inputs for a later evaluation."));
      }
      if (response.headers.get("x-rubric-library-unavailable") === "1") {
        setDraftRestoreNotice(t("Your result is ready, but the rubric could not be saved to My rubrics. Keep your original rubric for reuse."));
      }
      const elapsedMs = performance.now() - startedAt;
      const requestId = response.headers.get("x-request-id") ?? "unknown";
      requestAnimationFrame(() => {
        console.log(
          `[RubriCheck][GradeTiming] mode=${selectedMode} totalMs=${elapsedMs.toFixed(1)} requestId=${requestId} startedAt=${startedAtIso}`,
        );
      });
    } catch (error) {
      console.error("EVALUATION_REQUEST_FAILED", error);
      trackGrowth("evaluation_network_failed");
      setError(t("Something went wrong. Please try again."));
    } finally {
      evaluationInFlightRef.current = false;
      for (const timer of stepTimers) {
        clearTimeout(timer);
      }
      setLoadingStep("idle");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitGrade("standard");
  }

  function handleStrictSubmit() {
    if (!canUseCurrentStrictMode) {
      openStrictModeUpgradeModal();
      return;
    }

    if (!ensureEvaluationAccess("strict")) {
      return;
    }
    void submitGrade("strict");
  }

  async function handleLogout() {
    verifiedGuestDraftEmail.current = null;
    liveTrial.current = null;
    setEditableClaim(null);
    invalidateAccountSummary();
    setPreviewLogin("idle");
    evaluationAttemptRef.current = null;
    setShowAccountMenu(false);
    setShowBillingMenu(false);

    try {
      await fetch("/api/account/logout", { method: "POST" });
    } catch {
      // Ignore network/logout failures and reset local session state.
    }

    clearAccountSummary();
    setHasProAccess(false);
    setEntitlementStatus("needs_restore");
    setProRestoreNotice("");
    setShowLoginModal(false);
    setRestoreStep("email");
    setRestoreCode("");
    setRestoreError("");
    setRestoreInfo("");
    setGradeResult(null);
    setResultMode(null);
    setActiveProjectId(null);
    setWorkspaceView("compose");
    setWorkspaceNotice("");
    openRequestRef.current++;
    setSelectedComparisonImage(null);
    setShowAdminCombineModal(false);
    setAdminRealScoreInput("");
    setAdminRealScoreImageFile(null);
    setAdminCombineError("");
    setIsAdminCombining(false);

    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(EVALUATION_RESULT_STORAGE_KEY);
        window.localStorage.removeItem(EVALUATION_RESULT_STORAGE_KEY);
      } catch {}
      updateWorkspaceUrl(null);
    }
  }

  async function handleStartRestorePro() {
    setRestoreError("");
    setRestoreInfo("");

    const normalizedEmail = restoreEmail.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setRestoreError(t("Please enter a valid email."));
      return;
    }

    setIsStartingRestore(true);
    try {
      const response = await fetch("/api/entitlement/restore/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: normalizedEmail }),
      });

      const data: RestoreStartResponse = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) {
        throw new Error(data.error ?? data.code ?? "ENTITLEMENT_RESTORE_START_FAILED");
      }

      setRestoreEmail(normalizedEmail);
      setRestoreStep("code");
      if (typeof data.devCode === "string" && /^\d{6}$/.test(data.devCode)) {
        setRestoreCode(data.devCode);
        setRestoreInfo(`Development code: ${data.devCode}`);
      } else {
        setRestoreInfo(data.message ?? t("If that email can receive recovery codes, a code has been sent."));
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "ENTITLEMENT_RESTORE_START_FAILED";
      if (code === "RATE_LIMITED") {
        setRestoreError(t("Too many requests. Please wait and try again."));
        return;
      }
      if (code === "OTP_EMAIL_PROVIDER_NOT_CONFIGURED") {
        setRestoreError(t("Restore email delivery is not configured right now."));
        return;
      }
      if (code === "OTP_EMAIL_SEND_FAILED") {
        setRestoreError(t("Unable to send the verification email right now. Please try again shortly."));
        return;
      }

      if (code === "SERVICE_UNAVAILABLE") {
        setRestoreError(t("Restore is temporarily unavailable. Please try again shortly."));
        return;
      }

      setRestoreError(t("Unable to start restore right now. Please try again."));
    } finally {
      setIsStartingRestore(false);
    }
  }

  async function refreshAfterVerification() {
    if (!trialPreviewRef.current) {
      await refreshAccountSummary();
      return;
    }
    setPreviewLogin("loading");
    const outcome = await refreshAccountSummary({ afterPreviewLogin: true });
    setPreviewLogin(outcome === "unavailable" ? "retry" : "idle");
  }

  async function handleVerifyRestorePro() {
    setRestoreError("");
    setRestoreInfo("");

    const normalizedEmail = restoreEmail.trim().toLowerCase();
    const normalizedCode = restoreCode.trim();

    if (!isValidEmail(normalizedEmail)) {
      setRestoreError(t("Please enter a valid email."));
      setRestoreStep("email");
      return;
    }

    if (!/^\d{6}$/.test(normalizedCode)) {
      setRestoreError(t("Enter the 6-digit code."));
      return;
    }

    setIsVerifyingRestore(true);
    invalidateAccountSummary();
    evaluationAttemptRef.current = null;
    try {
      const response = await fetch("/api/entitlement/restore/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
          code: normalizedCode,
          purpose: loginModalPurpose,
        }),
      });

      const data: RestoreVerifyResponse = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? data.code ?? "ENTITLEMENT_RESTORE_VERIFY_FAILED");
      }

      const activePro = data.ok === true && data.plan === "pro" && data.status === "active";
      setHasProAccess(activePro);
      setEntitlementStatus(activePro ? "active" : "needs_restore");
      setProRestoreNotice(t("Logged in on this device."));
      setRestoreCode("");
      setRestoreStep("email");
      setShowLoginModal(false);
      verifiedGuestDraftEmail.current = !signedInEmail && draftReady && draftOwnerEmail === "" &&
        !draftProjectId && !savedRubric && (rubricText || assignmentText || assignmentInstructions || rubricFiles.length || assignmentFiles.length)
        ? normalizedEmail : null;
      void refreshAfterVerification();
    } catch (error) {
      const code = error instanceof Error ? error.message : "ENTITLEMENT_RESTORE_VERIFY_FAILED";
      if (code === "INVALID_CODE") {
        setRestoreError(t("Invalid or expired code. Please try again."));
        return;
      }
      if (code === "RATE_LIMITED") {
        setRestoreError(t("Too many attempts. Please wait and try again."));
        return;
      }
      if (code === "OTP_EMAIL_PROVIDER_NOT_CONFIGURED") {
        setRestoreError(t("Restore email delivery is not configured right now."));
        return;
      }
      if (code === "OTP_EMAIL_SEND_FAILED") {
        setRestoreError(t("Unable to send the verification email right now. Please try again shortly."));
        return;
      }
      if (code === "SERVICE_UNAVAILABLE") {
        setRestoreError(t("Restore is temporarily unavailable. Please try again shortly."));
        return;
      }

      setRestoreError(t("Unable to verify restore right now. Please try again."));
    } finally {
      setIsVerifyingRestore(false);
    }
  }

  function updateWorkspaceUrl(id: string | null) {
    const url = new URL(window.location.href);
    url.searchParams.delete("evaluation_id");
    url.searchParams.delete("checkout_canceled");
    if (url.searchParams.get("from") === "pricing") url.searchParams.delete("from");
    if (id) url.searchParams.set("evaluation_id", id);
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }

  const canEditClaim = editableClaim && workspaceView === "result" && signedInEmail &&
    draftReady && resultReady && draftOwnerEmail === signedInEmail && resultOwnerEmail === signedInEmail &&
    editableClaim.id === upgradeId && editableClaim.id === displayedResult?.evaluation_id &&
    editableClaim.inputs.every((value, i) => value === draftInputs[i]);

  function editClaimedDraft() {
    if (!canEditClaim || workspaceBusy || isResumingCheckout) return;
    openRequestRef.current++;
    setEditableClaim(null);
    setWorkspaceView("compose");
    updateWorkspaceUrl(null);
    // Leave the previous feedback and its plan links below the editor.
    requestAnimationFrame(() => {
      const section = document.getElementById("assignment-input-title")?.closest("section");
      const control = assignmentMode === "text" ? section?.querySelector("textarea") : assignmentChooserRef.current;
      control?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }

  function startAssignment(projectId: string | null = null) {
    if (workspaceBusy || isResumingCheckout) return;
    liveTrial.current = null;
    setEditableClaim(null);
    openRequestRef.current++;
    evaluationAttemptRef.current = null;
    setActiveProjectId(projectId);
    setDraftProjectId(projectId);
    setSampleSelected(false);
    setTrialPreview(null);
    setWorkspaceView("compose");
    setGradeResult(null);
    setResultMode(null);
    setRubricText(""); setAssignmentText("");
    clearFile("rubric"); clearFile("assignment");
    setRubricMode("file"); setAssignmentMode("file");
    setSavedRubric(null); setAssignmentInstructions(""); setShowRubricLibrary(false);
    setError(""); setErrorCode(""); setWorkspaceNotice(""); setDraftRestoreNotice("");
    setExpandedRewriteSections({}); setShareFeedback("idle");
    updateWorkspaceUrl(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openProject(project: AssignmentProject) {
    if (workspaceBusy || isResumingCheckout) return;
    setEditableClaim(null);
    openRequestRef.current++;
    setActiveProjectId(project.id);
    setWorkspaceView("project");
    setGradeResult(null); setResultMode(null); setWorkspaceNotice("");
    updateWorkspaceUrl(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function openAssignment(item: AssignmentHistoryItem) {
    if (workspaceBusy || isResumingCheckout) return;
    const request = ++openRequestRef.current;
    const account = signedInEmail;
    setOpeningAssignment(true); setWorkspaceNotice("");
    try {
      const response = await fetch("/api/workspace/assignments/" + encodeURIComponent(item.id), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !isGradeResult(data.result, data.mode)) throw new Error(data.message || t("Could not open this assignment."));
      if (request !== openRequestRef.current || currentAccountRef.current !== account) return;
      setResultOwnerEmail(account);
      setEditableClaim(null);
      setGradeResult(data.result); setResultMode(data.mode);
      setDraftRestoreNotice("");
      setActiveProjectId(item.projectId); setWorkspaceView("result");
      setExpandedRewriteSections({}); setShareFeedback("idle");
      setError(""); setErrorCode("");
      updateWorkspaceUrl(item.id);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (error) {
      if (request === openRequestRef.current && currentAccountRef.current === account) setWorkspaceNotice(error instanceof Error ? error.message : t("Could not open this assignment."));
    } finally { if (request === openRequestRef.current) setOpeningAssignment(false); }
  }

  return (
    <AssignmentSidebar
      accountDialogRef={accountSettingsDialog}
      onAccountClose={() => { accountSettingsReturnFocus.current?.focus(); accountSettingsReturnFocus.current = null; }}
      canAccessAdmin={canAccessAdmin} onPricing={() => void goToPricingPage()} onLogout={() => void handleLogout()}
      email={signedInEmail} data={workspace.data} loading={workspace.loading} error={workspace.error}
      busy={workspaceBusy || isResumingCheckout || !draftReady || !resultReady}
      selectedId={gradeResult?.evaluation_id} projectId={activeAssignment?.projectId ?? activeProjectId}
      onNew={() => startAssignment()} onOpen={item => void openAssignment(item)} onProject={openProject}
      onLogin={() => maybeOpenLoginModal()} onRetry={() => void workspace.refresh()}
      onCreate={async name => { const project = await workspace.mutate({ action: "createProject", name }); if (project) openProject(project); }}
    >
    {showRubricLibrary && signedInEmail ? <RubricLibrary key={signedInEmail}
      onClose={() => setShowRubricLibrary(false)}
      onSelect={item => {
        setSavedRubric(item); setRubricMode("library"); clearFile("rubric"); setRubricText("");
        setShowRubricLibrary(false); setError("");
      }} /> : null}
    <main id="main-content" tabIndex={-1} className={styles.page}>
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <WorkspaceRenewalNotice />
        {workspaceNotice && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{t(workspaceNotice)}</p>}
        {trialClaimError && signedInEmail && !trialPreview && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p>{t(trialClaimError)}</p>
            <button type="button" className="min-h-11 font-semibold text-indigo-700 underline"
              disabled={!resultReady} onClick={() => setTrialRestoreAttempt(value => value + 1)}>
              {t("Open criterion feedback")}
            </button>
          </div>
        )}
        {openingAssignment && <p role="status" className="text-sm text-slate-500">{t("Opening assignment...")}</p>}
        {workspaceView === "compose" && activeProject ? <div className={workspaceStyles.contextBar}><div className={workspaceStyles.contextTitle}><WorkspaceIcon name="folder" /><button onClick={() => openProject(activeProject)}>{activeProject.name}</button><span>/ {t("New version")}</span></div></div> : null}
        <section className={workspaceView === "compose" ? styles.workspace : "relative rounded-xl border border-slate-200 bg-white px-5 py-4"}>
          <div className={workspaceView === "compose" ? styles.header : styles.headerCompact}>
            <div className={styles.topbar}>
              <div className={styles.brand}>
                <Image src="/rubricheck-tab-icon.svg" alt="" width={32} height={32} />
                <span>RubriCheck</span>
              </div>
              <div className="inline-flex items-center gap-2">
                {canShowAccountActions() ? (
                  <>
                    <Link
                      href={pricingHref}
                      onClick={(event: import("react").MouseEvent<HTMLAnchorElement>) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); void goToPricingPage(); } }}
                      className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900"
                    > {t("Pricing")} </Link>
                    {signedInEmail ? (
                      <>
                        <div ref={accountMenuRef} className="relative">
                          <button
                            type="button"
                            title={signedInEmail}
                            aria-haspopup="menu"
                            aria-expanded={showAccountMenu}
                            onClick={() => setShowAccountMenu((previous) => !previous)}
                            className="inline-flex items-center px-0.5 py-0.5 transition hover:opacity-90"
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${getEmailInitialAvatarClassName(signedInEmail)}`}
                            >
                              {getEmailInitial(signedInEmail)}
                            </span>
                            <span className="sr-only">{signedInEmail}</span>
                          </button>
                          {showAccountMenu ? (
                            <div
                              role="menu"
                              className="absolute right-0 z-20 mt-2 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                            >
                              <p className="truncate px-2 py-1 text-xs text-slate-500">{signedInEmail}</p>
                              <button type="button" role="menuitem"
                                onClick={() => {
                                  accountSettingsReturnFocus.current = accountMenuRef.current?.querySelector("button") ?? null;
                                  setShowAccountMenu(false);
                                  accountSettingsDialog.current?.showModal();
                                }}
                                className="mt-1 min-h-10 w-full rounded-lg px-2 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                              >{t("Account settings")}</button>
                              {canAccessAdmin ? (
                                <Link
                                  href={href("/admin")}
                                  role="menuitem"
                                  onClick={() => setShowAccountMenu(false)}
                                  className="mt-1 block w-full rounded-lg px-2 py-1.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                                > {t("Admin")} </Link>
                              ) : null}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => void handleLogout()}
                                className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                              > {t("Log out")} </button>
                            </div>
                          ) : null}
                        </div>
                        <div ref={billingMenuRef} className="relative">
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={showBillingMenu}
                            onClick={() => {
                              setShowAccountMenu(false);
                              setShowBillingMenu((previous) => !previous);
                            }}
                            className="inline-flex items-center transition hover:opacity-90"
                            title={t("Open billing options")}
                          >
                            <AccountStatusPill plan={accountPlan} remainingEvaluations={remainingEvaluations} />
                          </button>
                          {showBillingMenu ? (
                            <div
                              role="menu"
                              className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                            >
                              <Link
                                href={href("/billing/manage")}
                                role="menuitem"
                                onClick={() => setShowBillingMenu(false)}
                                className="block w-full rounded-lg px-2 py-1.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                              > {t("Billing and refunds")} </Link>
                            </div>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => maybeOpenLoginModal()}
                        className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900"
                      > {t("Log in")} </button>
                    )}
                  </>
                ) : null}
              </div>
            </div>
            <nav aria-label={t("Product and support")} className={styles.discoveryNav}>
              {[["/product", "Meet RubriCheck"], ["/help", "Help center"]].map(([url, label]) => <Link key={url} href={href(url)} target="_blank" rel="noopener">
                {t(label)} <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3H3v10h10v-3M7 9l6-6m-4 0h4v4" /></svg><span className="sr-only"> ({t("opens in a new tab")})</span>
              </Link>)}
            </nav>
            <h1 hidden={workspaceView !== "compose"} className={styles.title}>{t(ACTIVE_LANDING_COPY.headline)}</h1>
            <p hidden={workspaceView !== "compose"} className={styles.subtitle}>
              {t(ACTIVE_LANDING_COPY.subtitle)}
            </p>
          </div>

          {workspaceView === "compose" && !gradeResult && !trialPreview && draftReady && resultReady &&
            (!signedInEmail ? !trialUsed : !workspace.loading && !workspace.error && workspace.data.assignments.length === 0) ?
            <QuickStartGuide key={signedInEmail || "guest"} disabled={workspaceBusy || isResumingCheckout}
              initiallyOpen={Boolean(signedInEmail) && !rubricText.trim() && !assignmentText.trim() && !rubricFiles.length && !assignmentFiles.length && rubricMode !== "library"}
              onSignup={signedInEmail ? undefined : () => maybeOpenLoginModal(t("New here? Verify your email to create a free account. No password or payment card is needed."), true)} /> : null}

          {!signedInEmail && workspaceView === "compose" ? <>
            <GuestChoices sampleSelected={sampleSelected} disabled={workspaceBusy} onSelect={setSampleSelected} />
            {sampleSelected ? <SampleExperience onTryOwn={() => setSampleSelected(false)} /> : null}
          </> : null}

          {workspaceView === "result" && draftRestoreNotice && resultOwnerEmail === signedInEmail ? (
            <div role="status" className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-800">
              {t(draftRestoreNotice)}
            </div>
          ) : null}
          <form hidden={workspaceView !== "compose" || (!signedInEmail && sampleSelected)} id="rubric-checker" className="scroll-mt-6 space-y-6" onSubmit={handleSubmit}>
            <fieldset disabled={!draftReady || (!signedInEmail && !resultReady)} className="space-y-6">
            <div className={styles.inputGrid}>
              <section aria-labelledby="rubric-input-title" className={styles.inputCard}>
                <div className={styles.inputHeading}>
                  <div className={styles.inputTitle}><span className={styles.step} aria-hidden="true">1</span><h2 id="rubric-input-title" className="text-base font-semibold text-slate-900">{t("Rubric")}</h2></div>
                  <button type="button" disabled={isLoading} onClick={() => signedInEmail ? setShowRubricLibrary(true) : maybeOpenLoginModal(t("Log in to open your saved rubrics."))} className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"><WorkspaceIcon name="folder" />{t("My rubrics")}</button>
                </div>
                <div role="group" aria-label={t("Rubric input method")} className={styles.modes}>
                  <TabButton active={rubricMode === "file"} onClick={() => switchRubricMode("file")}>{t("File")}</TabButton>
                  <TabButton active={rubricMode === "text"} onClick={() => switchRubricMode("text")}>{t("Text")}</TabButton>
                  <TabButton active={rubricMode === "general"} onClick={() => switchRubricMode("general")}>{t("No rubric")}</TabButton>
                </div>
                {missingRubric && <p id="rubric-required" role="alert" className="text-sm font-medium text-red-800">{t("Add your rubric or choose No rubric to use general criteria.")}</p>}

                {rubricMode === "general" ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <h3 className="text-sm font-semibold text-slate-800">{t("General criteria")}</h3>
                      <ul className="mt-3 space-y-2 text-xs text-slate-600">
                        {generalRubric().criteria.map(criterion => <li key={criterion.name} className="flex justify-between gap-3"><span>{criterion.name}</span><span>{criterion.max_score}%</span></li>)}
                      </ul>
                    </div>
                    <label className="block text-xs font-medium text-slate-600">{t("Assignment instructions")} <span className="font-normal text-slate-400">{t("(optional)")}</span>
                      <textarea rows={5} value={assignmentInstructions} maxLength={ASSIGNMENT_INSTRUCTIONS_LIMIT} onChange={event => setAssignmentInstructions(event.target.value)}
                        placeholder={t("Paste the assignment question or instructions")}
                        className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
                    </label>
                  </div>
                ) : rubricMode === "library" && savedRubric ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h3 className="break-words text-sm font-semibold text-slate-800">{savedRubric.name}</h3>
                    <RubricDownloads rubric={savedRubric} />
                    <details className="mt-4 text-xs text-slate-600"><summary className="cursor-pointer">{t("View rubric text")}</summary>
                      <p className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words leading-6">{savedRubric.text}</p>
                    </details>
                  </div>
                ) : rubricMode === "file" ? (
                  <div className="space-y-3">
                    <input
                      id={rubricFileInputId}
                      ref={rubricInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
                      className="hidden"
                      onBlur={restoreBrowserFocus}
                      onChange={(event) => handleFileInputChange("rubric", event)}
                    />
                    <input
                      id={rubricCameraInputId}
                      ref={rubricCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onBlur={restoreBrowserFocus}
                      onChange={(event) => handleFileInputChange("rubric", event, "append")}
                    />
                    <div
                      onDragEnter={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setRubricDragOver(true);
                      }}
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setRubricDragOver(true);
                      }}
                      onDragLeave={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setRubricDragOver(false);
                      }}
                      onDrop={(event) => handleDrop("rubric", event, setRubricDragOver)}
                      className={styles.dropzone}
                      data-dragging={rubricDragOver}
                    >
                      <WorkspaceIcon name="file" />
                      <p>{t("Drag and drop a file here")}</p>
                      <p className={styles.formats}>{t("PDF, DOCX, TXT or images · Up to 10 MB each")}</p>
                      <div className={styles.fileActions}>
                        <button id="rubric-entry-control" aria-describedby={missingRubric ? "rubric-required" : undefined} type="button" onClick={() => rubricInputRef.current?.click()} className={styles.fileButton}> {t("Choose File")} </button>
                        <button type="button" onClick={() => rubricCameraInputRef.current?.click()} className={styles.cameraButton}> {t("Take Photo")} </button>
                      </div>
                    </div>
                    {rubricFiles.length > 0 ? (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm text-slate-700">
                            {t("{count} files selected ({size})", { count: rubricFiles.length, size: formatFileSize(rubricFiles.reduce((sum, file) => sum + file.size, 0)) })}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {rubricFiles.map((file) => file.name).join(", ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => clearFile("rubric")}
                          className="ml-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
                        > {t("Remove")} </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <textarea
                    rows={7}
                    id="rubric-entry-control"
                    aria-labelledby="rubric-input-title"
                    aria-describedby={missingRubric ? "rubric-required" : undefined}
                    value={rubricText}
                    onChange={(event) => setRubricText(event.target.value)}
                    placeholder={t("Paste rubric text here")}
                    className={styles.textarea}
                  />
                )}
              </section>

              <section aria-labelledby="assignment-input-title" className={styles.inputCard}>
                <div className={styles.inputHeading}>
                  <div className={styles.inputTitle}><span className={styles.step} aria-hidden="true">2</span><h2 id="assignment-input-title" className="text-base font-semibold text-slate-900">{t("Assignment")}</h2></div>

                </div>
                <div role="group" aria-label={t("Assignment input method")} className={styles.modes}>
                  <TabButton active={assignmentMode === "file"} onClick={() => switchAssignmentMode("file")}>{t("File")}</TabButton>
                  <TabButton active={assignmentMode === "text"} onClick={() => switchAssignmentMode("text")}>{t("Text")}</TabButton>
                </div>
                {missingAssignment && <p id="assignment-required" role="alert" className="text-sm font-medium text-red-800">{t("Please provide an assignment.")}</p>}
                {assignmentMode === "text" && assignmentFiles.length > 0 && (
                  <p className="text-sm text-slate-600">{t("Only the pasted text will be checked. Choose File to return to your upload.")}</p>
                )}

                {assignmentMode === "file" ? (
                  <div className="space-y-3">
                    <input
                      id={assignmentFileInputId}
                      ref={assignmentInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
                      className="hidden"
                      onBlur={restoreBrowserFocus}
                      onChange={(event) => handleFileInputChange("assignment", event)}
                    />
                    <input
                      id={assignmentCameraInputId}
                      ref={assignmentCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onBlur={restoreBrowserFocus}
                      onChange={(event) => handleFileInputChange("assignment", event, "append")}
                    />
                    <div
                      onDragEnter={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setAssignmentDragOver(true);
                      }}
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setAssignmentDragOver(true);
                      }}
                      onDragLeave={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setAssignmentDragOver(false);
                      }}
                      onDrop={(event) => handleDrop("assignment", event, setAssignmentDragOver)}
                      className={styles.dropzone}
                      data-dragging={assignmentDragOver}
                    >
                      <WorkspaceIcon name="file" />
                      <p>{t("Drag and drop a file here")}</p>
                      <p className={styles.formats}>{t("PDF, DOCX, TXT or images · Up to 10 MB each")}</p>
                      <div className={styles.fileActions}>
                        <button id="assignment-entry-control" aria-describedby={missingAssignment ? "assignment-required" : undefined} ref={assignmentChooserRef} type="button" onClick={() => assignmentInputRef.current?.click()} className={styles.fileButton}> {t("Choose File")} </button>
                        <button type="button" onClick={() => assignmentCameraInputRef.current?.click()} className={styles.cameraButton}> {t("Take Photo")} </button>
                      </div>
                    </div>
                    {assignmentFiles.length > 0 ? (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm text-slate-700">
                            {t("{count} files selected ({size})", { count: assignmentFiles.length, size: formatFileSize(assignmentFiles.reduce((sum, file) => sum + file.size, 0)) })}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {assignmentFiles.map((file) => file.name).join(", ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => clearFile("assignment")}
                          className="ml-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
                        > {t("Remove")} </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <textarea
                    rows={7}
                    id="assignment-entry-control"
                    aria-labelledby="assignment-input-title"
                    aria-describedby={missingAssignment ? "assignment-required" : undefined}
                    value={assignmentText}
                    onChange={(event) => setAssignmentText(event.target.value)}
                    placeholder={t("Paste assignment text here")}
                    className={styles.textarea}
                  />
                )}
              </section>
            </div>

            {showRedisWarning ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"> {t("We're running in a temporary reliability mode while usage services reconnect.")} </div>
            ) : null}
            {errorCode === "OPENAI_TIMEOUT" ? (
              <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p>{t(error)}</p>
                {openAiTimeoutCount >= 2 ? (
                  <p className="mt-1 text-xs">{t("Service is busy right now. Please wait a bit, then retry.")}</p>
                ) : null}
                <button
                  type="button"
                  onClick={() => void submitGrade(gradingMode)}
                  className="mt-3 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white"
                > {t("Retry")} </button>
              </div>
            ) : null}
            {errorCode === "FILE_PARSE_FAILED" ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <p>{t(error)}</p>
                <ul className="mt-2 list-disc pl-5 text-xs">
                  <li>{t("Try again.")}</li>
                  <li>{t("Upload another format (DOCX/TXT).")}</li>
                  <li>{t("Switch to Paste Text.")}</li>
                  <li>{t("If it's a scanned PDF, run OCR first.")}</li>
                </ul>
              </div>
            ) : null}
            {error && !(canPreviewAsGuest && errorCode === "TRIAL_INPUT_TOO_LONG") && errorCode !== "OPENAI_TIMEOUT" && errorCode !== "FILE_PARSE_FAILED" ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <p>{t(error)}</p>
                {errorCode === "RUBRIC_INCOMPLETE" && activeRubricFiles?.length &&
                  activeRubricFiles.every(file => MULTI_UPLOAD_IMAGE_EXTENSIONS.has(getFileExtension(file.name))) ? (
                  <>
                    <input ref={extraRubricImages} type="file" multiple accept=".png,.jpg,.jpeg" className="hidden"
                      onChange={event => {
                        handleFileInputChange("rubric", event, "append");
                        event.currentTarget.value = "";
                      }} />
                    <button type="button" disabled={isLoading} onClick={() => extraRubricImages.current?.click()}
                      className="mt-2 me-2 min-h-11 rounded-lg bg-red-800 px-3 text-sm font-semibold text-white">
                      {t("Add rubric images")}
                    </button>
                  </>
                ) : null}
                {errorCode === "RUBRIC_POINTS_CONFLICT" && editableRubric && editableRubric.files === activeRubricFiles ? (
                  <button type="button" disabled={isLoading} className="mt-2 mr-2 min-h-11 rounded-lg bg-red-800 px-3 text-sm font-semibold text-white"
                    onClick={() => {
                      switchRubricMode("text");
                      setRubricText(editableRubric.text);
                      setEditableRubric(null);
                      setErrorCode("");
                      requestAnimationFrame(() => {
                        const input = document.getElementById("rubric-entry-control");
                        if (!(input instanceof HTMLTextAreaElement)) return;
                        const footer = /^\s*total\s*[:=]?\s*(\d+(?:\.\d+)?)\s*$/im.exec(input.value);
                        if (footer) {
                          const start = footer.index + footer[0].lastIndexOf(footer[1]);
                          input.setSelectionRange(start, start + footer[1].length);
                        }
                        input.focus();
                      });
                    }}>
                    {t("Edit extracted rubric text")}
                  </button>
                ) : null}
                {(errorCode === "RUBRIC_TOTAL_MISMATCH" || errorCode === "RUBRIC_INCOMPLETE" || errorCode === "RUBRIC_POINTS_CONFLICT") &&
                  (rubricMode === "text" || rubricMode === "file") ? (
                    <button type="button" onClick={() => document.getElementById("rubric-entry-control")?.focus()} disabled={isLoading}
                      className="mt-2 min-h-11 rounded-lg border border-red-300 bg-white px-3 text-sm font-semibold disabled:opacity-50">
                      {t("Back to rubric input")}
                    </button>
                  ) : null}
                {errorCode === "RUBRIC_CRITERIA_NOT_FOUND" && (rubricMode === "text" || rubricMode === "file") ? (
                  <button type="button" onClick={swapRubricAndAssignment} disabled={isLoading}
                    className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50">
                    {t("Swap rubric and assignment")}
                  </button>
                ) : null}
              </div>
            ) : null}
            {workspaceView === "compose" && draftRestoreNotice ? (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-800">
                {t(draftRestoreNotice)}
              </div>
            ) : null}

            {needsNewUpload && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <p>{t("We couldn't read the upload. Select the file again or paste its text before grading.")}</p>
                {activeRubricFiles && <button type="button" onClick={() => rubricInputRef.current?.click()} className="mt-2 mr-2 rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold">{t("Rubric")} · {t("Choose File")}</button>}
                {activeAssignmentFiles && <button type="button" onClick={() => assignmentInputRef.current?.click()} className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold">{t("Assignment")} · {t("Choose File")}</button>}
              </div>
            )}
            {canPreviewAsGuest && (previewTextTooLong || (error && errorCode === "TRIAL_INPUT_TOO_LONG")) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <div role="status">
                  {previewLimitAction("rubric", rubricLength)}
                  {previewLimitAction("assignment", assignmentLength)}
                  <p>{t("For a free preview, use up to {limit} characters each for the rubric and the assignment. Shorten the longer input or sign up to keep working with the full draft.", { limit: TRIAL_TEXT_LIMIT.toLocaleString(siteLanguage) })}</p>
                </div>
                <button type="button" onClick={() => openLoginModal(undefined, true)} disabled={isLoading}
                  className="mt-2 min-h-11 rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold">
                  {t("Sign up for 3 free checks")}
                </button>
              </div>
            )}
            {SHOW_ACCOUNT_AND_PRICING && lastFreeResult && lastFreeResult === upgradeId &&
              !hasProAccess && accountPlan === "free" && remainingEvaluations === 0 && creditBalance === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2 text-sm text-slate-700">
                <span>{t("You used {count} free evaluations for this account.", { count: dailyLimitValue ?? FREE_TRIAL_EVALUATIONS })}</span>
                <button type="button" className="min-h-11 font-semibold text-indigo-700 underline underline-offset-2"
                  onClick={() => { setLimitSaveFailed(false); setShowDailyLimitAlert("compare"); }}>
                  {t("Compare Pro and credits")}
                </button>
              </div>
            )}
            <div className={styles.submitRow}>
              <button
                type="submit"
                disabled={previewTextTooLong || needsNewUpload || isLoading || !draftReady || isResumingCheckout || preferencesLoading}
                className={styles.submit}
                aria-busy={isLoading}
              >
                {isLoading && <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />}
                {isLoading ? t(loadingMessage) : !signedInEmail ? trialUsed ? t("Sign up for 3 free checks") : t("Get my free summary") : t("Grade my assignment")}
              </button>
              {signedInEmail ? <button
                type="button"
                onClick={handleStrictSubmit}
                disabled={needsNewUpload || isLoading || !draftReady || isResumingCheckout || preferencesLoading}
                className="min-h-12 shrink-0 rounded-xl border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{t("Strict Mode")}</span>
              </button> : null}
            </div>
            <span role="status" className="sr-only">{isLoading ? t(loadingMessage) : ""}</span>
            </fieldset>
          </form>
        </section>

        {workspaceView === "project" && activeProject ? (
          <AssignmentProjectView key={activeProject.id} project={activeProject} assignments={workspace.data.assignments} busy={workspaceBusy}
            onOpen={item => void openAssignment(item)} onNewVersion={() => startAssignment(activeProject.id)}
            onRename={async name => { await workspace.mutate({ action: "renameProject", id: activeProject.id, name }); }}
            onDelete={async () => { await workspace.mutate({ action: "deleteProject", id: activeProject.id }); startAssignment(); }}
          />
        ) : null}

        {showDailyLimitAlert ? (
          <Modal titleId="daily-limit-title" closeLabel={t("Close daily limit warning")} onClose={() => setShowDailyLimitAlert(false)} alert>
            <GradingRenewalGate key={signedInEmail} compareOnly={showDailyLimitAlert === "compare"} titleId="daily-limit-title" close={() => setShowDailyLimitAlert(false)}>
              <h2 id="daily-limit-title" className="text-lg font-semibold text-slate-900"> {t("Free trial limit reached")} </h2>
              <p className="mt-2 text-sm text-slate-600">
                {SHOW_ACCOUNT_AND_PRICING
                  ? t("You used {count} free evaluations for this account.", { count: dailyLimitValue ?? FREE_TRIAL_EVALUATIONS })
                  : t("You used {count} free evaluations for this device.", { count: dailyLimitValue ?? FREE_TRIAL_EVALUATIONS })}
              </p>
              {SHOW_ACCOUNT_AND_PRICING && (
                <>
                  <p className="mt-1 text-sm text-slate-600">{t("Choose a plan for your next evaluation. You can review the price before paying.")}</p>
                  {limitSaveFailed && (
                    <p role="alert" className="mt-2 text-sm text-amber-800">{t("Your browser could not save these inputs. Keep this page open and open Pricing in a new tab.")}</p>
                  )}
                  <PlanChoices saveAndOpen={openPricingWithDraft} newTab={limitSaveFailed} />
                </>
              )}
              <button type="button" onClick={() => setShowDailyLimitAlert(false)}
                className="mt-3 min-h-11 w-full rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100">
                {t("Close")}
              </button>
            </GradingRenewalGate>
          </Modal>
        ) : null}

        {showStrictModeUpgradeModal ? (
          <Modal titleId="strict-mode-upgrade-title" closeLabel={t("Close Strict Mode upgrade prompt")} onClose={() => setShowStrictModeUpgradeModal(false)}>
            <GradingRenewalGate key={signedInEmail} titleId="strict-mode-upgrade-title" close={() => setShowStrictModeUpgradeModal(false)}>
              <div className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700"> {t("Strict Mode")} </div>
              <h2 id="strict-mode-upgrade-title" className="mt-3 text-lg font-semibold text-slate-900"> {t("Strict Mode is locked")} </h2>
              <p className="mt-2 text-sm text-slate-600"> {t("Strict Mode is available with Pro or purchased top-ups.")} </p>
              <p className="mt-1 text-sm text-slate-600"> {t("Go to pricing to upgrade or buy credits?")} </p>
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowStrictModeUpgradeModal(false)}
                  className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300"
                > {t("Cancel")} </button>
                <button
                  type="button"
                  onClick={goToPricingPage}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
                > {t("Go to Pricing")} </button>
              </div>
            </GradingRenewalGate>
          </Modal>
        ) : null}

        <section hidden={workspaceView !== "compose" || (!comparisonImages.length && !canAccessAdmin)} className="overflow-hidden rounded-2xl border border-slate-200 bg-[linear-gradient(160deg,#ffffff_0%,#f8fafc_58%,#eef2ff_100%)] p-4 shadow-sm md:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">{t("RubriCheck vs Real Gallery")}</h2>
            <div className="flex items-center gap-2">
              {canAccessAdmin ? (
                <button
                  type="button"
                  onClick={openAdminCombineModal}
                  disabled={!gradeResult}
                  className="rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Combine
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setIsComparisonCollapsed((previous) => !previous)}
                aria-expanded={!isComparisonCollapsed}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
              >
                {t(isComparisonCollapsed ? "Expand" : "Collapse")}
              </button>
            </div>
          </div>
          {!isComparisonCollapsed ? (
            comparisonImages.length > 0 ? (
              <div className="relative mt-2 rounded-xl border border-slate-200/80 bg-white/70 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                {canScrollComparisonLeft ? (
                  <button
                    type="button"
                    onClick={() => handleScrollComparisonGallery("left")}
                    className="absolute -left-2.5 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-300 bg-white/95 px-2 py-1 text-xs font-semibold text-slate-700 shadow-sm"
                    aria-label={t("Scroll gallery left")}
                  >
                    {"<"}
                  </button>
                ) : null}
                {canScrollComparisonRight ? (
                  <button
                    type="button"
                    onClick={() => handleScrollComparisonGallery("right")}
                    className="absolute -right-2.5 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-300 bg-white/95 px-2 py-1 text-xs font-semibold text-slate-700 shadow-sm"
                    aria-label={t("Scroll gallery right")}
                  >
                    {">"}
                  </button>
                ) : null}
                <div
                  ref={comparisonGalleryRef}
                  onScroll={updateComparisonGalleryScrollState}
                  className="flex gap-2 overflow-x-auto px-0.5 pb-0.5 pt-0.5 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                  {comparisonImages.map((image) => (
                    <button
                      key={image.src}
                      type="button"
                      onClick={() => setSelectedComparisonImage(image)}
                      className="w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-200 md:w-28 lg:w-32"
                    >
                      <div className="flex h-20 items-center justify-center bg-slate-100 p-1.5 md:h-24">
                        <Image
                          src={image.src}
                          alt={image.name}
                          width={1200}
                          height={800}
                          unoptimized
                          className="max-h-full w-auto rounded-md border border-slate-200 bg-white object-contain"
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-xs text-slate-600">
                Add images to `public/comparison/` to show the gallery.
              </div>
            )
          ) : null}
        </section>

        {showAdminCombineModal ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <button
              type="button"
              aria-label="Close combine image modal"
              onClick={closeAdminCombineModal}
              className="absolute inset-0 bg-slate-950/60"
            />
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="combine-modal-title"
              className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            >
              <h2 id="combine-modal-title" className="text-lg font-semibold text-slate-900">
                Create Combined Image
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                RubriCheck score: {gradeResult ? formatOverallScoreDisplay(gradeResult.overall_range) : "-"} / 100
              </p>
              <form className="mt-4 space-y-4" onSubmit={handleAdminCombineSubmit}>
                <label className="block text-sm font-medium text-slate-700">
                  Real score
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step={0.1}
                    value={adminRealScoreInput}
                    onChange={(event) => setAdminRealScoreInput(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200"
                    placeholder="e.g. 87"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Real image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAdminRealImageFileChange}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
                  />
                  {adminRealScoreImageFile ? (
                    <p className="mt-1 text-xs text-slate-500">{adminRealScoreImageFile.name}</p>
                  ) : null}
                </label>
                {adminCombineError ? <p className="text-sm text-red-600">{adminCombineError}</p> : null}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeAdminCombineModal}
                    disabled={isAdminCombining}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                  > {t("Cancel")} </button>
                  <button
                    type="submit"
                    disabled={isAdminCombining}
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isAdminCombining ? "Creating..." : "Create"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        ) : null}

        {selectedComparisonImage ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <button
              type="button"
              aria-label="Close comparison image preview"
              onClick={() => setSelectedComparisonImage(null)}
              className="absolute inset-0 bg-slate-950/70"
            />
            <div className="relative w-full max-w-6xl rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setSelectedComparisonImage(null)}
                className="absolute right-3 top-3 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
              > {t("Close")} </button>
              <div className="flex max-h-[84vh] items-center justify-center p-2 pt-8">
                <Image
                  src={selectedComparisonImage.src}
                  alt={selectedComparisonImage.name}
                  width={2200}
                  height={1600}
                  unoptimized
                  className="h-auto max-h-[78vh] w-auto rounded-lg object-contain"
                />
              </div>
            </div>
          </div>
        ) : null}

        {trialPreview && (!sampleSelected || signedInEmail) && workspaceView !== "project" ? (
          <GuestSummary result={trialPreview} signedIn={Boolean(signedInEmail)} busy={!resultReady || previewLogin === "loading"}
            recoveryError={signedInEmail ? trialClaimError : previewLogin === "retry" ? "Email verified. Try again to load your account and open your feedback." : ""}
            onUnlock={() => {
              if (signedInEmail) setTrialRestoreAttempt(value => value + 1);
              else if (previewLogin === "retry") void refreshAfterVerification();
              else openLoginModal(t("Sign up to see brief feedback on each criterion. 3 free checks · No card required."));
            }} />
        ) : null}

        {displayedResult && resultOwnerEmail === signedInEmail && workspaceView !== "project" ? (
          <section ref={evaluationCaptureRef} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <div className={workspaceStyles.contextBar}>
              <div className={workspaceStyles.resultContext}>
              <div className={workspaceStyles.contextTitle}>
                <WorkspaceIcon name={activeAssignment?.projectId ? "folder" : "file"} />
                {activeAssignment?.projectId ? <button onClick={() => { const project = workspace.data.projects.find(project => project.id === activeAssignment.projectId); if (project) openProject(project); }}>{workspace.data.projects.find(project => project.id === activeAssignment.projectId)?.name}</button> : <span>{t("Assignment")}</span>}
                {activeAssignment?.projectId && <span> / V{projectVersions(workspace.data.assignments, activeAssignment.projectId).findIndex(item => item.id === activeAssignment.id) + 1}</span>}
              </div>
              <div className={workspaceStyles.contextActions}>
                {activeAssignment && <select aria-label={t("Move assignment to project")} value={activeAssignment.projectId ?? ""} disabled={workspaceBusy} onChange={async event => {
                  const projectId = event.target.value || null;
                  try { await workspace.mutate({ action: "moveAssignment", id: activeAssignment.id, projectId }); setActiveProjectId(projectId); }
                  catch (error) { setWorkspaceNotice(error instanceof Error ? error.message : t("Could not move assignment.")); }
                }}><option value="">{t("No project")}</option>{workspace.data.projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select>}
                {activeAssignment?.projectId && <button className={workspaceStyles.secondaryButton} disabled={workspaceBusy} onClick={() => startAssignment(activeAssignment.projectId)}>{t("New version")}</button>}
              </div>
              </div>
              <ResultLanguageSelect language={displayedResult.language} busy={translation.busy} error={translation.error} onChange={translation.change} unavailable={!displayedResult.evaluation_id} />
            </div>
            <div className="border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  ref={evaluationHeadingRef}
                  tabIndex={-1}
                  className="text-xl font-semibold text-slate-900 focus:outline-none"
                > {t("Evaluation Summary")} </h2>
                {displayedResult.grading_basis === "general" ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{t("General criteria")}</span> : null}
                {resultMode === "strict" ? (
                  <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                    {"\u{1F525}"} {t("Strict Mode")} </span>
                ) : null}
                {displayedResult.hidden_ai_alert ? (
                  <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800"> {t("Hidden AI text detected")} </span>
                ) : null}
                {!sampleSelected && <AssignmentQuizCard evaluationId={displayedResult.evaluation_id} email={signedInEmail} />}
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4 md:p-5">
              <div>
                {displayedResult.hidden_ai_alert ? (
                  <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                    <p className="text-sm font-semibold text-amber-900">
                      {formatHiddenAiAlertSources(displayedResult.hidden_ai_alert.sources)} {t("warning")} </p>
                    <p dir="auto" className="mt-1 text-start text-sm leading-6 text-amber-800">
                      {displayedResult.hidden_ai_alert.message}
                    </p>
                  </div>
                ) : null}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 md:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500"> {t("Estimated Score Range")} </p>
                      <p className="mt-2 text-3xl font-semibold tracking-tight text-indigo-700 md:text-4xl">
                        {formatOverallScoreDisplay(displayedResult.overall_range)}{" "}
                        <span className="text-xl md:text-2xl">/ 100</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleShareResultsImage}
                      disabled={isSharingImage}
                      className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-60 md:text-sm"
                    >
                      {isSharingImage
                        ? t("Sharing...")
                        : shareFeedback === "copied"
                            ? t("Image copied")
                            : shareFeedback === "downloaded"
                            ? t("Downloaded")
                            : t("Share")}
                    </button>
                  </div>
                  {displayedResult.listed_basis && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                    {listedBasisNotice(displayedResult.listed_basis, siteLanguage)}
                  </p>}
                  <p dir="auto" lang={displayedResult.language} className="mt-4 text-start text-sm leading-6 text-slate-700 md:text-[15px]">{displayedResult.summary}</p>
                  {shareFeedback !== "idle" && shareFeedback !== "copied" ? (
                    <p
                      aria-live="polite"
                      className={`mt-2 text-xs leading-5 md:text-sm ${
                        shareFeedback === "failed" ? "text-red-600" : "text-slate-500"
                      }`}
                    >
                      {shareFeedback === "downloaded"
                            ? t("Your browser blocked image clipboard access, so a PNG was downloaded instead.")
                            : t("Could not generate the results image. Please try again.")}
                    </p>
                  ) : null}
                  <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-500 md:text-sm">
                    {t(SCORE_RANGE_NOTICE)}
                  </p>
                  <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-500 md:text-sm">
                    <span dir={displayedResult.listed_basis ? "ltr" : undefined}>{explainScoreCalculation(displayedResult, siteLanguage)}</span>
                  </p>
                  <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-500 md:text-sm">
                    {t(SCORE_COMPARISON_NOTICE)}
                  </p>
                </div>
                {!sampleSelected && activeAssignment?.projectId && (
                  <VersionComparison key={activeAssignment.id + activeAssignment.projectId}
                    versions={projectVersions(workspace.data.assignments, activeAssignment.projectId)} currentId={activeAssignment.id} />
                )}
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 ref={improvementsHeading} tabIndex={-1} className="scroll-mt-24 text-sm font-semibold text-slate-900">{t("Top Improvements")}</h3>
                  {canEditClaim && (
                    <button type="button" disabled={workspaceBusy || isResumingCheckout} onClick={editClaimedDraft}
                      className="min-h-11 text-end text-sm font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-900 disabled:opacity-50">
                      {t(assignmentMode === "text" ? "Edit draft" : "Change file")}
                    </button>
                  )}
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {getVisibleTopImprovements(displayedResult).map((item, index) => (
                    <li key={`${index}-${item}`} dir="auto" lang={displayedResult.language} className="text-start">{item}</li>
                  ))}
                  {!displayedResult.evaluation_id && Array.from({ length: getLockedTopImprovementsCount(displayedResult) }).map((_, index) => (
                    <li key={`locked-improvement-${index}`} className="list-none pl-0">
                      <div className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2">
                        <p aria-hidden="true" className="select-none text-slate-400 blur-[4px]"> {t("Unlock another prioritized improvement with Pro or purchased credits.")} </p>
                      </div>
                    </li>
                  ))}
                </ul>
                {SHOW_PRO_FEATURES && signedInEmail && !sampleSelected && displayedResult.evaluation_id && canAccessDetailedFeedback(displayedResult.access_tier) ? (
                  <RevisionReportDownload key={displayedResult.evaluation_id} evaluationId={displayedResult.evaluation_id} />
                ) : showResultOffer ? (
                  <>
                    {firstMobileBrief && (
                      <article className="mt-4 border-t border-slate-200 pt-4 md:hidden">
                        <MobileCriterionBrief item={firstMobileBrief} result={displayedResult} />
                      </article>
                    )}
                    <PlanFitNote evaluationId={displayedResult.evaluation_id} currentDraft={Boolean(canEditClaim)} newTab={draftSaveFailed} />
                  </>
                ) : getLockedTopImprovementsCount(displayedResult) > 0 && !displayedResult.evaluation_id ? (
                  <p className="mt-2 text-xs font-medium text-indigo-700">{t(LOCKED_TOP_IMPROVEMENTS_NOTICE)}</p>
                ) : null}
              </div>
            </div>

            {SHOW_PRO_FEATURES && !hasProAccess && accountPlan !== "pro" && !showResultOffer ? (
              <div className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 md:p-5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  {!signedInEmail ? (
                    <button
                      type="button"
                      onClick={() => openLoginModal()}
                      className="inline-flex w-full items-center justify-center rounded-lg border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:w-auto"
                    > {t("Log in")} </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={goToPricingPage}
                    className="inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:w-auto"
                  > {t("Upgrade to Pro")} </button>
                </div>
                <p className="mt-2 text-xs leading-5 text-indigo-900/80 md:text-sm">
                  {displayedResult.access_tier === "topup"
                    ? t("Pro adds rewrite suggestions to future evaluations. This report stays the same.")
                    : signedInEmail
                    ? t("You're logged in on this device. Upgrade to Pro to unlock rewrite suggestions.")
                    : entitlementStatus === "needs_restore"
                      ? t("Already subscribed? Log in with email verification, or upgrade to Pro.")
                      : t("Pro unlocks rewrite suggestions focused on improving your score.")}
                </p>
                {proRestoreNotice ? (
                  <p className="mt-2 text-xs font-medium text-emerald-700 md:text-sm">{proRestoreNotice}</p>
                ) : null}
              </div>
            ) : null}

            {displayedResult.score_adjustments?.length ? (
              <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label={t("Rubric point adjustments")}>
                <h3 className="font-semibold text-slate-900">{t("Rubric point adjustments")}</h3>
                <ul className="mt-3 space-y-3 text-sm">
                  {displayedResult.score_adjustments.map((adjustment, index) => (
                    <li key={`${index}-${adjustment.name}`}>
                      <p className="flex justify-between gap-4 font-medium"><span>{adjustment.name}</span><span className="shrink-0">{adjustment.points === 0 ? "0" : `${adjustment.kind === "deduction" ? "−" : "+"}${adjustment.points}`}</span></p>
                      <p className="mt-1 text-slate-600">{adjustment.rationale}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="mt-6 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="min-w-full table-fixed divide-y divide-slate-200 text-left text-sm">
                <colgroup>
                  <col className="w-[25%]" />
                  <col className="w-[9%]" />
                  <col className="w-[14%]" />
                  <col className="w-[52%]" />
                </colgroup>
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t("Criteria")}</th>
                    <th className="px-4 py-3 font-semibold">{t("Max")}</th>
                    <th className="px-4 py-3 font-semibold">{t("Estimated")}</th>
                    <th className="px-4 py-3 font-semibold">{t("Feedback")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                  {displayedResult.criteria.map((item, index) => {
                    const criteriaKey = `criteria-${index}-${displayedResult.grading_basis === "general" ? t(item.name) : item.name}`;
                    const isRewriteOpen = Boolean(expandedRewriteSections[criteriaKey]);
                    const rationaleText = getCriterionPrimaryFeedbackText(item);
                    const evidenceList = item.evidence ?? [];
                    const resultAccessTier = displayedResult.access_tier;
                    const canShowDetailedBreakdown = SHOW_PRO_FEATURES && canAccessDetailedFeedback(resultAccessTier);
                    const canShowRewriteSuggestions = SHOW_PRO_FEATURES && canAccessRewriteSuggestions(resultAccessTier);
                    const rewriteSuggestions =
                      canShowRewriteSuggestions && Array.isArray(item.example_revisions)
                        ? item.example_revisions
                            .map((revision) => revision.trim())
                            .filter((revision) => revision.length > 0)
                            .slice(0, 2)
                        : [];
                    const isDetailedBreakdownLocked = item.detailed_breakdown_locked === true;
                    const detailedBreakdownBullets =
                      canShowDetailedBreakdown && item.detailed_breakdown
                        ? splitDetailedBreakdownBullets(item.detailed_breakdown)
                        : [];
                    const showDetailedBreakdownLockNotice =
                      SHOW_PRO_FEATURES &&
                      !canShowDetailedBreakdown &&
                      isDetailedBreakdownLocked;

                    return (
                      <tr key={criteriaKey}>
                        <td dir="auto" className="whitespace-normal break-words px-4 py-3 text-start align-top font-medium">{displayedResult.grading_basis === "general" ? t(item.name) : item.name}</td>
                        <td className="px-4 py-3 align-top">{item.max_score}</td>
                        <td className="px-4 py-3 align-top">
                          <span className="inline-flex rounded-full bg-indigo-100 px-2 py-0.5 text-sm font-medium text-indigo-700">
                            {formatEstimatedRangeDisplay(item.estimated_range, "-")}
                          </span>
                        </td>
                        <td className="whitespace-normal break-words px-4 py-3 align-top">
                          <p dir="auto" lang={displayedResult.language} className="text-start">{rationaleText}</p>
                          {detailedBreakdownBullets.length > 0 ? (
                            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                              {detailedBreakdownBullets.map((bullet, bulletIndex) => (
                                <li key={`${criteriaKey}-detail-${bulletIndex}`} dir="auto" lang={displayedResult.language} className="text-start">{bullet}</li>
                              ))}
                            </ul>
                          ) : null}
                          {showDetailedBreakdownLockNotice ? criterionPlans ?? (
                            <div className="mt-2 space-y-2">
                              <div className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2">
                                <p aria-hidden="true" className="select-none text-xs text-slate-400 blur-[4px]"> {t("Detailed criterion feedback is hidden on Free. Unlock the full explanation and supporting notes.")} </p>
                              </div>
                              <p className="text-xs font-medium text-indigo-700">{t(LOCKED_DETAILED_FEEDBACK_NOTICE)}</p>
                            </div>
                          ) : null}
                          {canShowDetailedBreakdown && evidenceList.length > 0 ? (
                            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
                              {evidenceList.map((snippet, snippetIndex) => (
                                <li key={`${criteriaKey}-evidence-${snippetIndex}`} dir="auto" className="text-start">{snippet}</li>
                              ))}
                            </ul>
                          ) : null}
                          {SHOW_PRO_FEATURES && !(showDetailedBreakdownLockNotice && criterionPlans) ? (
                            <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/80">
                              <button
                                type="button"
                                onClick={() => toggleRewriteSection(criteriaKey)}
                                className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-100/70"
                              >
                                <span className="inline-flex items-center gap-2">
                                  <span>{t("Rewrite suggestions")}</span>
                                  <ProBadge className="shrink-0" />
                                </span>
                                <span className="text-xs font-medium text-slate-500">
                                  {t(isRewriteOpen ? "Hide" : "Show")}
                                </span>
                              </button>
                              {isRewriteOpen ? (
                                <div className="border-t border-slate-200 px-3 py-3">
                                  {canShowRewriteSuggestions ? (
                                    rewriteSuggestions.length > 0 ? (
                                      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                                        {rewriteSuggestions.map((suggestion, suggestionIndex) => (
                                          <li key={`${criteriaKey}-rewrite-${suggestionIndex}`} dir="auto" lang={displayedResult.language} className="text-start">{suggestion}</li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="text-sm text-slate-600"> {t("Rewrite suggestions are not available for this criterion yet. Run Evaluate again to refresh this section.")} </p>
                                    )
                                  ) : (
                                    <>
                                      <p className="text-sm text-slate-600">
                                        {hasProAccess
                                          ? t("Rewrite suggestions were not generated for this evaluation. Run Evaluate again with Pro active to refresh this section.")
                                          : t("Rewrite suggestions are a Pro feature to help you earn a better score. Log in or upgrade to unlock.")}
                                      </p>
                                      {!hasProAccess ? (
                                        <div className="mt-3 flex flex-wrap gap-2">
                                          {!signedInEmail ? (
                                            <button
                                              type="button"
                                              onClick={() => openLoginModal()}
                                              className="inline-flex rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                                            > {t("Log in")} </button>
                                          ) : null}
                                          <button
                                            type="button"
                                            onClick={goToPricingPage}
                                            className="inline-flex rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                                          > {t("Upgrade to Pro")} </button>
                                        </div>
                                      ) : null}
                                    </>
                                  )}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3 md:hidden">
              {displayedResult.criteria.map((item, index) => {
                if (index === 0 && firstMobileBrief) return null;
                const criteriaKey = `criteria-${index}-${displayedResult.grading_basis === "general" ? t(item.name) : item.name}`;
                const isRewriteOpen = Boolean(expandedRewriteSections[criteriaKey]);
                const evidenceList = item.evidence ?? [];
                const resultAccessTier = displayedResult.access_tier;
                const canShowDetailedBreakdown = SHOW_PRO_FEATURES && canAccessDetailedFeedback(resultAccessTier);
                const canShowRewriteSuggestions = SHOW_PRO_FEATURES && canAccessRewriteSuggestions(resultAccessTier);
                const rewriteSuggestions =
                  canShowRewriteSuggestions && Array.isArray(item.example_revisions)
                    ? item.example_revisions
                        .map((revision) => revision.trim())
                        .filter((revision) => revision.length > 0)
                        .slice(0, 2)
                    : [];
                const isDetailedBreakdownLocked = item.detailed_breakdown_locked === true;
                const detailedBreakdownBullets =
                  canShowDetailedBreakdown && item.detailed_breakdown
                    ? splitDetailedBreakdownBullets(item.detailed_breakdown)
                    : [];
                const showDetailedBreakdownLockNotice =
                  SHOW_PRO_FEATURES &&
                  !canShowDetailedBreakdown &&
                  isDetailedBreakdownLocked;

                return (
                  <article
                    key={`${displayedResult.grading_basis === "general" ? t(item.name) : item.name}-mobile-${index}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <MobileCriterionBrief item={item} result={displayedResult} />
                    {detailedBreakdownBullets.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">
                        {detailedBreakdownBullets.map((bullet, bulletIndex) => (
                          <li key={`${criteriaKey}-mobile-detail-${bulletIndex}`} dir="auto" lang={displayedResult.language} className="text-start">{bullet}</li>
                        ))}
                      </ul>
                    ) : null}
                    {showDetailedBreakdownLockNotice ? criterionPlans ?? (
                      <div className="mt-2 space-y-2">
                        <div className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2">
                          <p aria-hidden="true" className="select-none text-xs text-slate-400 blur-[4px]"> {t("Detailed criterion feedback is hidden on Free. Unlock the full explanation and supporting notes.")} </p>
                        </div>
                        <p className="text-xs font-medium text-indigo-700">{t(LOCKED_DETAILED_FEEDBACK_NOTICE)}</p>
                      </div>
                    ) : null}
                    {canShowDetailedBreakdown && evidenceList.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600">
                        {evidenceList.map((snippet, snippetIndex) => (
                          <li key={`${criteriaKey}-mobile-evidence-${snippetIndex}`} dir="auto" className="text-start">{snippet}</li>
                        ))}
                      </ul>
                    ) : null}

                    {SHOW_PRO_FEATURES && !(showDetailedBreakdownLockNotice && criterionPlans) ? (
                      <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-white/80">
                        <button
                          type="button"
                          onClick={() => toggleRewriteSection(criteriaKey)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-100/70"
                        >
                          <span className="inline-flex items-center gap-2">
                            <span>{t("Rewrite suggestions")}</span>
                            <ProBadge className="shrink-0" />
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {t(isRewriteOpen ? "Hide" : "Show")}
                          </span>
                        </button>
                        {isRewriteOpen ? (
                          <div className="border-t border-slate-200 px-3 py-3">
                            {canShowRewriteSuggestions ? (
                              rewriteSuggestions.length > 0 ? (
                                <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                                  {rewriteSuggestions.map((suggestion, suggestionIndex) => (
                                    <li key={`${criteriaKey}-mobile-rewrite-${suggestionIndex}`} dir="auto" lang={displayedResult.language} className="text-start">{suggestion}</li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-sm text-slate-600"> {t("Rewrite suggestions are not available for this criterion yet. Run Evaluate again to refresh this section.")} </p>
                              )
                            ) : (
                              <>
                                <p className="text-sm text-slate-600">
                                  {hasProAccess
                                    ? t("Rewrite suggestions were not generated for this evaluation. Run Evaluate again with Pro active to refresh this section.")
                                    : t("Rewrite suggestions are a Pro feature to help you earn a better score. Log in or upgrade to unlock.")}
                                </p>
                                {!hasProAccess ? (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    {!signedInEmail ? (
                                      <button
                                        type="button"
                                        onClick={() => openLoginModal()}
                                        className="inline-flex rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                                      > {t("Log in")} </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={goToPricingPage}
                                      className="inline-flex rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                                    > {t("Upgrade to Pro")} </button>
                                  </div>
                                ) : null}
                              </>
                            )}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {SHOW_ACCOUNT_AND_PRICING && showLoginModal ? (
          <Modal titleId="main-login-title" closeLabel={t("Close login modal")} onClose={() => setShowLoginModal(false)}>
            <form onSubmit={event => { event.preventDefault(); if (!isStartingRestore && !isVerifyingRestore) void (restoreStep === "code" ? handleVerifyRestorePro() : handleStartRestorePro()); }}>
            <h3 id="main-login-title" className="text-lg font-semibold text-slate-900">
              {trialPreview || trialUsed || signupEntry ? t("Sign up or log in") : t("Log in")}
            </h3>
            <p className="mt-2 text-sm text-slate-600"> {t("We will email you a sign-in code.")} </p>
              <label htmlFor="main-restore-email" className="mt-4 block">
                <span className="text-xs font-semibold text-slate-700">{t("Email")}</span>
                <input
                  id="main-restore-email"
                  autoFocus
                  required
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={restoreEmail}
                  onChange={(event) => {
                    setRestoreEmail(event.target.value);
                    setRestoreError("");
                  }}
                  disabled={isStartingRestore || isVerifyingRestore}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100"
                />
              </label>
              {restoreStep === "code" ? (
                <label htmlFor="main-restore-code" className="mt-3 block">
                  <span className="text-xs font-semibold text-slate-700">{t("Verification code")}</span>
                  <input
                    id="main-restore-code"
                    autoFocus
                    autoComplete="one-time-code"
                    required
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder="123456"
                    value={restoreCode}
                    onChange={(event) => {
                      setRestoreCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                      setRestoreError("");
                    }}
                    disabled={isStartingRestore || isVerifyingRestore}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-[0.2em] text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100"
                  />
                </label>
              ) : null}
              {restoreInfo ? (
                <p role="status" className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
                  {t(restoreInfo)}
                </p>
              ) : null}
              {restoreError ? (
                <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {t(restoreError)}
                </p>
              ) : null}
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                {restoreStep === "code" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreStep("email");
                        setRestoreCode("");
                        setRestoreError("");
                        setRestoreInfo("");
                      }}
                      disabled={isStartingRestore || isVerifyingRestore}
                      className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
                    > {t("Back")} </button>
                    <button
                      type="submit"
                      disabled={isStartingRestore || isVerifyingRestore || !restoreCode.trim()}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isVerifyingRestore ? t("Verifying...") : t("Verify & Log in")}
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    disabled={isStartingRestore || isVerifyingRestore || !restoreEmail.trim()}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isStartingRestore ? t("Sending...") : t("Send code")}
                  </button>
                )}
              </div>
            </form>
          </Modal>
        ) : null}

        {!gradeResult && workspaceView === "compose" ? <HomeResources /> : null}

        <SiteFooter workspace onPricing={() => void goToPricingPage()} />
        {showEnvDebugFooter ? (
          <footer className="pt-1 text-center text-[11px] text-slate-500">
            NEXT_PUBLIC_APP_ENV={NEXT_PUBLIC_APP_ENV || "(unset)"} | NODE_ENV={NODE_ENV || "(unset)"} |
            NEXT_PUBLIC_VERCEL_ENV={NEXT_PUBLIC_VERCEL_ENV || "(unset)"} | SHOW_PRO_FEATURES=
            {String(SHOW_PRO_FEATURES)}
          </footer>
        ) : null}
      </div>
    </main>
    </AssignmentSidebar>
  );
}

