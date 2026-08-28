"use client";

import { Suspense } from "react";
import { SignupPageInner } from "./parts/SignupPageInner";
import "@/features/auth/auth.css";

export function SignupClient() {
  return (
    <Suspense>
      <SignupPageInner />
    </Suspense>
  );
}
