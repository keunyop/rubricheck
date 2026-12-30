"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { AccountFeatureTier } from "../../src/lib/accountFeatureAccess";

type AccountPlan = AccountFeatureTier;
type SummaryOutcome = "signed-in" | "signed-out" | "unavailable" | "superseded";

type AccountSummaryResponse = {
  signedIn?: boolean;
  email?: string | null;
  plan?: AccountPlan;
  checkRenewal?: boolean;
  remainingEvaluations?: number | null;
  creditsBalance?: number | null;
};

type AccountSummaryState = {
  signedInEmail: string;
  accountPlan: AccountPlan;
  checkRenewal: boolean;
  remainingEvaluations: number | null;
  creditBalance: number | null;
  hasLoadedAccountSummary: boolean;
  refreshAccountSummary: (options?: { afterPreviewLogin?: boolean }) => Promise<SummaryOutcome>;
  clearAccountSummary: () => void;
  invalidateAccountSummary: () => void;
};

const AccountSummaryContext = createContext<AccountSummaryState | null>(null);

function normalizeCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : null;
}

export function AccountSummaryProvider({ children }: { children: ReactNode }) {
  const [signedInEmail, setSignedInEmail] = useState("");
  const [accountPlan, setAccountPlan] = useState<AccountPlan>("free");
  const [checkRenewal, setCheckRenewal] = useState(false);
  const [remainingEvaluations, setRemainingEvaluations] = useState<number | null>(null);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [hasLoadedAccountSummary, setHasLoadedAccountSummary] = useState(false);

  const requestVersion = useRef(0);
  const invalidateAccountSummary = useCallback(() => {
    requestVersion.current++;
  }, []);

  const applySignedOutSummary = useCallback(() => {
    setSignedInEmail("");
    setAccountPlan("free");
    setCheckRenewal(false);
    setRemainingEvaluations(null);
    setCreditBalance(null);
    setHasLoadedAccountSummary(true);
  }, []);

  const refreshAccountSummary = useCallback(async ({ afterPreviewLogin = false } = {}): Promise<SummaryOutcome> => {
    const version = ++requestVersion.current;
    // Retry only the read after verification. Never replay OTP or claim a
    // result without an authenticated summary for the current session.
    const attempts = afterPreviewLogin ? 2 : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const response = await fetch("/api/account/summary", {
          method: "GET",
          cache: "no-store",
          signal: afterPreviewLogin ? AbortSignal.timeout(8000) : undefined,
        });
        const data: AccountSummaryResponse = await response.json().catch(() => ({}));
        if (version !== requestVersion.current) return "superseded";
        if (response.status === 401 || response.status === 403 || (response.ok && data?.signedIn === false)) {
          applySignedOutSummary();
          return "signed-out";
        }
        if (!response.ok && response.status < 500) break;
        const email = typeof data?.email === "string" ? data.email.trim() : "";
        if (response.ok && data?.signedIn === true && email) {
          setSignedInEmail(email);
          setAccountPlan(data.plan === "pro" || data.plan === "topup" ? data.plan : "free");
          setCheckRenewal(data.checkRenewal === true && data.plan !== "pro");
          setRemainingEvaluations(normalizeCount(data.remainingEvaluations));
          setCreditBalance(normalizeCount(data.creditsBalance));
          setHasLoadedAccountSummary(true);
          return "signed-in";
        }
      } catch {
        if (version !== requestVersion.current) return "superseded";
      }
    }
    applySignedOutSummary();
    return "unavailable";
  }, [applySignedOutSummary]);

  useEffect(() => {
    // Each setup owns its timer, including Strict Mode's setup/cleanup replay.
    // A persistent "already ran" ref would skip the replacement timer and leave
    // the workspace waiting for account initialization indefinitely.
    const timer = window.setTimeout(() => {
      void refreshAccountSummary();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [refreshAccountSummary]);

  const clearAccountSummary = useCallback(() => {
    invalidateAccountSummary();
    applySignedOutSummary();
  }, [applySignedOutSummary, invalidateAccountSummary]);

  return (
    <AccountSummaryContext.Provider
      value={{
        signedInEmail,
        accountPlan,
        checkRenewal,
        remainingEvaluations,
        creditBalance,
        hasLoadedAccountSummary,
        refreshAccountSummary,
        clearAccountSummary,
        invalidateAccountSummary,
      }}
    >
      {children}
    </AccountSummaryContext.Provider>
  );
}

export function useAccountSummary(): AccountSummaryState {
  const context = useContext(AccountSummaryContext);
  if (!context) {
    throw new Error("useAccountSummary must be used within AccountSummaryProvider");
  }

  return context;
}
