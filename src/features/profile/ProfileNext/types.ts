export const PROFILE_TABS = [
  { id: "posts", label: "Posts" },
  { id: "liked", label: "Liked" },
  { id: "saved", label: "Saved" },
] as const;

export type TabId = (typeof PROFILE_TABS)[number]["id"];

export type ProfileMe = {
  id: string;
  username: string;
  name?: string | null;
  image?: string | null;
  bio?: string | null;
  isVerified?: boolean | null;
};
