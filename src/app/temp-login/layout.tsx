import type { Metadata } from "next";
import "./temp-login.css";

export const metadata: Metadata = {
  title: "Getnayi Auth Family Preview",
  description: "Auth screen preview for Getnayi Video-First Social Commerce",
  robots: "noindex, nofollow",
};

export default function TempLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="tl-root" data-flow-guarded="1">
      {children}
    </div>
  );
}
