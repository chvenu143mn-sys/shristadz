export type OnboardingRole = "user" | "creator" | "brand";

export type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  iconName?: string;
  desc?: string;
  imageUrl?: string | null;
  icon?: string | null;
};

export type CreatorHighlight = {
  handle: string;
  name: string;
  avatarUrl?: string | null;
  specialty?: string;
  videoTitle?: string;
  videoThumbnail?: string | null;
};

export type TempOnboardingData = {
  username: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  avatarUrl?: string | null;
  selectedCategories: string[];
  intent: OnboardingRole;
};

export type StepKey = "welcome" | "interests" | "identity" | "intent" | "ready";
