import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import { ProfileGrid } from "./ProfileGrid";

describe("ProfileGrid posts-tab empty state", () => {
  it("points an approved creator at the uploader", () => {
    render(<ProfileGrid activeVideos={[]} tab="posts" onOpenVideo={vi.fn()} canUpload />);
    expect(screen.getByRole("button", { name: /create a review/i })).toBeTruthy();
  });

  it("never points a non-creator at the uploader", () => {
    render(<ProfileGrid activeVideos={[]} tab="posts" onOpenVideo={vi.fn()} canUpload={false} />);
    expect(screen.queryByRole("button", { name: /create a review/i })).toBeNull();
    expect(screen.getByRole("button", { name: /discover videos/i })).toBeTruthy();
  });

  it("leaves liked and saved tabs unchanged for a non-creator", () => {
    render(<ProfileGrid activeVideos={[]} tab="liked" onOpenVideo={vi.fn()} canUpload={false} />);
    expect(screen.getByRole("button", { name: /discover videos/i })).toBeTruthy();
  });
});
