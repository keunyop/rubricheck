"use client";
import { useLanguage } from "../components/LanguageProvider";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Modal } from "../components/Modal";
import { useAccountSummary } from "../components/AccountSummaryProvider";
import { RenewalNotice, useRenewalDue } from "../components/RenewalNotice";
import { AccountStatusPill } from "../components/AccountStatusPill";
import { PlanComparison } from "../components/PlanComparison";
import { SubpageBackHomeLink } from "../components/SubpageBackHomeLink";

import { isKnownAdminEmail } from "../../src/config/admin";
import { CREDIT_PACK_IDS, getCreditPackLabel, getCreditUnitPriceLabel, getCreditPackPriceLabel } from "../../src/config/creditPacks";
import { PRO_CHECKOUT_DISPLAY, isProCheckoutPlanAvailable, type ProCheckoutPlan } from "../../src/config/proCheckout";

type CheckoutResponse = {
  url?: string;
  code?: string;
  message?: string;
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
type PricingTab = "pro" | "topups";
type AuthVerificationPurpose = "login" | "restore";

const EMAIL_AVATAR_CLASS_NAME = "border-indigo-200 bg-indigo-100 text-indigo-700";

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

function PricingAmount({ label }: { label: string }) {
  return <span className="whitespace-nowrap">{label}</span>;
}

// The last pack can be several screens below the notice on mobile.
function focusExpiredNotice(node: HTMLDivElement | null) {
  node?.focus();
}

export function PricingClient() {
  const { t, href } = useLanguage();
  const {
    signedInEmail,
    accountPlan,
    remainingEvaluations,
    creditBalance,
    refreshAccountSummary,
    clearAccountSummary,
  } = useAccountSummary();
  const { renewalDue, receipt, reportBlockedCheckout } = useRenewalDue();
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showBillingMenu, setShowBillingMenu] = useState(false);
  const params = useSearchParams();
  const requestedTab = params.get("tab");
  const [activePricingTab, setActivePricingTab] = useState<PricingTab>(requestedTab === "topups" ? "topups" : "pro");

  const [checkoutPlan, setCheckoutPlan] = useState<ProCheckoutPlan>("monthly");
  const [checkoutError, setCheckoutError] = useState("");
  const [isCreatingCheckout, setIsCreatingCheckout] = useState(false);

  const [creditCheckoutError, setCreditCheckoutError] = useState("");
  const [isCreatingCreditCheckout, setIsCreatingCreditCheckout] = useState(false);

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [restoreStep, setRestoreStep] = useState<RestoreStep>("email");
  const [restoreEmail, setRestoreEmail] = useState("");
  const [restoreCode, setRestoreCode] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const [restoreInfo, setRestoreInfo] = useState("");
  const [isStartingRestore, setIsStartingRestore] = useState(false);
  const [isVerifyingRestore, setIsVerifyingRestore] = useState(false);
  const [loginModalPurpose, setLoginModalPurpose] = useState<AuthVerificationPurpose>("login");

  const selectedCheckoutPlanDisplay = PRO_CHECKOUT_DISPLAY[checkoutPlan];
  const renewalNote = checkoutPlan === "lifetime"
    ? t("Pay once for ongoing Pro access. No recurring charges.")
    : t("Renews automatically until canceled.");
  const [proLogin, setProLogin] = useState(false);
  const reviewRef = useRef<HTMLDivElement>(null);
  const checkoutBusy = useRef(false);
  const [expiredId, setExpiredId] = useState<string>();
  // Bring only the selected result back. The workspace still verifies its
  // owner. Never forward a checkout session or arbitrary query parameters.
  const resultIds = params.getAll("evaluation_id");
  const returnEvaluationId = signedInEmail && !expiredId && resultIds.length === 1 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resultIds[0])
    ? resultIds[0] : undefined;
  function checkoutEvaluationId() { return new URLSearchParams(window.location.search).get("evaluation_id") ?? undefined; }
  function detachExpiredResult() {
    if (checkoutBusy.current || !expiredId || expiredId !== checkoutEvaluationId()) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("evaluation_id");
    window.history.replaceState(null, "", url);
    setExpiredId(undefined);
    setCheckoutError("");
    setCreditCheckoutError("");
  }

  const expiredNotice = expiredId && signedInEmail ? (
    <div role="alert" ref={focusExpiredNotice} tabIndex={-1} className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
      <p>{t("This result can no longer be upgraded. You can still buy a plan or credits for future evaluations.")}</p>
      <button type="button" onClick={detachExpiredResult} className="mt-1 min-h-11 font-semibold text-indigo-800 underline">
        {t("Continue without this result")}
      </button>
    </div>
  ) : null;
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const billingMenuRef = useRef<HTMLDivElement | null>(null);
  const isTopUpsLocked = accountPlan === "pro";
  const selectedPricingTab = isTopUpsLocked ? "pro" : activePricingTab;
  // Only promise the original score when the visitor brought a result.
  const fromResult = !isTopUpsLocked && Boolean(params.get("evaluation_id")) &&
    (requestedTab === "pro" || requestedTab === "topups") && process.env.NEXT_PUBLIC_GROWTH_POSITIONING_ENABLED !== "false";
  const canAccessAdmin = isKnownAdminEmail(signedInEmail);

  function openLoginModal(infoMessage?: string, forPro = false) {
    setProLogin(forPro);
    setShowAccountMenu(false);
    setShowBillingMenu(false);
    setLoginModalPurpose("login");
    setRestoreStep("email");
    setRestoreCode("");
    setRestoreError("");
    setRestoreInfo(infoMessage ?? "");
    setShowLoginModal(true);
  }

  // After verification, review the chosen terms. Only a separate click
  // on the checkout button can create a Stripe session.
  useEffect(() => {
    if (showLoginModal || !proLogin || !signedInEmail || isVerifyingRestore) return;
    if (accountPlan !== "pro") {
      reviewRef.current?.focus({ preventScroll: true });
      reviewRef.current?.scrollIntoView({ block: "center" });
    }
  }, [showLoginModal, proLogin, signedInEmail, isVerifyingRestore, accountPlan]);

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

  async function handleLogout() {
    setShowAccountMenu(false);
    setShowBillingMenu(false);

    try {
      await fetch("/api/account/logout", { method: "POST" });
    } catch {
      // Ignore network/logout failures and reset local session state.
    }

    clearAccountSummary();
    setExpiredId(undefined);
    setShowLoginModal(false);
    setRestoreStep("email");
    setRestoreCode("");
    setRestoreError("");
    setRestoreInfo("");
  }

  async function handleUpgradeToPro() {
    setCheckoutError("");
    if (!isProCheckoutPlanAvailable(checkoutPlan)) return;
    if (!signedInEmail) {
      openLoginModal(undefined, true);
      return;
    }

    if (accountPlan === "pro") {
      setCheckoutError(t("This account is already on Pro. No additional checkout is needed."));
      return;
    }

    if (checkoutBusy.current) return;
    checkoutBusy.current = true;
    setIsCreatingCheckout(true);
    const evaluationId = checkoutEvaluationId();
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ plan: checkoutPlan, evaluationId }),
      });

      const data: CheckoutResponse = await response.json().catch(() => ({}));
      if (response.status === 410 && data.code === "EVALUATION_EXPIRED" && evaluationId) {
        checkoutBusy.current = false;
        setExpiredId(evaluationId);
        return;
      }
      if (!response.ok || !data.url) {
        throw new Error(data.code ?? data.error ?? "CHECKOUT_SESSION_FAILED");
      }

      window.location.assign(data.url);
    } catch (error) {
      checkoutBusy.current = false;
      const code = error instanceof Error ? error.message : "CHECKOUT_SESSION_FAILED";
      if (code === "AUTH_REQUIRED") {
        openLoginModal(undefined, true);
        return;
      }
      if (code === "PRO_RENEWAL_DUE") {
        // Covers a stale or missing account summary. Keep the evaluation in
        // this tab and let the customer review their existing invoice.
        reportBlockedCheckout();
      } else if (code === "ALREADY_PRO_ACTIVE") {
        setCheckoutError(t("This account already has an active Pro subscription."));
      } else {
        setCheckoutError(t("Unable to start checkout right now. Please try again."));
      }
    } finally {
      setIsCreatingCheckout(false);
    }
  }

  async function handleBuyCredits(packId: (typeof CREDIT_PACK_IDS)[number]) {
    setCreditCheckoutError("");
    if (!signedInEmail) {
      openLoginModal(t("Log in before purchasing top-ups."));
      return;
    }

    if (accountPlan === "pro") {
      setCreditCheckoutError(t("Top-up purchases are disabled while this account is on Pro."));
      return;
    }

    if (checkoutBusy.current) return;
    checkoutBusy.current = true;
    setIsCreatingCreditCheckout(true);
    const evaluationId = checkoutEvaluationId();

    try {
      const response = await fetch("/api/checkout/credits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ packId, evaluationId }),
      });

      const data: CheckoutResponse = await response.json().catch(() => ({}));
      if (response.status === 410 && data.code === "EVALUATION_EXPIRED" && evaluationId) {
        checkoutBusy.current = false;
        setExpiredId(evaluationId);
        return;
      }
      if (!response.ok || !data.url) {
        throw new Error(data.code ?? data.error ?? "CREDIT_CHECKOUT_SESSION_FAILED");
      }

      window.location.assign(data.url);
    } catch (error) {
      checkoutBusy.current = false;
      const code = error instanceof Error ? error.message : "CREDIT_CHECKOUT_SESSION_FAILED";
      if (code === "AUTH_REQUIRED") {
        openLoginModal(t("Log in before purchasing top-ups."));
        return;
      }
      setCreditCheckoutError(t("Unable to start credit checkout right now. Please try again."));
    } finally {
      setIsCreatingCreditCheckout(false);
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
        setRestoreInfo(data.message ?? t("Verification code sent. Check your inbox."));
      }
      setRestoreError("");
    } catch (error) {
      const code = error instanceof Error ? error.message : "ENTITLEMENT_RESTORE_START_FAILED";
      if (code === "EMAIL_REQUIRED") {
        setRestoreError(t("Please enter a valid email."));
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
      setRestoreError(t("Unable to start restore right now. Please try again."));
    } finally {
      setIsStartingRestore(false);
    }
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

      if (data.ok === true && data.plan === "pro" && data.status === "active") {
        setRestoreCode("");
        setRestoreStep("email");
        setShowLoginModal(false);
        await refreshAccountSummary();
        return;
      }

      setRestoreCode("");
      setRestoreStep("email");
      setShowLoginModal(false);
      await refreshAccountSummary();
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

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-white px-4 py-8 sm:px-6 md:py-12">
      <div className="mx-auto w-full max-w-4xl space-y-8">
        <section className="bg-white sm:px-8">
          <SubpageBackHomeLink evaluationId={returnEvaluationId} className="mb-3 inline-block text-sm font-medium text-indigo-700 transition hover:text-indigo-600" />
          {renewalDue && <RenewalNotice receipt={receipt} />}
          <div className="border-b border-slate-100 pb-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-medium tracking-tight text-slate-900">{t("Pricing")}</h1>
              </div>
              <div className="inline-flex items-center gap-2">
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
                    onClick={() => openLoginModal()}
                    className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900"
                  > {t("Log in")} </button>
                )}
              </div>
            </div>
          </div>

          <div role="group" aria-label={t("Plan type")} className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              aria-pressed={selectedPricingTab === "pro"}
              onClick={() => setActivePricingTab("pro")}
              className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                selectedPricingTab === "pro"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Pro
              {!isTopUpsLocked && <span className="block text-xs font-normal leading-5">
                <bdi>{selectedCheckoutPlanDisplay.price} {t(selectedCheckoutPlanDisplay.periodLabel)}</bdi>
              </span>}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isTopUpsLocked) {
                  setActivePricingTab("topups");
                }
              }}
              disabled={isTopUpsLocked}
              aria-pressed={selectedPricingTab === "topups"}
              className={`min-h-11 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                selectedPricingTab === "topups"
                  ? "bg-white text-slate-900 shadow-sm"
                  : isTopUpsLocked
                    ? "cursor-not-allowed text-slate-400"
                    : "text-slate-600 hover:text-slate-900"
              }`}
              title={isTopUpsLocked ? t("Evaluation top-ups are unavailable while this account is on Pro.") : undefined}
            >
              {t("Evaluation Top-Ups")}
              {!isTopUpsLocked && <span className="block text-xs font-normal leading-5">
                {t("10 evaluations")} · <bdi>{getCreditPackPriceLabel("10")}</bdi>
              </span>}
            </button>
          </div>

          {selectedPricingTab === "pro" ? (
            <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">{fromResult && !expiredId ? t("Upgrade to Pro") : t("Unlimited evaluations")}</h2>
              {accountPlan === "pro" ? (
                <p className="mt-1 text-sm text-emerald-700">{t("Pro is already active for this account.")}</p>
              ) : fromResult && !expiredId ? (
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {t("Get detailed feedback, rewrite suggestions and a Word report for this draft. Your score stays the same. Pro includes unlimited evaluations.")}
                </p>
              ) : (
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {t("Get detailed feedback on each criterion, rewrite suggestions and an editable Word report. Use Strict Mode on any draft.")}
                </p>
              )}
              <div role="group" aria-label={t("Billing period")} className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 sm:grid-cols-3">
                <button
                  type="button"
                  aria-pressed={checkoutPlan === "monthly"}
                  onClick={() => setCheckoutPlan("monthly")}
                  disabled={isCreatingCheckout || accountPlan === "pro"}
                  className={`min-h-10 rounded-md px-3 py-2 text-sm font-semibold transition ${
                    checkoutPlan === "monthly"
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-transparent text-slate-700 hover:bg-white hover:text-slate-900"
                  }`}
                > {t("Monthly")} </button>
                <button
                  type="button"
                  aria-pressed={checkoutPlan === "annual"}
                  onClick={() => setCheckoutPlan("annual")}
                  disabled={isCreatingCheckout || accountPlan === "pro"}
                  className={`min-h-10 rounded-md px-3 py-2 text-sm font-semibold transition ${
                    checkoutPlan === "annual"
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-transparent text-slate-700 hover:bg-white hover:text-slate-900"
                  }`}
                > {t("Annual")} </button>
                <button
                  type="button"
                  aria-pressed={checkoutPlan === "lifetime"}
                  aria-describedby={!isProCheckoutPlanAvailable("lifetime") ? "lifetime-plan-preview" : undefined}
                  onClick={() => setCheckoutPlan("lifetime")}
                  disabled={isCreatingCheckout || accountPlan === "pro" || !isProCheckoutPlanAvailable("lifetime")}
                  className={`col-span-2 min-h-10 rounded-md px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:text-slate-400 sm:col-span-1 ${checkoutPlan === "lifetime" ? "bg-slate-900 text-white shadow-sm" : "text-slate-700 hover:bg-white"}`}
                > {t("Lifetime")} </button>
              </div>
              {!isProCheckoutPlanAvailable("lifetime") ? (
                <p id="lifetime-plan-preview" className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">
                  <span className="font-semibold">{t("Lifetime")} · {PRO_CHECKOUT_DISPLAY.lifetime.price}</span>
                  <span className="ml-2">{t("One-time payment")} · {t("Coming soon")}</span>
                </p>
              ) : null}
              <div ref={reviewRef} tabIndex={-1} aria-live="polite" className="my-4 rounded-lg px-1 focus-visible:outline-indigo-600">
                <p className="flex flex-wrap items-baseline gap-x-1 gap-y-1 text-4xl font-medium tabular-nums tracking-tight text-slate-900">
                  <PricingAmount label={selectedCheckoutPlanDisplay.price} />
                  <span className="whitespace-nowrap text-sm font-normal text-slate-500">
                    {t(selectedCheckoutPlanDisplay.periodLabel)}
                  </span>
                </p>
                {selectedCheckoutPlanDisplay.saveNote ? (
                  <p className="mt-1 text-sm text-indigo-700">{t(selectedCheckoutPlanDisplay.saveNote)}</p>
                ) : null}
                <p className="mt-2 text-sm text-slate-600">{renewalNote}</p>
              </div>
              {signedInEmail ? (
                <div className="mt-3 break-words text-xs text-slate-500"> {t("Checkout account:")} <span className="font-semibold text-slate-900">{signedInEmail}</span>
                </div>
              ) : null}
              {expiredNotice}
              {checkoutError ? (
                <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {t(checkoutError)}
                </p>
              ) : null}
              {signedInEmail ? (
                renewalDue ? (
                  <Link href={href("/billing/manage")} target="_blank" rel="noopener" className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500">
                    {t("Review invoice")} <span aria-hidden="true" className="mx-1">↗</span>
                  </Link>
                ) : accountPlan === "pro" ? (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700"> {t("Manage subscription changes from the billing and refunds page.")} </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleUpgradeToPro}
                    disabled={isCreatingCheckout || Boolean(expiredId)}
                    className="mt-3 min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isCreatingCheckout ? t("Redirecting...") : t("Upgrade to Pro")}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleUpgradeToPro}
                  className="min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
                > {t("Continue with email")} </button>
              )}
            </section>
          ) : (
            <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <h2 className="text-xl font-semibold text-slate-900">{t("Evaluation Top-Ups")}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600"> {t("One-time purchase. Credits apply to Evaluate only and unlock Strict Mode plus full evaluation feedback. Rewrite suggestions remain Pro-only.")} </p>
              <p className="mt-1 text-sm text-slate-700">{t("Each detailed result includes an editable Word revision report.")}</p>
              {typeof creditBalance === "number" ? (
                <p className="mt-1 text-base text-slate-600">{t("Current credits:")} {creditBalance}</p>
              ) : null}
              {signedInEmail ? (
                <div className="mt-3 break-words text-xs text-slate-500"> {t("Purchase account:")} <span className="font-semibold text-slate-900">{signedInEmail}</span>
                </div>
              ) : null}
              {expiredNotice}
              {creditCheckoutError ? (
                <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {t(creditCheckoutError)}
                </p>
              ) : null}
              {signedInEmail ? (
                <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700"> {t("Need cancellations or refunds? Use the billing and refunds page from your account controls.")} </div>
              ) : null}
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                {CREDIT_PACK_IDS.map((packId) => (
                  <article
                    key={packId}
                    className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <p className="text-sm font-medium text-slate-600">
                      {t("About {price} per evaluation", { price: getCreditUnitPriceLabel(packId) })}
                    </p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{t(getCreditPackLabel(packId))}</p>
                    <p className="mt-2 text-3xl font-medium tabular-nums text-slate-900"><PricingAmount label={getCreditPackPriceLabel(packId)} /></p>
                    <p className="mt-2 text-sm text-slate-600">{t("One-time payment")}</p>
                    <button
                      type="button"
                      onClick={() => void handleBuyCredits(packId)}
                      disabled={isCreatingCreditCheckout || Boolean(expiredId)}
                      className="mt-4 w-full rounded-lg bg-slate-800 px-3 py-2 text-base font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {!signedInEmail ? t("Log in to Top Up") : isCreatingCreditCheckout ? t("Redirecting...") : t("Top up")}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
          <PlanComparison />
        </section>
      </div>

      {showLoginModal ? (
        <Modal titleId="pricing-login-title" closeLabel={t("Close login modal")} onClose={() => { setProLogin(false); setShowLoginModal(false); }}>
            <form onSubmit={event => { event.preventDefault(); if (!isStartingRestore && !isVerifyingRestore) void (restoreStep === "code" ? handleVerifyRestorePro() : handleStartRestorePro()); }}>
            <h3 id="pricing-login-title" className="text-lg font-semibold text-slate-900">{proLogin ? t("Sign up or log in") : t("Log in")}</h3>
            {proLogin && (
              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                <p className="font-semibold">Pro · <bdi>{selectedCheckoutPlanDisplay.price} {t(selectedCheckoutPlanDisplay.periodLabel)}</bdi></p>
                <p>{renewalNote}</p>
              </div>
            )}
            <p className="mt-2 text-sm text-slate-600">{proLogin ? t("Verify your email, then review your plan before paying in Stripe.") : t("We will email you a sign-in code.")}</p>
            <label htmlFor="pricing-restore-email" className="mt-4 block">
              <span className="text-xs font-semibold text-slate-700">{t("Email")}</span>
              <input
                id="pricing-restore-email"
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
              <label htmlFor="pricing-restore-code" className="mt-3 block">
                <span className="text-xs font-semibold text-slate-700">{t("Verification code")}</span>
                <input
                  id="pricing-restore-code"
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

    </main>
  );
}
