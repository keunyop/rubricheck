import type Stripe from "stripe";
import { includesProLookupKey } from "../config/proCheckout";

type BillingStatus = "none" | "active" | "canceling" | "past_due" | "canceled";

type ProSubscriptionSummary = {
  customerId: string;
  subscriptionId: string;
  latestInvoiceId: string | null;
  status: Stripe.Subscription.Status;
  cancelAtPeriodEnd: boolean;
  cancelAt: number | null;
  canceledAt: number | null;
  currentPeriodEnd: number;
};

function getSubscriptionLookupKeys(subscription: Stripe.Subscription): string[] {
  return subscription.items.data
    .map((item) => {
      const price = item.price;
      if (!price || typeof price === "string") {
        return null;
      }

      return typeof price.lookup_key === "string" ? price.lookup_key.trim() : null;
    })
    .filter((value): value is string => Boolean(value));
}

function isProSubscription(subscription: Stripe.Subscription): boolean {
  return includesProLookupKey(getSubscriptionLookupKeys(subscription));
}

function getCurrentPeriodEnd(subscription: Stripe.Subscription): number {
  const periodEnds = subscription.items.data
    .map((item) => item.current_period_end)
    .filter((value) => Number.isFinite(value));

  if (periodEnds.length > 0) {
    return Math.max(...periodEnds);
  }

  return subscription.cancel_at ?? subscription.ended_at ?? Math.floor(Date.now() / 1000);
}

function summarizeSubscription(customerId: string, subscription: Stripe.Subscription): ProSubscriptionSummary {
  return {
    customerId,
    subscriptionId: subscription.id,
    latestInvoiceId: typeof subscription.latest_invoice === "string" ? subscription.latest_invoice : subscription.latest_invoice?.id ?? null,
    status: subscription.status,
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
    cancelAt: typeof subscription.cancel_at === "number" && Number.isFinite(subscription.cancel_at) ? subscription.cancel_at : null,
    canceledAt:
      typeof subscription.canceled_at === "number" && Number.isFinite(subscription.canceled_at) ? subscription.canceled_at : null,
    currentPeriodEnd: getCurrentPeriodEnd(subscription),
  };
}

export function getBillingStatus(summary: ProSubscriptionSummary | null): BillingStatus {
  if (!summary) {
    return "none";
  }

  const hasScheduledCancellation =
    summary.cancelAtPeriodEnd ||
    (summary.cancelAt !== null && summary.cancelAt >= Math.floor(Date.now() / 1000)) ||
    (summary.canceledAt !== null && summary.currentPeriodEnd >= Math.floor(Date.now() / 1000));

  if ((summary.status === "active" || summary.status === "trialing") && hasScheduledCancellation) {
    return "canceling";
  }

  if (summary.status === "active" || summary.status === "trialing") {
    return "active";
  }

  // A failed renewal still needs portal access. This does not grant Pro.
  return summary.status === "past_due" ? "past_due" : "canceled";
}

function compareSubscriptionPriority(a: ProSubscriptionSummary, b: ProSubscriptionSummary): number {
  const priority = (value: ProSubscriptionSummary) => {
    const billingStatus = getBillingStatus(value);
    if (billingStatus === "canceling") {
      return 0;
    }
    if (billingStatus === "active") {
      return 1;
    }
    if (billingStatus === "past_due") return 2;
    return value.status === "canceled" || value.status === "incomplete_expired" ? 4 : 3;
  };

  const priorityDiff = priority(a) - priority(b);
  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  return b.currentPeriodEnd - a.currentPeriodEnd;
}

// Use the same subscription for status, invoice recovery, the portal and checkout.
// A verified email can belong to more than one historical Stripe customer.
export async function findProBillingMatch(stripe: Stripe, customerIds: string[]): Promise<ProSubscriptionSummary | null> {
  const summaries: ProSubscriptionSummary[] = [];

  for (const customerId of customerIds) {
    const subscriptions = await stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 20,
      expand: ["data.items.data.price"],
    });

    for (const subscription of subscriptions.data) {
      if (!isProSubscription(subscription)) {
        continue;
      }

      summaries.push(summarizeSubscription(customerId, subscription));
    }
  }

  return summaries.sort(compareSubscriptionPriority)[0] ?? null;
}

function idOf(value?: string | { id: string } | null) {
  return typeof value === "string" ? value : value?.id;
}

// Never expose Stripe error messages or risk codes to the browser.
async function recoveryAction(stripe: Stripe, invoice: Stripe.Invoice) {
  const payment = invoice.payments?.data.find(p => p.is_default && p.status === "open");
  const intent = payment?.payment.payment_intent;
  if (intent && typeof intent !== "string") {
    const error = intent.last_payment_error;
    if (intent.status === "requires_action" || error?.decline_code === "authentication_required") return "authenticate";
    if (error?.advice_code === "do_not_try_again" || error?.decline_code === "invalid_account" ||
        error?.code === "expired_card") return "replace";
    if (error?.decline_code === "insufficient_funds") return "funds";
    // Link can report a generic decline even once retries have been blocked.
    // This optional detail must not prevent access to the hosted invoice.
    if (error?.decline_code === "generic_decline" && intent.latest_charge) {
      const charge = typeof intent.latest_charge === "string"
        ? await stripe.charges.retrieve(intent.latest_charge).catch(() => null)
        : intent.latest_charge;
      if (charge && idOf(charge.payment_intent) === intent.id && idOf(charge.customer) === idOf(invoice.customer) &&
          charge.outcome?.reason === "previously_declined_do_not_retry") return "replace";
    }
  }
  return "review";
}

export async function openRenewalInvoice(stripe: Stripe, match: ProSubscriptionSummary | null, details: boolean) {
  if (match?.status !== "past_due" || !match.latestInvoiceId) return null;
  const invoice = await stripe.invoices.retrieve(match.latestInvoiceId,
    details ? { expand: ["payments.data.payment.payment_intent"] } : {});
  // Even canceled subscriptions can have an open invoice. Verify the current
  // subscription, customer and invoice together on every user-initiated visit.
  if (invoice.id !== match.latestInvoiceId || idOf(invoice.customer) !== match.customerId ||
      idOf(invoice.parent?.subscription_details?.subscription) !== match.subscriptionId ||
      invoice.billing_reason !== "subscription_cycle" || invoice.collection_method !== "charge_automatically" ||
      invoice.status !== "open" || !(invoice.amount_remaining > 0) ||
      !invoice.hosted_invoice_url?.startsWith("https://invoice.stripe.com/")) return null;
  return { url: invoice.hosted_invoice_url, action: details ? await recoveryAction(stripe, invoice) : null };
}
