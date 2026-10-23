import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import InterestsScreen from "./InterestsScreen";
import type { CategoryOption } from "./InterestsScreen";

const cats: CategoryOption[] = [
  { id: "c1", name: "Skincare", slug: "skincare", imageUrl: "https://cdn.example/skin.jpg" },
  { id: "c2", name: "Makeup", slug: "makeup", imageUrl: null },
  { id: "c3", name: "Haircare", slug: "haircare", imageUrl: "" },
];

const base = {
  categories: cats,
  selected: [] as string[],
  onToggle: vi.fn(),
  onContinue: vi.fn(),
};

it("toggles selection and gates Continue at min 3 with counter copy", () => {
  const onToggle = vi.fn();
  render(<InterestsScreen {...base} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole("button", { name: "Skincare" }));
  expect(onToggle).toHaveBeenCalledWith("skincare");
  expect(document.querySelector(".au-onbCta")?.getAttribute("disabled")).toBe("");
  expect((screen.getByText(/0 selected/) as HTMLElement).textContent).toContain("min 3");
});

it("keeps tiles printable when imageUrl is null (task: gradient fallback, no empty box)", () => {
  render(<InterestsScreen {...base} selected={["skincare", "makeup", "haircare"]} />);
  const img = document.querySelector(".au-onbTileImg") as HTMLImageElement | null;
  if (img) {
    img.dispatchEvent(new (globalThis as never as { Event: typeof Event }).Event("error"));
  }
  expect(document.querySelectorAll(".au-onbTile").length).toBe(3);
  expect(document.querySelector(".au-onbTileScrim")).toBeTruthy();
});

it("marks exactly the selected tiles and enables Continue at 3", () => {
  render(<InterestsScreen {...base} selected={["skincare", "makeup", "haircare"]} />);
  expect(document.querySelectorAll(".au-onbTile--sel").length).toBe(3);
  const cta = document.querySelector(".au-onbCta") as HTMLButtonElement;
  expect(cta.disabled).toBe(false);
  fireEvent.click(cta);
});
