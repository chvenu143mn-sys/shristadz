import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeedEmptyState } from "./FeedStates";

describe("FeedEmptyState upload affordance", () => {
  it("offers the upload action to a creator on the for-you tab", () => {
    render(<FeedEmptyState tab="for-you" canUpload />);
    const cta = screen.getByRole("link", { name: /upload a video/i });
    expect(cta.getAttribute("href")).toBe("/upload");
  });

  it("hides the upload action from a viewer without creator capability", () => {
    render(<FeedEmptyState tab="for-you" canUpload={false} />);
    expect(screen.queryByRole("link", { name: /upload a video/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^\/upload$/ })).toBeNull();
    expect(document.querySelector('a[href="/upload"]')).toBeNull();
  });

  it("never offers the upload action on the following tab, even to a creator", () => {
    render(<FeedEmptyState tab="following" canUpload />);
    expect(document.querySelector('a[href="/upload"]')).toBeNull();
    expect(screen.getByRole("link", { name: /find creators/i }).getAttribute("href")).toBe("/discover");
  });
});
