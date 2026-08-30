import type { Metadata } from "next";
import GuidelinesClient from "./GuidelinesClient";

export const metadata: Metadata = {
  title: "Community Guidelines",
  description: "Getnayi Community Guidelines - How we keep the community authentic and safe",
};

export default function GuidelinesPage() {
  return <GuidelinesClient />;
}
