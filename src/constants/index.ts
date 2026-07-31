export const APP_CONFIG = {
  name: "Getnayi",
  tagline: "Discover. Learn. Shop confidently.",
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "",
  maxCaptionLength: 280,
  minTouchTarget: 44,
  supportEmail: "support@Getnayi.app",
} as const;

export const NAV_ITEMS = [
  { href: "/feed", label: "Feed" },
  { href: "/search", label: "Search" },
  { href: "/upload", label: "Create" },
  { href: "/notifications", label: "Activity" },
  { href: "/profile", label: "Profile" },
] as const;

export const CATEGORIES = [
  { id: "all", label: "For You" },
  { id: "tech", label: "Tech" },
  { id: "home", label: "Home" },
  { id: "fashion", label: "Fashion" },
  { id: "beauty", label: "Beauty" },
  { id: "fitness", label: "Fitness" },
  { id: "food", label: "Food" },
  { id: "travel", label: "Travel" },
] as const;
