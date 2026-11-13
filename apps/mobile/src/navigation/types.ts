/** Navigation type definitions for the Getnayi mobile app. */

export type AuthScreen = "login" | "signup" | "forgot" | "onboarding";

export type TabScreen = "feed" | "discover" | "deals" | "activity" | "profile";

export interface TabDef {
  key: TabScreen;
  label: string;
  icon: string;
}

export const TABS: TabDef[] = [
  { key: "feed", label: "Feed", icon: "▶" },
  { key: "discover", label: "Discover", icon: "◎" },
  { key: "deals", label: "Deals", icon: "🏷" },
  { key: "activity", label: "Activity", icon: "🔔" },
  { key: "profile", label: "Profile", icon: "◉" },
];

/** Props passed to every auth screen. */
export interface AuthNavigationProps {
  navigate: (screen: AuthScreen) => void;
  goBack: () => void;
  onAuthSuccess?: () => void;
  onComplete?: () => void;
}
