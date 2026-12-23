/** Whether the site may sell today. Billing is not connected yet (the owner
 * has not added the payment platform keys), so the site launches free-first:
 * no sign-in and no checkout control renders anywhere. Flip this constant to
 * true in the same change that sets publicSalesAllowed back to true in
 * lib/site-config.json — the pricing page reads that flag directly. */
export const SALES_OPEN = true;
