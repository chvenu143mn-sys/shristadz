import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AuthShell } from "./AuthShell";

/**
 * Permanent regression guard for login/auth alignment.
 * Bug: title/subhead were left-aligned while logo + form were centered → disjointed.
 * Centering/grouping now lives in the isolated au-* CSS classes (auth.css):
 * au-header/au-title/au-sub are text-align:center, au-shell is the 400px constrained
 * wrapper, au-outer centers its children. This suite fails if those hooks are removed.
 */

describe("AuthShell layout invariant", () => {
  it("centers title and subhead, groups them with form in same constrained shell", () => {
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

    // 1. Centering + spacing now come from the au-* CSS classes
    expect(header.className).toContain("au-header");
    expect(title.className).toContain("au-title");
    expect(subhead.className).toContain("au-sub");

    // 2. Container constraints: logo + text + form share the same constrained shell
    expect(inner.className).toContain("au-shell");
    expect(outer.className).toContain("au-outer");

    // 3. Inner wrapper must contain both header and form (unified grouping)
    expect(inner).toContainElement(header);
    expect(inner).toContainElement(screen.getByTestId("auth-form"));
  });

  it("renders eyebrow with centered au-eyebrow class when provided", () => {
    render(<AuthShell title="Welcome back" subhead="sub" eyebrow="Getnayi" />);
    const eyebrow = screen.getByTestId("auth-eyebrow");
    expect(eyebrow.className).toContain("au-eyebrow");
  });

  it("root uses au-root and outer uses au-outer", () => {
    render(<AuthShell title="Test" subhead="test subhead" />);
    const outer = screen.getByTestId("auth-shell-outer");
    const shell = screen.getByTestId("auth-shell");
    expect(shell.className).toContain("au-root");
    expect(outer.className).toContain("au-outer");
  });
});
