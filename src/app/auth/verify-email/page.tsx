import type { Metadata } from "next";
import Link from "next/link";
import { Mail, ShieldCheck, HelpCircle } from "lucide-react";
import { VerifyEmailResend } from "./VerifyEmailResend";
import { VerifyEmailGate } from "./VerifyEmailGate";
import { AuthBrand } from "@/features/auth/AuthShared";
import "@/features/auth/auth.css";

export const metadata: Metadata = {
  title: "Verify Email",
  description: "Verify your email address to activate your Getnayi account.",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
  return (
    <VerifyEmailGate>
      <main className="au-verifyRoot">
        <div className="au-verifyShell">
          <div className="au-verifyBadge">
            <Mail size={30} strokeWidth={1.75} />
          </div>
          <AuthBrand />
          <h1 className="au-verifyTitle">Check your email</h1>
          <p className="au-verifySub">
            {email ? (
              <>
                We sent a confirmation link to <strong>{email}</strong>. Open it to finish setting up your account.
              </>
            ) : (
              <>If this address is new to Getnayi, we sent a confirmation link. Open it to finish setting up your account.</>
            )}{" "}
            Already have one here? Just sign in.
          </p>

          <div className="au-verifyCard">
            <h2 className="au-verifyCardHead">
              <ShieldCheck size={17} strokeWidth={1.75} />
              Didn&apos;t get the link?
            </h2>
            <ul className="au-verifyList">
              <li>· Check your spam or junk folder.</li>
              <li>· Make sure you used the email you signed up with.</li>
              <li>· Confirmation links expire, so use the most recent one.</li>
            </ul>
          </div>

          <div className="au-verifyActions">
            <Link href="/login" className="au-btn au-btn--primary">
              Back to sign in
            </Link>
            <Link href="/auth/verified" className="au-btn au-btn--secondary">
              I&apos;ve verified my email
            </Link>
            <Link href="/contact" className="au-btn au-btn--ghost">
              Contact support
            </Link>
          </div>

          <VerifyEmailResend initialEmail={email} />

          <div className="au-verifySupport">
            <h3 className="au-verifySupportHead">
              <HelpCircle size={16} strokeWidth={1.75} />
              Still having trouble?
            </h3>
            <p className="au-verifySupportText">
              Email{" "}
              <a href="mailto:support@getnayi.com">support@getnayi.com</a> and we&apos;ll help you verify
              your account.
            </p>
          </div>
        </div>
      </main>
    </VerifyEmailGate>
  );
}
