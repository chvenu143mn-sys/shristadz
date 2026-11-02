import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import IntentScreen from "./IntentScreen";

it("renders the VIP summary with handle, chips and default-selected mode", () => {
  render(<IntentScreen tunedFor={["Skincare", "Makeup"]} handle="ananya" selected="user" onSelect={vi.fn()} />);
  expect(screen.getByText("Your personalized discovery feed:")).toBeTruthy();
  expect(screen.getByText("@ananya")).toBeTruthy();
  expect(screen.getByText("Skincare")).toBeTruthy();
  expect(screen.getByText("Explore & discover deals")).toBeTruthy();
  expect(document.querySelector(".au-onbMode--sel")).toBeTruthy();
});

it("renders fallback copy and suppresses the VIP card when nothing selected", () => {
  render(<IntentScreen tunedFor={[]} handle="ananya" selected="user" onSelect={vi.fn()} />);
  expect(screen.getByText("Your feed is ready to explore.")).toBeTruthy();
  expect(document.querySelector(".au-onbVip")).toBeNull();
});

it("emits selection changes from the mode pills", () => {
  const onSelect = vi.fn();
  render(<IntentScreen tunedFor={[]} handle="ananya" selected="user" onSelect={onSelect} />);
  fireEvent.click(screen.getByRole("button", { name: /Create & earn/ }));
  expect(onSelect).toHaveBeenCalledWith("creator");
});
