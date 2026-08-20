"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/admin/form";
import { verifyMfa, type AdminAuthResult } from "@/lib/supabase/actions";

export default function AdminMfaPage() {
  const [state, formAction, pending] = useActionState<AdminAuthResult, FormData>(verifyMfa, {});

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-rlg border border-line bg-surface p-8">
        <div className="flex flex-col items-center pb-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-rmd bg-accent text-xl font-bold text-accent-ink">G</span>
          <h1 className="pt-4 text-title font-bold text-ink">Two-factor check</h1>
          <p className="pt-1 text-center text-label text-ink-2">
            Enter the 6-digit code from your authenticator app.
          </p>
        </div>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <Field label="Authenticator code" hint="Code expires every 30 seconds.">
            <input
              type="text"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              placeholder="000000"
              className={inputClass}
              required
              autoFocus
            />
          </Field>
          {state.error && <p className="text-micro font-medium text-like">{state.error}</p>}
          <Button type="submit" fullWidth disabled={pending}>
            {pending ? "Checking…" : "Verify and continue"}
          </Button>
        </form>
        <p className="pt-5 text-center text-micro text-ink-3">
          Lost your device? Contact a Getnayi administrator.{" "}
          <a href="/login" className="font-medium text-accent hover:underline">Sign in again</a>
        </p>
      </div>
    </div>
  );
}