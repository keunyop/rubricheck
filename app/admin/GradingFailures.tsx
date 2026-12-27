"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FAILURE_REVIEW_DECISIONS, FAILURE_REVIEW_EVIDENCE, FAILURE_REVIEW_OBSERVATIONS, FAILURE_REVIEW_REASONS, validFailureReview, type FailureReviewInput, type GradingFailureDetail, type GradingFailureMetadata, type GradingFailureMetadataPage } from "../../src/lib/gradingFailureTypes";

const endpoint = "/api/admin/grading-failures";
const buttonClass = "rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
const date = (value: number | null) => value === null ? "Unknown" : new Date(value).toLocaleString();
const stages = { file_parsing: "File extraction", rubric_structuring: "Rubric interpretation", ai_evaluation: "AI grading", finalization: "Result validation", trial_result_storage: "Preview storage" };
async function readMetadataPage(offset: number) {
  const response = await fetch(endpoint + "?offset=" + offset, { cache: "no-store" });
  const data: GradingFailureMetadataPage & { message?: string } = await response.json();
  if (!response.ok) throw new Error(data.message || "Unable to load grading failures.");
  return data;
}

export function GradingFailures() {
  const [items, setItems] = useState<GradingFailureMetadata[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<GradingFailureDetail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [originalControls, setOriginalControls] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [filter, setFilter] = useState("open");
  const [disposition, setDisposition] = useState<FailureReviewInput>({ decision: "closed_without_recovery", reason: "unresolved", evidence: "metadata_only" });
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const retryOffset = useRef(0);

  const applyPage = useCallback((data: GradingFailureMetadataPage, offset: number) => {
    setItems(previous => offset === 0 ? data.items : [...previous, ...data.items.filter(item => !previous.some(old => old.id === item.id))]);
    if (offset === 0) { setDetail(null); setConfirmDelete(null); setOriginalControls(null); setReviewing(null); }
    setNextOffset(data.nextOffset); setLoaded(true);
  }, []);
  const load = useCallback(async (offset = 0) => {
    if (pending.current) return;
    pending.current = true; retryOffset.current = offset; setLoading(true); setError("");
    try {
      applyPage(await readMetadataPage(offset), offset);
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to load grading failures."); }
    finally { pending.current = false; setLoading(false); }
  }, [applyPage]);
  useEffect(() => {
    let active = true;
    pending.current = true;
    void readMetadataPage(0).then(data => { if (active) applyPage(data, 0); })
      .catch(error => { if (active) setError(error instanceof Error ? error.message : "Unable to load grading failures."); })
      .finally(() => { if (active) { pending.current = false; setLoading(false); } });
    return () => { active = false; };
  }, [applyPage]);

  async function open(id: string) {
    if (busy || loading) return;
    if (detail?.id === id) { setDetail(null); return; }
    setBusy(id); setError(""); setDetail(null); setConfirmDelete(null);
    try {
      const response = await fetch(endpoint + "?id=" + id, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to open this record.");
      setDetail(data);
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to open this record."); }
    finally { setBusy(null); }
  }
  async function remove(id: string) {
    if (busy || loading) return;
    setBusy(id); setError("");
    try {
      const response = await fetch(endpoint, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!response.ok) throw new Error("Could not delete the record. Please retry.");
      setConfirmDelete(null); setDetail(null);
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Could not delete the record."); }
    finally { setBusy(null); }
  }
  async function recordReview(id: string) {
    if (busy || loading || !validFailureReview(disposition)) return;
    setBusy(id); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...disposition }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not record the disposition.");
      setNotice("Disposition recorded. Originals were not opened, deleted or extended.");
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Could not record the disposition."); }
    finally { setBusy(null); }
  }
  const visible = items.filter(item => filter === "all" || (filter === "closed" ? item.review !== null : item.review === null));

  return <section aria-labelledby="grading-failures-title" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="grading-failures-title" className="text-lg font-semibold text-slate-900">Grading failures</h2>
        <p className="mt-1 text-sm text-slate-600">Metadata only by default. Records and originals expire after 7 days. Expiry is not recovery. Closing a review does not delete the original or necessarily mean the grade was recovered.</p>
      </div>
      <button type="button" className={buttonClass} disabled={loading || Boolean(busy)} onClick={() => void load()}>Refresh failures</button>
    </div>
    <label className="mt-4 inline-flex items-center gap-2 text-sm">Show reviews <select className={buttonClass} value={filter} onChange={event => setFilter(event.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="all">All</option></select></label>
    {notice && <p role="status" className="mt-3 text-sm text-emerald-800">{notice}</p>}
    {error && <div role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error} <button type="button" className="font-semibold underline" disabled={loading || Boolean(busy)} onClick={() => void load(retryOffset.current)}>Retry loading failures</button></div>}
    {loaded && !loading && !error && !visible.length && (
      <p role="status" className="py-5 text-sm text-slate-500">
        {nextOffset !== null
          ? "No matching reviews on the pages loaded so far. Load older failures to check the remaining pages."
          : items.length === 0
            ? "No retained grading failure records were returned."
            : `No ${filter} reviews among the retained records.`}
      </p>
    )}
    <div className="mt-4 space-y-3">
      {visible.map(item => <article key={item.id} className="min-w-0 rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-slate-900">{item.stage === "unknown" ? "Unknown stage" : stages[item.stage]} <span className="ml-2 break-all font-mono text-xs text-red-700">{item.code}</span></p>
            <p className="mt-1 text-slate-600">{item.review ? item.review.decision === "recovered" ? "Closed — recovery verified" : "Closed without recovery" : "Open"} · {item.mode}</p>
            <p className="mt-1 text-xs text-slate-500">{date(item.createdAt)} · Expires {date(item.expiresAt)}</p>
            <p className="mt-1 break-all font-mono text-xs text-slate-500">Record: {item.id}</p>
            {item.legacyMetadata && <p className="mt-1 text-xs text-slate-500">Legacy manifest projection only; original content has not been opened.</p>}
            {item.captureStatus === "metadata_only" && <p className="mt-1 text-xs text-amber-700">Metadata only — originals were not retained for this attempt.</p>}
            {item.review && <p className="mt-2 text-xs text-slate-600">{item.review.reason.replaceAll("_", " ")} · {item.review.evidence.replaceAll("_", " ")} {item.review.observation && <>· {item.review.observation.replaceAll("_", " ")}</>} · {date(item.review.createdAt)}. This terminal disposition cannot be overwritten.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {!item.review && <button type="button" className={buttonClass} disabled={loading || Boolean(busy)} aria-expanded={reviewing === item.id} onClick={() => { setReviewing(reviewing === item.id ? null : item.id); setDisposition({ decision: "closed_without_recovery", reason: "unresolved", evidence: "metadata_only" }); }}>Review disposition</button>}
            <button type="button" className={buttonClass} disabled={loading || Boolean(busy)} aria-expanded={originalControls === item.id} onClick={() => { setOriginalControls(originalControls === item.id ? null : item.id); setDetail(null); setConfirmDelete(null); }}>Original archive</button>
          </div>
        </div>
        {reviewing === item.id && !item.review && <form className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm" onSubmit={event => { event.preventDefault(); void recordReview(item.id); }}>
          <p>Record only what the available evidence establishes. Metadata alone does not verify recovery, expected validation or a duplicate. Do not copy student data into a review.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0">Disposition <select className={buttonClass + " block w-full max-w-full"} value={disposition.decision} onChange={event => setDisposition({ ...disposition, decision: event.target.value as FailureReviewInput["decision"] })}>{FAILURE_REVIEW_DECISIONS.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
            <label className="min-w-0">Reason <select className={buttonClass + " block w-full max-w-full"} value={disposition.reason} onChange={event => setDisposition({ ...disposition, reason: event.target.value as FailureReviewInput["reason"] })}>{FAILURE_REVIEW_REASONS.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
            <label className="min-w-0">Evidence <select className={buttonClass + " block w-full max-w-full"} value={disposition.evidence} onChange={event => setDisposition({ ...disposition, evidence: event.target.value as FailureReviewInput["evidence"] })}>{FAILURE_REVIEW_EVIDENCE.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
            <label className="min-w-0">Observation <select className={buttonClass + " block w-full max-w-full"} value={disposition.observation ?? ""} onChange={event => setDisposition({ ...disposition, observation: event.target.value ? event.target.value as FailureReviewInput["observation"] : undefined })}><option value="">No specific observation</option>{FAILURE_REVIEW_OBSERVATIONS.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
          </div>
          {!validFailureReview(disposition) && <p role="status" className="text-amber-800">Choose verified evidence appropriate to this disposition and reason.</p>}
          <button type="submit" className={buttonClass} disabled={loading || Boolean(busy) || !validFailureReview(disposition)}>Record terminal disposition</button>
        </form>}
        {originalControls === item.id && <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm">
          <p>These controls access or delete sensitive originals. Opening this panel has not read them.</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={buttonClass} disabled={loading || Boolean(busy)} aria-expanded={detail?.id === item.id} aria-controls={"failure-" + item.id} onClick={() => void open(item.id)}>{busy === item.id ? "Working..." : detail?.id === item.id ? "Close originals" : "Inspect originals"}</button><button type="button" className={buttonClass + " text-red-700"} disabled={loading || Boolean(busy)} onClick={() => setConfirmDelete(item.id)}>Delete record</button></div>
        </div>}
        {confirmDelete === item.id && <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <p>Permanently delete this record and its originals?</p>
          <button type="button" className={buttonClass} disabled={Boolean(busy)} onClick={() => void remove(item.id)}>Delete permanently</button>
          <button type="button" className={buttonClass} disabled={Boolean(busy)} onClick={() => setConfirmDelete(null)}>Cancel</button>
        </div>}
        {detail?.id === item.id && <div id={"failure-" + item.id} className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          {detail.captureNote && <p className="text-sm text-amber-800">{detail.captureNote}</p>}
          <p className="break-all text-xs text-slate-500">Models: {detail.structureModel ?? "unknown"} / {detail.evaluationModel ?? "unknown"} · Source: {detail.inputs.rubricSource} · Revision: {detail.deployment ?? "local / unknown"}</p>
          <a href={`${endpoint}?id=${item.id}&download=1`} className="inline-block text-sm font-semibold text-indigo-700 underline">Download diagnostic JSON</a>
          {([
            ["Original rubric text", detail.inputs.rubricText], ["Original assignment text", detail.inputs.assignmentText],
            ["Assignment instructions", detail.inputs.assignmentInstructions], ["Extracted rubric text", detail.inputs.extractedRubricText],
            ["Extracted assignment text", detail.inputs.extractedAssignmentText],
          ] as const).map(([label, text]) => text !== null && text !== "" ? <div key={label}>
            <h3 className="text-sm font-semibold text-slate-800">{label}</h3>
            <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{text}</pre>
          </div> : null)}
          {detail.files.length > 0 && <div><h3 className="text-sm font-semibold text-slate-800">Original files</h3><ul className="mt-2 space-y-2 text-sm">
            {detail.files.map((file, index) => <li key={index} className="break-all">{file.field}: {file.name} ({file.size.toLocaleString()} bytes) {detail.captureStatus === "complete" && <a className="ml-2 font-semibold text-indigo-700 underline" href={`${endpoint}?id=${item.id}&file=${index}`}>Download original</a>}</li>)}
          </ul></div>}
        </div>}
      </article>)}
    </div>
    {loading && <p role="status" className="py-5 text-center text-sm text-slate-500">Loading grading failures...</p>}
    {nextOffset !== null && <div className="mt-4 text-center"><button type="button" className={buttonClass} disabled={loading || Boolean(busy)} onClick={() => void load(nextOffset)}>Load older failures</button></div>}
  </section>;
}
