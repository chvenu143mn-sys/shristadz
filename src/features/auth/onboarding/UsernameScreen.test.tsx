import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import UsernameScreen from "./UsernameScreen";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const base = { currentUsername: null, onComplete: vi.fn() };

it("blocks Continue until check passes, draws the ok pip when available", async () => {
  fetchMock.mockResolvedValueOnce({ json: async () => ({ available: true }) });
  render(<UsernameScreen {...base} />);
  const input = screen.getByLabelText("Username");
  fireEvent.change(input, { target: { value: "golden" } });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  await waitFor(() => expect(document.querySelector(".au-onbFieldOk")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(base.onComplete).toHaveBeenCalledWith("golden");
});

it("shows taken copy and suggestion chips, suggests never reserved", async () => {
  fetchMock.mockResolvedValueOnce({
    json: async () => ({ available: false, reason: "Already taken" }),
  });
  render(<UsernameScreen {...base} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "admin" } });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  await waitFor(() => expect(screen.getByText("Already taken")).toBeTruthy());
  expect(document.querySelectorAll(".au-onbSugChip").length).toBeGreaterThan(0);
  expect(document.querySelector(".au-onbFieldX")).toBeTruthy();
  expect(Array.from(document.querySelectorAll(".au-onbSugChip")).every((el) => (el.textContent ?? "").trim() !== "admin")).toBe(true);
});

it("ignores stale availability responses (seq guard)", async () => {
  let resolveFirst: (v: { json: () => Promise<{ available: boolean }> }) => void = () => {};
  fetchMock.mockImplementationOnce(
    () => new Promise((res) => { resolveFirst = res; }),
  );
  fetchMock.mockImplementationOnce(
    () => new Promise((res) => res({ json: async () => ({ available: false, reason: "Boom" }) })),
  );
  render(<UsernameScreen {...base} />);
  const input = screen.getByLabelText("Username");
  fireEvent.change(input, { target: { value: "golden" } });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  fireEvent.change(input, { target: { value: "goldenn" } });
  resolveFirst({ json: async () => ({ available: true }) });
  await waitFor(() => expect(screen.getByText("Boom")).toBeTruthy());
  expect(screen.getByText("Boom")).toBeTruthy();
  expect(screen.queryByText("Available!")).toBeNull();
});
