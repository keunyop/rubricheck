"use client";
import Link from "next/link";
import { useLanguage } from "./LanguageProvider";
import { getCreditPackPriceLabel } from "../../src/config/creditPacks";
import { PRO_CHECKOUT_DISPLAY } from "../../src/config/proCheckout";

export function PlanFitNote({ evaluationId, currentDraft, newTab }: {
  evaluationId?: string;
  currentDraft?: boolean;
  newTab?: boolean;
}) {
  const {t}=useLanguage();
  if (process.env.NEXT_PUBLIC_GROWTH_POSITIONING_ENABLED === "false") return null;
  if (!evaluationId) return null;
  return <aside aria-label={t("Revision report")} className="mt-4 grid grid-cols-1 border-t border-slate-200 pt-4 text-sm">
    <h4 className="font-semibold text-slate-900">
      {t(currentDraft ? "3 ways to improve this draft" : "Compare Pro and credits")}
    </h4>
    <p className="mt-3 max-w-2xl leading-5 text-slate-600 md:mt-1">
      {currentDraft
        ? t("Pro and credits include detailed feedback and an editable Word report. Upgrading an eligible result keeps your score and uses no credit.")
        : t("Both include detailed feedback, three revision priorities and an editable Word report. Upgrading an eligible result keeps your score and uses no credit.")}
    </p>
    <div className="mt-3 max-w-2xl border-s-2 border-indigo-400 ps-3 text-start">
      <p className="text-xs font-semibold leading-5 text-indigo-800">{t("Pro rewrite suggestion · Sample essay")}</p>
      <p className="leading-5 text-slate-700">{t("Replace “A later start is better” with a specific benefit, such as “A later start could help students focus in class.”")}</p>
    </div>
    <PlanChoices evaluationId={evaluationId} newTab={newTab} />
  </aside>;
}

// A blocked submission has no new result. Never attach a previous score
// to a purchase intended for the next evaluation.
export function PlanChoices({ evaluationId, saveAndOpen, newTab }: {
  evaluationId?: string;
  saveAndOpen?: (url: string) => void;
  newTab?: boolean;
}) {
  const { t, href } = useLanguage();
  function choice(tab: "pro" | "topups") {
    const url = href(`/pricing?tab=${tab}${evaluationId ? "&evaluation_id=" + encodeURIComponent(evaluationId) : ""}`);
    return {
      href: url,
      ...(newTab ? { target: "_blank", rel: "noopener" } : saveAndOpen ? {
        onNavigate: (event: { preventDefault: () => void }) => {
          event.preventDefault();
          saveAndOpen(url);
        },
      } : {}),
    };
  }
  return <div className={evaluationId ? "row-start-2 mt-2 grid gap-2 sm:grid-cols-2 md:row-auto md:mt-3" : "mt-4 grid gap-2"}>
      {evaluationId && newTab && (
        <p className="text-xs leading-5 text-amber-800 sm:col-span-2">{t("Pricing opens in a new tab. Keep this tab open for your draft.")}</p>
      )}
      <Link {...choice("pro")}
        className="flex min-h-11 flex-col justify-center rounded-lg bg-indigo-700 px-4 py-2 text-white hover:bg-indigo-800">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold">
          <span>{t("View Pro plans")}</span>
          <bdi className="whitespace-nowrap">{PRO_CHECKOUT_DISPLAY.monthly.price}{t("/month")}</bdi>
        </span>
        <span className="text-balance text-xs leading-5">{t("Unlimited evaluations")} · {t("Rewrite suggestions")}</span>
      </Link>
      <Link {...choice("topups")}
        className="flex min-h-11 flex-col justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-800 hover:bg-slate-50">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold">
          <span>{t("10 evaluations")}</span>
          <bdi className="whitespace-nowrap">{getCreditPackPriceLabel("10")}</bdi>
        </span>
        <span className="text-xs leading-5">{t("One-time payment")}</span>
      </Link>
    </div>;
}
