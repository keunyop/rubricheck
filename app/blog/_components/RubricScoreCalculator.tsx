"use client";

import { useRef, useState } from "react";
import { rubricScore, type ScoreField, type ScoreMode, type ScoreRow } from "../../../src/lib/rubricScore";
import styles from "./rubricScore.module.css";

const sample = [
  { id: 1, name: "Argument", earned: "3", possible: "4", weight: "20" },
  { id: 2, name: "Evidence", earned: "3", possible: "5", weight: "50" },
  { id: 3, name: "Clarity", earned: "4", possible: "4", weight: "30" },
];
const labels = { earned: "Earned", possible: "Out of", weight: "Weight %" };
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function RubricScoreCalculator() {
  const [mode, setMode] = useState<ScoreMode>("weighted");
  const [rows, setRows] = useState(sample);
  const [edited, setEdited] = useState(false);
  const nextId = useRef(4);
  const result = rubricScore(rows, mode);
  const fields: ScoreField[] = mode === "weighted" ? ["earned", "possible", "weight"] : ["earned", "possible"];
  const biggest = "gaps" in result ? result.gaps.indexOf(Math.max(...result.gaps)) : -1;

  function change(id: number, field: keyof ScoreRow, value: string) {
    setRows(rows.map(row => row.id === id ? { ...row, [field]: value } : row));
    setEdited(true);
  }

  function focusName(id: number) {
    requestAnimationFrame(() => document.getElementById("criterion-" + id)?.focus());
  }

  function addRow() {
    const id = nextId.current++;
    setRows([...rows, { id, name: "", earned: "", possible: "", weight: "" }]);
    setEdited(true);
    focusName(id);
  }

  function removeRow(index: number) {
    const remaining = rows.filter((_, i) => i !== index);
    setRows(remaining);
    setEdited(true);
    focusName(remaining[Math.min(index, remaining.length - 1)].id);
  }

  return <div className={styles.tool} id="score-calculator">
    <div className={styles.options} role="group" aria-label="Scoring method">
      {(["points", "weighted"] as const).map(method =>
        <button key={method} type="button" aria-pressed={method === mode} onClick={() => setMode(method)}>
          {method === "points" ? "Total points" : "Weighted"}
        </button>)}
    </div>
    <div className={styles.summary} role="status" aria-live="polite" aria-atomic="true" id="score-result">
      {"error" in result ? <span className={styles.issue}>{result.error}</span> : <>
        <div>
          <span>{edited ? "Your score" : "Example score"}</span>
          <strong>{number.format(result.percent)}%</strong>
        </div>
        <div className={styles.detail}>
          {mode === "points" ? <div>{number.format(result.earned)} of {number.format(result.possible)} points</div> : <div>Weighted total out of 100</div>}
          {result.gaps[biggest] > 0 ? <div>Most room to improve in <b>{rows[biggest].name.trim() || "row " + (biggest + 1)}</b>
            {" "}({number.format(result.gaps[biggest])} percentage points).</div> : <div>Full marks on all scored criteria.</div>}
        </div>
      </>}
    </div>
    <div className={styles.hint}>{mode === "points"
      ? "Use the points printed on each row. Any separate weights are ignored."
      : "Enter each weight as a percent. The weights must total 100%."}</div>
    <div className={styles.rows}>
      {rows.map((row, index) => <div className={styles.row} key={row.id} role="group" aria-label={"Criterion " + (index + 1)}>
        <label className={styles.name}><span>Criterion</span>
          <input id={"criterion-" + row.id} value={row.name} placeholder={"Row " + (index + 1)}
            autoComplete="off" maxLength={60} onChange={event => change(row.id, "name", event.target.value)} />
        </label>
        <div className={styles.scores}>
          {fields.map(field => {
            const invalid = "error" in result && result.index === index && result.field === field;
            return <label key={field}><span>{labels[field]}</span>
              <input inputMode="decimal" autoComplete="off" value={row[field]} aria-invalid={invalid}
                aria-describedby={invalid ? "score-result" : undefined}
                onFocus={event => event.target.select()} onChange={event => change(row.id, field, event.target.value)} />
            </label>;
          })}
        </div>
        <button type="button" className={styles.remove} aria-label={"Remove criterion " + (index + 1)}
          disabled={rows.length === 1} onClick={() => removeRow(index)}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />
          </svg>
        </button>
      </div>)}
    </div>
    <div className={styles.tools}>
      <button type="button" onClick={addRow}>+ Add criterion</button>
      <button type="button" onClick={() => { setRows(sample); setMode("weighted"); setEdited(false); }}>Reset example</button>
    </div>
    <div className={styles.hint}>Use up to two decimal places. Scores stay on this page and clear when you reload.</div>
  </div>;
}
