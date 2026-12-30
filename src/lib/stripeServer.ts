import Stripe from "stripe";

import { findProBillingMatch } from "./proBilling";

let stripeClient: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (stripeClient) {
    return stripeClient;
  }

  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY_MISSING");
  }

  stripeClient = new Stripe(secretKey);
  return stripeClient;
}

function escapeStripeSearchValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function findCustomerIdsByEmail(email: string): Promise<string[]> {
  const stripe = getStripeClient();
  try {
    const searchResult = await stripe.customers.search({
      query: `email:'${escapeStripeSearchValue(email)}'`,
      limit: 10,
    });

    return searchResult.data
      .filter(customer => customer.email?.trim().toLowerCase() === email.trim().toLowerCase())
      .map((customer) => customer.id.trim())
      .filter((customerId) => customerId.length > 0);
  } catch {
    const listResult = await stripe.customers.list({
      email,
      limit: 10,
    });

    return listResult.data
      .filter(customer => customer.email?.trim().toLowerCase() === email.trim().toLowerCase())
      .map((customer) => customer.id.trim())
      .filter((customerId) => customerId.length > 0);
  }
}

export async function findManageableProCustomerIdByEmail(email: string): Promise<string | null> {
  const stripe = getStripeClient();
  const customerIds = await findCustomerIdsByEmail(email);

  const match = await findProBillingMatch(stripe, customerIds);
  return match?.customerId ?? customerIds[0] ?? null;
}
