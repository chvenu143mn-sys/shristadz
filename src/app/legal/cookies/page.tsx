import type { Metadata } from "next";
import CookiesClient from "./CookiesClient";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Getnayi Cookie Policy - Manage your cookie preferences",
};

export default function CookiesPage() {
  return <CookiesClient />;
}
