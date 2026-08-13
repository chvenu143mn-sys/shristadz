import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { AuthShell } from "./AuthShell";

describe("AuthShell", () => {
  it("renders brand zone illustration, eyebrow, title, subhead", () => {
    render(
      <AuthShell
        eyebrow="Getnayi"
        title="Welcome back"
        subhead="Sign in to continue."
      />
    );
    expect(screen.getByText("Getnayi")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByText("Sign in to continue.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Discovery" })).toBeInTheDocument();
  });

  it("renders back button when showBack", () => {
    render(<AuthShell title="Create account" showBack />);
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("renders children and footer", () => {
    render(
      <AuthShell title="T" footer={<p>Footer text</p>}>
        <button>Go</button>
      </AuthShell>
    );
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
    expect(screen.getByText("Footer text")).toBeInTheDocument();
  });
});
