import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Getnayi",
  robots: { index: false, follow: false },
};

export default function LandingPage() {
  redirect("/feed");
}
