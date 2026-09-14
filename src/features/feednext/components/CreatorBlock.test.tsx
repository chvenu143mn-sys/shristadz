import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreatorBlock } from "./CreatorBlock";
import type { FeedVideo } from "@/features/feed/FeedDataSource";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const longTitle =
  "A long creator video title that needs to be readable on demand without permanently growing over the video and product dock";
const longDescription =
  "A longer caption with extra details, hashtags, and creator notes that should stay inside the feed text well instead of covering the video when it expands.";

const video: FeedVideo = {
  id: "v1",
  title: longTitle,
  description: longDescription,
  videoUrl: "",
  thumbnailUrl: "",
  duration: null,
  likeCount: 0,
  commentCount: 0,
  saveCount: 0,
  viewCount: 0,
  isLiked: false,
  isSaved: false,
  createdAt: "2026-09-14T00:00:00.000Z",
  disclosure: null,
  creator: {
    id: "c1",
    username: "creator",
    name: "Creator",
    image: null,
    isVerified: false,
    followerCount: 0,
    isFollowing: false,
    displayName: "Creator",
  },
  products: [],
  category: null,
};

describe("CreatorBlock", () => {
  it("expands long feed copy inside a bounded text well", () => {
    render(
      <CreatorBlock
        video={video}
        creatorState={{ following: false, followerCount: 0 }}
        viewerId={null}
        followIsPrimary={false}
        onToggleFollow={vi.fn()}
      />
    );

    const textWell = screen.getByTestId("feed-copy-well");
    expect(textWell).toHaveClass("fn-copy-well--clamped");

    const toggle = screen.getByRole("button", { name: /show full video text/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);

    expect(textWell).toHaveClass("fn-copy-well--expanded");
    expect(screen.getByRole("button", { name: /collapse video text/i })).toHaveAttribute("aria-expanded", "true");
  });
});
