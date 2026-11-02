import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import WelcomeScreen from "./WelcomeScreen";

const creators = [
  { handle: "skinwithsara", imageUrl: "https://cdn/img1.png" },
  { handle: "makeupbymira", imageUrl: null },
  { handle: "hairbyarjun", imageUrl: "https://cdn/img3.png" },
];

it("renders the real brand lockup at top, value copy, and starts on CTA", () => {
  const onStart = vi.fn();
  render(<WelcomeScreen onStart={onStart} creators={creators} />);
  expect(document.querySelector(".au-onbBrandRow")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Get started" }));
  expect(onStart).toHaveBeenCalledOnce();
});

it("renders real creator tiles with handles when creators are provided", () => {
  render(<WelcomeScreen onStart={vi.fn()} creators={creators} />);
  expect(document.querySelectorAll(".au-onbLane--cre").length).toBe(3);
  expect(screen.getByText("@skinwithsara")).toBeTruthy();
  expect(screen.getByText("@makeupbymira")).toBeTruthy();
  expect(screen.getByText("@hairbyarjun")).toBeTruthy();
  expect(document.querySelectorAll(".au-onbLaneAva").length).toBe(2);
});

it("falls back to decorative tiles when no creators exist", () => {
  render(<WelcomeScreen onStart={vi.fn()} />);
  expect(document.querySelectorAll(".au-onbLane--cre").length).toBe(0);
  expect(document.querySelectorAll(".au-onbLane:not(.au-onbLane--cre)").length).toBe(3);
});
