import type { Metadata } from "next";
import { ProfileSetupClient } from "./ProfileSetupClient";
import "@/features/auth/auth.css";

export const metadata: Metadata = {
  title: "Set up your profile",
  description: "Choose your Getnayi name and username to finish registration.",
};

export default function ProfileSetupPage() {
  return <ProfileSetupClient />;
}
