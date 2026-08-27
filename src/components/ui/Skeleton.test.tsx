import { render } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import {
  Skeleton,
  SavedGridSkeleton,
  SearchRowsSkeleton,
  ActivityRowsSkeleton,
  ProfileSkeleton,
  SettingsListSkeleton,
} from "./Skeleton";

describe("Skeleton presets", () => {
  it("Skeleton renders aria-hidden block", () => {
    const { container } = render(<Skeleton width="10px" height="10px" rounded="full" />);
    expect(container.querySelector(".ui-skeleton")).toBeInTheDocument();
    expect(container.querySelector(".ui-skeleton")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("SavedGridSkeleton renders 6 cards", () => {
    const { container } = render(<SavedGridSkeleton />);
    expect(container.querySelectorAll(".ui-skeleton").length).toBeGreaterThanOrEqual(12);
  });

  it("SearchRowsSkeleton renders 8 rows", () => {
    const { container } = render(<SearchRowsSkeleton />);
    expect(container.querySelectorAll(".ui-skeleton").length).toBeGreaterThanOrEqual(24);
  });

  it("ActivityRowsSkeleton renders 8 rows", () => {
    const { container } = render(<ActivityRowsSkeleton />);
    expect(container.querySelectorAll(".ui-skeleton").length).toBeGreaterThanOrEqual(16);
  });

  it("ProfileSkeleton renders avatar, stats, grid", () => {
    const { container } = render(<ProfileSkeleton />);
    expect(container.querySelectorAll(".ui-skeleton").length).toBeGreaterThanOrEqual(12);
  });

  it("SettingsListSkeleton renders 3 groups", () => {
    const { container } = render(<SettingsListSkeleton />);
    expect(container.querySelectorAll(".ui-skeleton").length).toBeGreaterThanOrEqual(12);
  });
});
