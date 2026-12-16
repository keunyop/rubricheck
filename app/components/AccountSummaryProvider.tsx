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

type AccountSummaryResponse = {
  signedIn?: boolean;
  email?: string | null;
  plan?: AccountPlan;
  remainingEvaluations?: number | null;
  creditsBalance?: number | null;
};

type AccountSummaryState = {
  signedInEmail: string;
  accountPlan: AccountPlan;
  remainingEvaluations: number | null;
  creditBalance: number | null;
  hasLoadedAccountSummary: boolean;
  refreshAccountSummary: () => Promise<void>;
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
    setRemainingEvaluations(null);
    setCreditBalance(null);
    setHasLoadedAccountSummary(true);
  }, []);

  const refreshAccountSummary = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const response = await fetch("/api/account/summary", {
        method: "GET",
        cache: "no-store",
      });
      const data: AccountSummaryResponse = await response.json().catch(() => ({}));
      if (version !== requestVersion.current) return;
      const email = typeof data.email === "string" ? data.email.trim() : "";
      const remaining = normalizeCount(data.remainingEvaluations);
      const balance = normalizeCount(data.creditsBalance);

      if (response.ok && data.signedIn && email) {
        setSignedInEmail(email);
        setAccountPlan(data.plan === "pro" || data.plan === "topup" ? data.plan : "free");
        setRemainingEvaluations(remaining);
        setCreditBalance(balance);
        setHasLoadedAccountSummary(true);
        return;
      }

      applySignedOutSummary();
    } catch {
      if (version === requestVersion.current) applySignedOutSummary();
    }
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
