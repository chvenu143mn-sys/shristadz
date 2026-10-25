/**
 * Browser-side Razorpay Checkout loader.
 *
 * `src/lib/razorpay.ts` is `server-only` (it signs with the API key), so the
 * script loader that runs in the billing surface cannot live there. Same
 * surface, opposite runtime  -  kept apart deliberately rather than loosening the
 * `server-only` marker on the signed module.
 *
 * The loaded promise is a module-level singleton: a second call while the first
 * is still in flight attaches to the same promise instead of injecting a second
 * `<script>` tag. `data-rzp-checkout` is the marker used to find a tag that a
 * previous mount already appended.
 */

export type RazorpayWindow = Window & {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
};

let checkoutJsPromise: Promise<void> | null = null;

export function loadCheckoutJs(): Promise<void> {
  if (!checkoutJsPromise) {
    checkoutJsPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>("script[data-rzp-checkout]");
      if (existing) {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", () => reject(new Error("checkout.js failed")));
        return;
      }
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.dataset.rzpCheckout = "";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("checkout.js failed"));
      document.body.appendChild(s);
    });
  }
  return checkoutJsPromise;
}