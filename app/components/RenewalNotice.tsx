"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAccountSummary } from "./AccountSummaryProvider";
import { useLanguage } from "./LanguageProvider";
import { analyticsAllowed } from "../../src/lib/growthClient";

type RenewalStatus = {
  status?: string;
  renewalReceipt?: string | null;
  renewalAction?: "funds" | "replace" | "authenticate" | "review" | null;
};

// Mounted, off-screen notices and background tabs are not impressions.
export function useNoticeVisibility(receipt?: string | null, blocked = false) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = node.current;
    if (!target || !receipt || typeof IntersectionObserver === "undefined") return;
    let sent = false;
    let visible = false;
    function report() {
      if (!visible || document.hidden || sent || !receipt || !analyticsAllowed()) return;
      sent = true;
      void fetch("/api/billing/notice", {
        method: "POST", keepalive: true,
        headers: { "x-renewal-receipt": receipt, "x-grading-block": blocked ? "1" : "0" },
      }).catch(() => undefined);
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5);
      report();
    }, { threshold: 0.5 });
    observer.observe(target);
    document.addEventListener("visibilitychange", report);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", report);
    };
  }, [receipt, blocked]);
  return node;
}

export function RenewalGuidance({ action }: { action: RenewalStatus["renewalAction"] }) {
  const { t } = useLanguage();
  if (action === "funds") return t("There were insufficient funds. Check your balance or use another payment method for this invoice.");
  if (action === "replace") return t("Use a different payment method for this invoice. The current one cannot be retried.");
  if (action === "authenticate") return t("Open the invoice and complete the verification requested by your bank.");
  if (action === "review") return t("Your renewal was declined. Try another payment method or contact your payment provider.");
  return t("Your Pro payment is overdue. Check your invoice and payment method in Stripe before starting another subscription.");
}

export function GradingRenewalGate({ children, titleId, close, compareOnly = false }: {
  children: ReactNode; titleId: string; close: () => void; compareOnly?: boolean;
}) {
  const { t, href } = useLanguage();
  const { signedInEmail, refreshAccountSummary } = useAccountSummary();
  const [result, setResult] = useState<RenewalStatus | null>(null);
  const [retry, setRetry] = useState(0);
  const notice = useNoticeVisibility(result?.renewalReceipt, true);
  useEffect(() => {
    if (!signedInEmail || compareOnly) return;
    let current: AbortController | undefined;
    async function check() {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      try {
        const response = await fetch("/api/billing/status", {
          cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        });
        if (!response.ok) throw new Error("BILLING_UNAVAILABLE");
        const data: RenewalStatus = await response.json();
        if (controller.signal.aborted) return;
        if (data.status === "active" || data.status === "canceling" || data.status === "lifetime") {
          await refreshAccountSummary();
        }
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setResult(previous => previous ?? {});
      }
    }
    const onReturn = () => { if (!document.hidden) void check(); };
    void check();
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      current?.abort();
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [signedInEmail, refreshAccountSummary, retry, compareOnly]);
  if (!signedInEmail || compareOnly) return children;
  if (!result) return <p id={titleId} role="status">{t("Checking subscription status…")}</p>;
  if (result.status === "active" || result.status === "canceling" || result.status === "lifetime") {
    return <>
      <h2 id={titleId} className="text-lg font-semibold text-slate-900">{t("Pro is active. You can try grading again.")}</h2>
      <button type="button" className="mt-4 min-h-11 w-full rounded-lg bg-indigo-700 px-4 text-white" onClick={close}>{t("Close")}</button>
    </>;
  }
  if (result.status !== "past_due") return children;
  return <>
    <div ref={notice}>
      <h2 id={titleId} className="text-lg font-semibold text-slate-900">{t("Restore Pro to continue grading")}</h2>
      <p className="mt-2 text-sm text-slate-700"><RenewalGuidance action={result.renewalAction} /></p>
      <p className="mt-2 text-sm text-slate-600">{t("Keep this tab open for your draft. Return here after paying to check your access.")}</p>
      {result.renewalAction && <form action="/api/billing/status" method="post" target="_blank" rel="noopener">
        <input type="hidden" name="email" value={signedInEmail} />
        <button type="submit" className="mt-4 min-h-11 w-full rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800">
          {t("Open invoice in Stripe")} ↗<span className="sr-only"> ({t("opens in a new tab")})</span>
        </button>
      </form>}
    </div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-sm font-semibold text-indigo-700">
      <Link className="inline-flex min-h-11 items-center underline" href={href("/billing/manage")} target="_blank" rel="noopener">{t("Billing and refunds")} ↗</Link>
      <button type="button" className="min-h-11 underline" onClick={() => { setResult(null); setRetry(n => n + 1); }}>{t("Check payment status")}</button>
    </div>
    <Link className="inline-flex min-h-11 items-center text-sm text-slate-600 underline" href={href("/pricing?tab=topups")} target="_blank" rel="noopener">{t("Evaluation Top-Ups")} ↗</Link>
  </>;
}

export function useRenewalDue() {
  const { signedInEmail, accountPlan, checkRenewal, refreshAccountSummary } = useAccountSummary();
  const [confirmedFor, setConfirmedFor] = useState("");
  const [receipt, setReceipt] = useState<string | null>(null);
  const [checkoutBlockedFor, setCheckoutBlockedFor] = useState("");
  const blocked = Boolean(signedInEmail && checkoutBlockedFor === signedInEmail);
  const shouldCheck = Boolean(signedInEmail && accountPlan !== "pro" && (checkRenewal || blocked));
  useEffect(() => {
    if (!shouldCheck) return;
    let current: AbortController | undefined;
    let mounted = true;
    async function verify(returning = false) {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      try {
        const response = await fetch("/api/billing/status", { cache: "no-store", signal });
        const data: RenewalStatus = response.ok ? await response.json() : {};
        const status = data.status;
        if (!mounted || signal.aborted) return;
        setReceipt(data.renewalReceipt ?? null);
        setConfirmedFor(status === "past_due" ? signedInEmail : "");
        if (status && status !== "past_due") setCheckoutBlockedFor("");
        if (returning && (status === "active" || status === "canceling" || response.status === 401)) {
          void refreshAccountSummary();
        }
      } catch {
        if (mounted && !signal.aborted) setConfirmedFor("");
      }
    }
    const onVisible = () => { if (!document.hidden) void verify(true); };
    void verify();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted = false;
      current?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedInEmail, shouldCheck, refreshAccountSummary]);
  return {
    renewalDue: shouldCheck && (blocked || confirmedFor === signedInEmail),
    receipt: confirmedFor === signedInEmail ? receipt : null,
    reportBlockedCheckout: () => setCheckoutBlockedFor(signedInEmail),
  };
}

export function RenewalNotice({ receipt }: { receipt?: string | null }) {
  const { t, href } = useLanguage();
  const notice = useNoticeVisibility(receipt);
  return (
    <div ref={notice} role="status" className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="min-w-0 flex-auto sm:basis-72">{t("Your Pro renewal failed. Review the unpaid invoice to keep your subscription.")}</p>
      <Link href={href("/billing/manage")} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800">
        {t("Review invoice")} <span aria-hidden="true" className="mx-1">↗</span>
        <span className="sr-only"> ({t("opens in a new tab")})</span>
      </Link>
    </div>
  );
}

export function WorkspaceRenewalNotice() {
  const { renewalDue, receipt } = useRenewalDue();
  return renewalDue ? <RenewalNotice receipt={receipt} /> : null;
}
