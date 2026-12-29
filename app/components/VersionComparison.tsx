"use client";

import { useEffect, useState } from "react";
import type { AssignmentHistoryItem } from "../../src/lib/assignmentWorkspaceTypes";
import { compareVersions } from "../../src/lib/versionComparison";
import { listedBasisNotice, SCORE_COMPARISON_NOTICE } from "../../src/lib/scorePresentation";
import { useLanguage } from "./LanguageProvider";

type Version = AssignmentHistoryItem;

function range([low, high]: [number, number]) {
  return low === high ? String(low) : `${low}–${high}`;
}

async function readVersion(id: string, signal: AbortSignal) {
  const response = await fetch("/api/workspace/assignments/" + encodeURIComponent(id), { cache: "no-store", signal });
  if (!response.ok) throw new Error("VERSION_UNAVAILABLE");
  return response.json();
}

function CriteriaComparison({ earlier, later, from, to }: { earlier: Version; later: Version; from: number; to: number }) {
  const { t, siteLanguage } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ReturnType<typeof compareVersions> | "loading" | "failed">("loading");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([readVersion(earlier.id, signal), readVersion(later.id, signal)])
      .then(([a, b]) => {
        if (!signal.aborted) setState(compareVersions(earlier, later, a, b));
      })
      .catch(() => { if (!signal.aborted) setState("failed"); });
    return () => controller.abort();
  }, [earlier, later, attempt]);

  if (state === "loading") return <p role="status">{t("Loading...")}</p>;
  if (state === "failed") return <div role="alert">{t("Could not open this assignment.")}{" "}
    <button type="button" className="min-h-11 font-semibold text-indigo-700 underline" onClick={() => {
      setState("loading");
      setAttempt(value => value + 1);
    }}>{t("Retry")}</button>
  </div>;
  if (!state) return <p role="status" className="text-amber-900">{t("These versions use different criteria or scoring settings. Open each result separately.")}</p>;

  return <>
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <span className="font-semibold">{t("Estimated Score Range")}</span>
      <span className="font-semibold tabular-nums text-indigo-800" dir="ltr">V{from} {range(earlier.overallRange)} → V{to} {range(later.overallRange)} / 100</span>
    </div>
    {state.basis && <p className="text-sm leading-6 text-amber-950">{listedBasisNotice(state.basis, siteLanguage)}</p>}
    <p className="text-xs leading-5 text-slate-600">{t(SCORE_COMPARISON_NOTICE)}</p>
    <div className="divide-y divide-slate-200 border-y border-slate-200">
      {state.rows.map(({ before, current }) => <details key={current.name}>
        <summary className="min-h-11 cursor-pointer py-3 font-medium text-slate-900">
          <span dir="auto" className="[overflow-wrap:anywhere]">{state.general ? t(current.name) : current.name}</span>
          <span dir="ltr" className="ms-3 inline-block tabular-nums text-indigo-800">{range(before.estimated_range)} → {range(current.estimated_range)} / {current.max_score}</span>
        </summary>
        <div className="grid gap-3 pb-4 sm:grid-cols-2">
          {[before, current].map((row, index) => <div key={index} className="min-w-0 border-s-2 border-indigo-200 ps-3">
            <span className="text-xs font-semibold text-indigo-800">V{index ? to : from}</span>
            <p className="mt-1 leading-6 [overflow-wrap:anywhere]" dir="auto">{row.feedback}</p>
          </div>)}
        </div>
      </details>)}
    </div>
  </>;
}

export function VersionComparison({ versions, currentId }: { versions: Version[]; currentId?: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  if (versions.length < 2) return null;
  const active = versions.findIndex(item => item.id === currentId);
  const selected = versions.findIndex(item => item.id === toId);
  const to = selected > 0 ? selected : active >= 0 ? Math.max(1, active) : versions.length - 1;
  const baseline = versions.findIndex(item => item.id === fromId);
  const from = baseline >= 0 && baseline < to ? baseline : to - 1;
  const earlier = versions[from], later = versions[to];

  return <details className="my-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer px-4 py-3 font-semibold text-indigo-800">{t("Compare versions")}</summary>
    {open && <div className="space-y-3 px-4 pb-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[earlier, later].map((choice, side) => <label key={side} className="min-w-0 text-xs font-medium">
          {side ? t("Later version") : t("Earlier version")}
          <select value={choice.id} onChange={event => (side ? setToId : setFromId)(event.target.value)}
            className="mt-1 block min-h-11 w-full truncate rounded-lg border border-slate-300 bg-white px-2 text-sm">
            {versions.map((item, index) => <option key={item.id} value={item.id} disabled={side ? index === 0 : index >= to}>
              V{index + 1} · {item.mode === "strict" ? t("Strict") : t("Standard")} · {item.title}
            </option>)}
          </select>
        </label>)}
      </div>
      <CriteriaComparison key={earlier.id + later.id} earlier={earlier} later={later} from={from + 1} to={to + 1} />
    </div>}
  </details>;
}
