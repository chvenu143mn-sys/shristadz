import React from "react";
import type { Metadata } from "next";
import "./temp-onboarding.css";

export const metadata: Metadata = {
  title: "Onboarding Flow Preview | Getnayi",
  description: "Native Mobile Onboarding Flow",
  robots: { index: false, follow: false },
};

export default function TempOnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="gn-onboarding-root">
      {children}
    </div>
  );
}
