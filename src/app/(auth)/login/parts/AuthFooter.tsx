import Link from "next/link";

export function AuthFooter() {
  return (
    <div className="au-footer">
      <p className="au-footerText">
        New to Getnayi?{" "}
        <Link href="/signup" className="au-link">
          Create an account
        </Link>
      </p>
      <p className="au-legalRow">
        <Link href="/legal/terms-of-service">Terms</Link>
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/legal/privacy-policy">Privacy</Link>
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/legal/community-guidelines">Community Guidelines</Link>
      </p>
    </div>
  );
}
