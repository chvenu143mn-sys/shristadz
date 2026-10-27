import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function OnboardingPage() {
  // Onboarding has been removed entirely — username is now collected at signup.
  // Redirect legacy /onboarding links to the feed.
  redirect("/feed");
}