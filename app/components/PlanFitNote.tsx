"use client";
import Link from "next/link";
import { useLanguage } from "./LanguageProvider";
import { getCreditPackPriceLabel } from "../../src/config/creditPacks";
import { PRO_CHECKOUT_DISPLAY } from "../../src/config/proCheckout";

export function PlanFitNote({ evaluationId, onChoose }: { evaluationId?: string; onChoose?: (tab: "pro" | "topups") => void }) {
  const {t,href}=useLanguage();
  if (process.env.NEXT_PUBLIC_GROWTH_POSITIONING_ENABLED === "false") return null;
  if (evaluationId) {
    const id = encodeURIComponent(evaluationId);
    return <aside aria-label={t("Revision report")} className="mt-4 border-t border-slate-200 pt-4 text-sm">
      <h4 className="font-semibold text-slate-900">{t("Revision report (.docx)")}</h4>
      <p className="mt-1 max-w-2xl leading-6 text-slate-600">
        {t("Get all three priorities, detailed feedback and space for your edits. Upgrading an eligible free result keeps your score and uses no credit.")}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Link href={href(`/pricing?tab=pro&evaluation_id=${id}`)}
          className="flex min-h-11 flex-col justify-center rounded-lg bg-indigo-700 px-4 py-2 text-white hover:bg-indigo-800">
          <span className="font-semibold">{t("View Pro plans")} · <bdi>{PRO_CHECKOUT_DISPLAY.monthly.price}{t("/month")}</bdi></span>
          <span className="text-xs leading-5">{t("Rewrite suggestions")}</span>
        </Link>
        <Link href={href(`/pricing?tab=topups&evaluation_id=${id}`)}
          className="flex min-h-11 flex-col justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-800 hover:bg-slate-50">
          <span className="font-semibold">{t("10 evaluations")} · <bdi>{getCreditPackPriceLabel("10")}</bdi></span>
          <span className="text-xs leading-5">{t("One-time payment")}</span>
        </Link>
      </div>
    </aside>;
  }
  const choices = [
    {tab:"topups" as const,title:"Occasional assignment checks",price:getCreditPackPriceLabel("10"),detail:"10 evaluations. One-time payment, no subscription. Full criterion feedback and Strict mode; rewrites require Pro."},
    {tab:"pro" as const,title:"Frequent checks and revisions",price:PRO_CHECKOUT_DISPLAY.monthly.price+t("/month"),detail:"Pro includes unlimited evaluations, full criterion feedback, Strict mode and rewrite suggestions. Monthly, annual and Lifetime options."},
  ];
  return <aside aria-label={t("Choose how you use RubriCheck")} className="mt-4 grid gap-3 sm:grid-cols-2">
    {choices.map(c=><div key={c.tab} className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
      <p className="font-semibold text-slate-900">{t(c.title)} · {c.price}</p>
      <p className="mt-1 text-xs leading-5 text-slate-600">{t(c.detail)}</p>
      <button type="button" onClick={()=>onChoose?.(c.tab)} className="mt-2 inline-flex min-h-11 items-center font-medium text-indigo-700 underline">{t(c.tab==="topups"?"Compare credit packs":"Compare Pro options")}</button>
    </div>)}
  </aside>;
}
