import { PageHeader } from "@/components/admin/PageHeader";
import { KeyRound } from "lucide-react";

// Getnayi issues no API keys of its own: there is no key table, no issuing
// route, and no storage for a secret this panel could display. Third-party
// credentials (Bunny Stream, Supabase service_role, Vercel) live in the
// provider dashboard and in Vercel env vars, never in the database.
//
// This page stays so the sidebar link resolves, but it must never render a
// key-shaped string. A literal `gn_live_…` placeholder reads as a real
// credential in a screenshot or a copied paste buffer and silently fails
// wherever it is used.
export default function ApiKeysPage() {
  return (
    <>
      <PageHeader title="API keys" description="Not available  -  Getnayi does not issue API keys" />
      <div className="flex flex-col items-center gap-3 rounded-rmd border border-line bg-surface px-6 py-14 text-center">
        <KeyRound size={32} strokeWidth={1.5} className="text-ink-3" aria-hidden />
        <h2 className="text-body font-semibold text-ink">No key store</h2>
        <p className="max-w-md text-micro text-ink-2">
          There is no API key store to list, create, or revoke. Bunny Stream, Supabase and Vercel
          credentials are issued in each provider&apos;s own dashboard and set as environment
          variables  -  they are never persisted here.
        </p>
        <p className="text-micro text-ink-3">
          If you need a scoped key for an integration, create it in that provider&apos;s console.
        </p>
      </div>
    </>
  );
}
