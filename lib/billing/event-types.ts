/** The Stripe events the webhook handles (BUILD_PROMPT 9.3). Shared with scripts/stripe-setup.ts. */
export const handledEventTypes = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
] as const;
