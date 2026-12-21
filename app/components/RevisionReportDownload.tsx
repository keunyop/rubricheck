"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "./LanguageProvider";

export function RevisionReportDownload({ evaluationId }: { evaluationId: string }) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function download() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("loading");
    try {
      const response = await fetch(`/api/workspace/assignments/${encodeURIComponent(evaluationId)}/report`, {
        cache: "no-store", signal: controller.signal,
      });
      if (!response.ok || !response.headers.get("content-type")?.includes("wordprocessingml.document")) {
        throw new Error("REPORT_UNAVAILABLE");
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "RubriCheck-revision.docx";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setStatus("idle");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      request.current = null;
    }
  }

  return <div className="mt-4 border-t border-slate-200 pt-3">
    <button type="button" className="min-h-11 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
      onClick={download} disabled={status === "loading"}>
      {status === "loading" ? t("Loading...") : t("Download revision report (.docx)")}
    </button>
    <p className="mt-2 text-xs leading-5 text-slate-600">{t("Uses the original feedback language. No extra credit required.")}</p>
    {status === "error" && <p className="mt-2 text-sm text-red-700" role="alert">{t("Could not download the report. Try again.")}</p>}
  </div>;
}
