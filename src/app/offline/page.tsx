import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { OnlineRetry } from "@/lib/ui/OnlineRetry";

import "@/features/static/static.css";

export const metadata: Metadata = {
  title: "Offline",
  description: "You are offline. Content will return when you reconnect.",
};

export default function OfflinePage() {
  return (
    <div id="main" tabIndex={-1} className="stc-root stc-root--plain">
      <OnlineRetry />
      <div className="stc-fs">
        <span className="stc-fsIcon">
          <WifiOff size={22} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1>You are offline</h1>
        <p>Videos need a connection. Check your network and your feed will continue where you left off.</p>
        <div className="stc-fsActs">
          <Link href="/feed" className="stc-btn stc-btn--accent stc-btn--block">
            Try again
          </Link>
          <Link href="/" className="stc-btn stc-btn--ghost stc-btn--block">
            Go home
          </Link>
        </div>
        <p className="stc-fsNote">
          Likes, saves and comments need a connection - anything you tried offline will need to be retried once
          you are back.
        </p>
      </div>
    </div>
  );
}
