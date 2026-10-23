import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import OnboardingFlow from "./OnboardingFlow";

const { replaceMock, refreshMock, trackEventMock, actions } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
  trackEventMock: vi.fn(),
  actions: {
    completeOnboarding: vi.fn(async () => ({ ok: true, destination: "/feed" })),
    saveOnboardingStep: vi.fn(async () => ({ ok: true })),
    saveOnboardingIntent: vi.fn(async () => ({ ok: true })),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock, refresh: refreshMock }),
}));
vi.mock("@/lib/supabase/flow-actions", () => actions);
vi.mock("@/services/analytics", () => ({ trackEvent: trackEventMock }));
vi.mock("@/hooks", () => ({ useDebouncedValue: (v: string) => v }));

const CATEGORIES = [
  { id: "c1", name: "Skincare", slug: "skincare", imageUrl: "https://x/a.jpg" },
  { id: "c2", name: "Makeup", slug: "makeup", imageUrl: null },
  { id: "c3", name: "Haircare", slug: "haircare", imageUrl: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("advances welcome → interests and checkpoints arrival", async () => {
  render(<OnboardingFlow resumeStep="welcome" categories={CATEGORIES} />);
  fireEvent.click(screen.getByRole("button", { name: "Get started" }));
  await waitFor(() => expect(actions.saveOnboardingStep).toHaveBeenCalledWith("interests"));
  expect(screen.getByText("What do you love?")).toBeTruthy();
});

it("completes with username + selected slugs through the 4-arg contract", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ json: async () => ({ available: true }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<OnboardingFlow resumeStep="interests" categories={CATEGORIES} />);
  for (const slug of CATEGORIES) fireEvent.click(screen.getByRole("button", { name: slug.name }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(screen.getByText("Claim your handle")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "golden" } });
  await waitFor(() => expect(document.querySelector(".au-onbFieldOk")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(screen.getByText("Choose your starting mode:")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Launch Discovery Feed →" }));
  await waitFor(() => {
    expect(actions.completeOnboarding).toHaveBeenCalledWith(undefined, "golden", undefined, ["skincare", "makeup", "haircare"]);
    expect(replaceMock).toHaveBeenCalledWith("/feed");
  });
});

it("restores selections from sessionStorage on remount (Back/refresh invariant)", async () => {
  window.sessionStorage.setItem("getnayi:ob-selections", JSON.stringify({ ids: ["makeup"] }));
  render(<OnboardingFlow resumeStep="interests" categories={CATEGORIES} />);
  const counter = screen.getByText(/1 selected/);
  expect(counter.textContent).toContain("1 selected");
  fireEvent.click(screen.getByRole("button", { name: "Makeup" }));
  await waitFor(() => {
    const stored = JSON.parse(window.sessionStorage.getItem("getnayi:ob-selections") ?? "{}");
    expect(stored.ids).toEqual([]);
  });
});

it("intent screen echoes tuned labels and confirms viewer route via CTA", async () => {
  window.sessionStorage.setItem("getnayi:ob-selections", JSON.stringify({ ids: ["makeup"] }));
  render(<OnboardingFlow resumeStep="creator-intent" categories={CATEGORIES} />);
  expect(screen.getByText("Makeup")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Launch Discovery Feed →" }));
  await waitFor(() => {
    expect(actions.completeOnboarding).toHaveBeenCalledWith(undefined, undefined, undefined, ["makeup"]);
    expect(replaceMock).toHaveBeenCalledWith("/feed");
  });
});

it("intent fallback copy renders when zero selections", () => {
  render(<OnboardingFlow resumeStep="creator-intent" categories={CATEGORIES} />);
  expect(screen.getByText("Your feed is ready to explore.")).toBeTruthy();
});

it("creator choice selects then routes to billing after confirm", async () => {
  render(<OnboardingFlow resumeStep="creator-intent" categories={CATEGORIES} />);
  fireEvent.click(screen.getByRole("button", { name: /Create & earn/ }));
  fireEvent.click(screen.getByRole("button", { name: "Start as Creator →" }));
  await waitFor(() => {
    expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("CREATOR");
    expect(replaceMock).toHaveBeenCalledWith("/settings/billing?intent=creator");
  });
});
