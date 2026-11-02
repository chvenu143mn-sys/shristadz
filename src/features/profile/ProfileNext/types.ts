export type TabId = "posts" | "liked" | "saved";

export type ProfileMe = {
  id: string;
  username: string;
  name?: string | null;
  image?: string | null;
  bio?: string | null;
  isVerified?: boolean | null;
  verified?: boolean | null;
};
