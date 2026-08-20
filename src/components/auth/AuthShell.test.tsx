import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AuthShell } from "./AuthShell";

/**
 * Permanent regression guard for login/auth alignment.
 * Bug: title/subhead were left-aligned while logo + form were centered → disjointed.
 * This suite fails if anyone removes text-center / items-center / max-w-md wrapper.
 * See src/components/auth/AuthShell.tsx LAYOUT INVARIANT comment.
 */

describe("AuthShell layout invariant", () => {
  it("centers title and subhead, groups them with form in same max-w-md wrapper", () => {
    render(
      <AuthShell title="Welcome back" subhead="Sign in to save videos, follow creators, and shop.">
        <form data-testid="auth-form">
          <input placeholder="Email" />
        </form>
      </AuthShell>
    );

    const header = screen.getByTestId("auth-header");
    const title = screen.getByTestId("auth-title");
    const subhead = screen.getByTestId("auth-subhead");
    const outer = screen.getByTestId("auth-shell-outer");
    const inner = screen.getByTestId("auth-shell-inner");

    // 1. Text must be center-aligned (matches logo + form)
    expect(header.className).toContain("text-center");
    expect(title.className).toContain("text-center");
    expect(subhead.className).toContain("text-center");

    // Must NOT be left-aligned — catches `text-left` or missing `text-center`
    expect(title.className).not.toContain("text-left");
    expect(subhead.className).not.toContain("text-left");

    // 2. Container constraints: logo + text + form share same max-w-md wrapper
    expect(inner.className).toContain("max-w-md");
    expect(inner.className).toContain("mx-auto");
    expect(inner.className).toContain("w-full");
    expect(outer.className).toContain("items-center");

    // 3. Spacing rhythm: header has mb-8 (32px) to form, not mb-6 or absent
    expect(header.className).toContain("mb-8");

    // 4. Inner wrapper must contain both header and form (unified grouping)
    expect(inner).toContainElement(header);
    expect(inner).toContainElement(screen.getByTestId("auth-form"));

    // 5. Subhead spacing to title
    expect(subhead.className).toContain("mt-2");
  });

  it("renders eyebrow centered when provided", () => {
    render(<AuthShell title="Welcome back" subhead="sub" eyebrow="Getnayi" />);
    const eyebrow = screen.getByTestId("auth-eyebrow");
    expect(eyebrow.className).toContain("text-center");
  });

  it("outer shell constrains content with items-center + px-6", () => {
    render(<AuthShell title="Test" subhead="test subhead" />);
    const outer = screen.getByTestId("auth-shell-outer");
    const shell = screen.getByTestId("auth-shell");
    expect(shell.className).toContain("bg-bg");
    expect(outer.className).toContain("px-6");
  });
});
