import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  state: { message: "Back at 6pm IST." },
}));

vi.mock("@/lib/maintenance-message", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/maintenance-message")>();
  return { ...actual, getMaintenanceMessage: async () => h.state.message };
});

import MaintenancePage, { dynamic } from "./page";

describe("/maintenance", () => {
  beforeEach(() => {
    h.state.message = "Back at 6pm IST.";
  });

  it("renders the configured message", async () => {
    render(await MaintenancePage());

    expect(screen.getByText("Back at 6pm IST.")).toBeInTheDocument();
  });

  it("renders injected markup as text and creates no elements", async () => {
    h.state.message = '<img src=x onerror="alert(1)">';

    const { container } = render(await MaintenancePage());

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
  });

  it("opts out of static prerendering so the copy is read per request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("keeps the maintenance heading and both recovery links", async () => {
    render(await MaintenancePage());

    expect(screen.getByRole("heading", { name: "Getnayi is under maintenance" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/feed");
    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/");
  });

  it("uses full-page anchors so the recovery actions re-run the middleware", () => {
    const pageSource = readFileSync(
      resolve(process.cwd(), "src", "app", "maintenance", "page.tsx"),
      "utf8"
    );
    expect(pageSource).not.toMatch(/from\s+"next\/link"/);
    expect(pageSource).toMatch(/<MaintenanceActionLink href="\/feed"/);
    expect(pageSource).toMatch(/<MaintenanceActionLink href="\/"/);
    const actionSource = readFileSync(
      resolve(process.cwd(), "src", "app", "maintenance", "MaintenanceActionLink.tsx"),
      "utf8"
    );
    expect(actionSource).toMatch(/preventDefault\(\)/);
    expect(actionSource).toMatch(/window\.location\.assign\(href\)/);
  });
});
