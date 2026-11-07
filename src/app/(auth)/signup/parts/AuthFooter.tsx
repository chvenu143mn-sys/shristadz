import Link from "next/link";

export function AuthFooter() {
  return (
    <div className="au-footer">
      <p className="au-footerText">
        Already have an account?{" "}
        <Link href="/login" className="au-link">
          Sign in
        </Link>
      </p>
      <p className="au-legalRow">
        <Link href="/legal/terms">Terms</Link>
        <span className="au-legalDot" aria-hidden="true">·</span>
        <Link href="/privacy">Privacy</Link>
        <span className="au-legalDot" aria-hidden="true">·</span>
        <Link href="/legal/cookies">Cookies</Link>
      </p>
    </div>
  );
}
