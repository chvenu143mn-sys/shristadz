import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import OnboardingClient from "./OnboardingClient";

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
vi.mock("@/services/storage", () => ({ storageService: {} }));
vi.mock("@/hooks", () => ({ useDebouncedValue: (value: string) => value }));

async function renderAtPathScreen() {
  render(<OnboardingClient resumeStep="creator-intent" role="USER" />);
}

it("renders Back and Skip in one topbar row — the flow layout, not stacked absolute overlays", async () => {
  render(<OnboardingClient resumeStep="interests" role="USER" />);
  const topbar = document.querySelector(".au-onboardingTopbar");
  expect(topbar).toBeTruthy();
  const back = topbar?.querySelector("button.au-onboardingBack");
  const skip = topbar?.querySelector("button.au-skipBtn");
  expect(back?.textContent).toBe("Back");
  expect(skip?.textContent).toBe("Skip");
  // Siblings in one flow row: the old absolutely-positioned overlay pair is
  // what let Back paint directly over the icon tile.
  expect((back as Element).parentElement).toBe(topbar);
  expect((skip as Element).parentElement).toBe(topbar);
  expect(document.querySelector(".au-onboardingHero")).toBeTruthy();
});

it("shows a spacer instead of Back on the first slide", async () => {
  render(<OnboardingClient resumeStep="welcome" role="USER" />);
  expect(document.querySelector("button.au-onboardingBack")).toBeNull();
  expect(document.querySelector(".au-onboardingTopbarSpacer")).toBeTruthy();
  expect(document.querySelector("button.au-skipBtn")).toBeTruthy();
});

beforeEach(() => {
  vi.clearAllMocks();
});

it("shows the path screen copy (spec §8 verbatim)", async () => {
  await renderAtPathScreen();
  expect(screen.getByText("How will you use Getnayi?")).toBeInTheDocument();
  expect(screen.getByText("Shop & Discover")).toBeInTheDocument();
  expect(screen.getByText("Find products, videos and deals.")).toBeInTheDocument();
  expect(screen.getByText("Create")).toBeInTheDocument();
  expect(screen.getByText("Share product videos and build your creator profile.")).toBeInTheDocument();
  expect(screen.getByText("Promote products and publish offers/deals.")).toBeInTheDocument();
  expect(screen.getByText("You can change this later in Settings.")).toBeInTheDocument();
});

it("Become a Brand writes intent=BRAND, tracks path_choice, diverts to /brand/application", async () => {
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Become a Brand" }));
  await waitFor(() => {
    expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("BRAND");
    expect(actions.completeOnboarding).toHaveBeenCalled();
    expect(replaceMock).toHaveBeenCalledWith("/brand/application");
    expect(trackEventMock).toHaveBeenCalledWith({ name: "path_choice", properties: { path: "brand" } });
  });
});

it("Become a Creator writes intent=CREATOR -> /settings/billing?intent=creator", async () => {
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Become a Creator" }));
  await waitFor(() => {
    expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("CREATOR");
    expect(actions.completeOnboarding).toHaveBeenCalled();
    expect(replaceMock).toHaveBeenCalledWith("/settings/billing?intent=creator");
    expect(trackEventMock).toHaveBeenCalledWith({ name: "path_choice", properties: { path: "creator" } });
  });
});

it("Continue as User writes intent=null -> /feed", async () => {
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Continue as User" }));
  await waitFor(() => {
    expect(actions.saveOnboardingIntent).toHaveBeenCalledWith(null);
    expect(actions.completeOnboarding).toHaveBeenCalled();
    expect(replaceMock).toHaveBeenCalledWith("/feed");
    expect(trackEventMock).toHaveBeenCalledWith({ name: "path_choice", properties: { path: "user" } });
  });
});

it("option blocks are wired to their matching action (no dead taps)", async () => {
  await renderAtPathScreen();
  fireEvent.click(screen.getByText("For Brands"));
  await waitFor(() => expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("BRAND"));
});

it("an intent-save failure never blocks the step or the diversion", async () => {
  actions.saveOnboardingIntent.mockResolvedValueOnce({ ok: false });
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Become a Brand" }));
  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/brand/application");
    expect(trackEventMock).toHaveBeenCalledWith({ name: "path_choice", properties: { path: "brand" } });
  });
});

it("taps while the intent save is pending record the path exactly once", async () => {
  let resolveSave: (value: { ok: boolean }) => void = () => {};
  actions.saveOnboardingIntent.mockImplementationOnce(
    () =>
      new Promise<{ ok: boolean }>((resolve) => {
        resolveSave = resolve;
      }),
  );
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Become a Brand" }));
  fireEvent.click(screen.getByRole("button", { name: "Become a Brand" }));
  fireEvent.click(screen.getByText("For Brands"));
  expect(actions.saveOnboardingIntent).toHaveBeenCalledTimes(1);
  expect(actions.completeOnboarding).not.toHaveBeenCalled();
  resolveSave({ ok: true });
  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/brand/application");
  });
  expect(actions.saveOnboardingIntent).toHaveBeenCalledTimes(1);
  expect(actions.completeOnboarding).toHaveBeenCalledTimes(1);
  expect(replaceMock).toHaveBeenCalledTimes(1);
  expect(trackEventMock).toHaveBeenCalledTimes(2);
});

it("a rejected intent save still diverts and leaves the path buttons usable", async () => {
  const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  actions.saveOnboardingIntent.mockRejectedValueOnce(new Error("network down"));
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Become a Brand" }));
  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/brand/application");
    expect(trackEventMock).toHaveBeenCalledWith({ name: "path_choice", properties: { path: "brand" } });
  });
  expect(errSpy).toHaveBeenCalledWith("[flow] saveOnboardingIntent failed:", "network down");
  expect(actions.completeOnboarding).toHaveBeenCalledTimes(1);

  let resolveSecondSave: (value: { ok: boolean }) => void = () => {};
  actions.saveOnboardingIntent.mockImplementationOnce(
    () =>
      new Promise<{ ok: boolean }>((resolve) => {
        resolveSecondSave = resolve;
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue as User" }));
  expect(actions.saveOnboardingIntent).toHaveBeenCalledTimes(2);
  resolveSecondSave({ ok: true });
  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/feed");
  });
  expect(actions.completeOnboarding).toHaveBeenCalledTimes(2);
  expect(trackEventMock).toHaveBeenCalledTimes(4);
  errSpy.mockRestore();
});
