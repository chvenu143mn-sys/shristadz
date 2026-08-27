import type { Metadata } from "next";
import TermsClient from "./TermsClient";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Getnayi Terms of Service - Acceptable Use, IP Rights, Privacy Commitment",
};

export default function TermsPage() {
  return <TermsClient />;
}
