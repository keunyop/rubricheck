"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccountSummary } from "./AccountSummaryProvider";
import { useLanguage } from "./LanguageProvider";

export function useRenewalDue() {
  const { signedInEmail, accountPlan, checkRenewal, refreshAccountSummary } = useAccountSummary();
  const [confirmedFor, setConfirmedFor] = useState("");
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
        const status = response.ok ? (await response.json()).status : null;
        if (!mounted || signal.aborted) return;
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
    reportBlockedCheckout: () => setCheckoutBlockedFor(signedInEmail),
  };
}

export function RenewalNotice() {
  const { t, href } = useLanguage();
  return (
    <div role="status" className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="min-w-0 flex-auto sm:basis-72">{t("Your Pro renewal failed. Review the unpaid invoice to keep your subscription.")}</p>
      <Link href={href("/billing/manage")} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800">
        {t("Review invoice")} <span aria-hidden="true" className="mx-1">↗</span>
        <span className="sr-only"> ({t("opens in a new tab")})</span>
      </Link>
    </div>
  );
}

export function WorkspaceRenewalNotice() {
  return useRenewalDue().renewalDue ? <RenewalNotice /> : null;
}
