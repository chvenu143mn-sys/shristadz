import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { AuthBrand } from "@/features/auth/AuthShared";
import "@/features/auth/auth.css";

export const metadata: Metadata = {
  title: "Email Verified",
  description: "Your email has been verified. Welcome to Getnayi.",
};

export default function VerifiedPage() {
  return (
    <main className="au-verifyRoot">
      <div className="au-verifyShell">
        <div className="au-verifyBadge">
          <Check size={30} strokeWidth={2} />
        </div>
        <AuthBrand />
        <h1 className="au-verifyTitle">Email verified</h1>
        <p className="au-verifySub">
          Your email is confirmed. Your account is fully set up and you can start watching now.
        </p>

        <div className="au-verifyActions">
          <Link href="/feed" className="au-btn au-btn--primary">
            Go to feed
          </Link>
          <Link href="/login" className="au-btn au-btn--secondary">
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
