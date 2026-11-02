import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, ShieldCheck, Video, Users } from "lucide-react";
import "@/features/auth/auth.css";

export const metadata: Metadata = {
  title: "Email Verified",
  description: "Your email is verified  -  welcome to Getnayi!",
};

export default function VerifiedPage() {
  return (
    <main className="au-verifyRoot">
      <div className="au-verifyShell">
        <div className="au-verifyBadge">
          <CheckCircle size={30} strokeWidth={1.75} />
        </div>
        <h1 className="au-verifyTitle">Your email is verified</h1>
        <p className="au-verifySub">
          You&apos;re all set! Getnayi connects creators, brands, and shoppers through short videos.
        </p>

        <div className="au-verifyCard">
          <h2 className="au-verifyCardHead">
            <ShieldCheck size={17} strokeWidth={1.75} />
            What&apos;s next?
          </h2>
          <ul className="au-verifyList">
            <li>
              <strong>Watch videos</strong>  -  Discover products from creators and brands.
            </li>
            <li>
              <strong>Join as you</strong>  -  Start creating or get exclusive brand offers.
            </li>
            <li>
              <strong>Set up profile</strong>  -  Add avatar, bio, and preferences.
            </li>
          </ul>
        </div>

        <div className="au-verifyActions">
          <Link href="/feed" className="au-btn au-btn--primary">
            Go to feed
          </Link>
          <Link href="/settings" className="au-btn au-btn--secondary">
            View profile
          </Link>
        </div>

        <div className="au-verifySupport">
          <h3 className="au-verifySupportHead">
            <Video size={16} strokeWidth={1.75} />
            Need help?
          </h3>
          <p className="au-verifySupportText">
            Tap the ❓ icon at the bottom of your screen anytime to explore features or
            get help with your account.
          </p>
        </div>
      </div>
    </main>
  );
}