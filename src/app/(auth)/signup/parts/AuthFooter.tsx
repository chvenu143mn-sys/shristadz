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
    </div>
  );
}
