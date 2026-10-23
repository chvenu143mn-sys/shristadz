import { render, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import OnboardingShell from "./OnboardingShell";

it("stacks topbar and progress as sibling block rows, never overlapping", () => {
  render(
    <OnboardingShell step={2} showBack onBack={() => {}} onSkip={() => {}} footer={<div>foot</div>}>
      <p>content</p>
    </OnboardingShell>,
  );
  const top = document.querySelector(".au-onbTop");
  const progress = document.querySelector(".au-onbProgressRow");
  expect(top).toBeTruthy();
  expect(progress).toBeTruthy();
  expect((progress as Element).parentElement === (top as Element).parentElement).toBe(true);
  expect(document.querySelector(".au-onbBarFill")?.textContent).toBe("");
  const back = top?.querySelector(".au-onbBack");
  const skip = top?.querySelector(".au-onbSkip");
  expect(back?.textContent).toBe("Back");
  expect(skip?.textContent).toBe("Skip");
  expect(document.querySelector(".au-onbTopCt")?.textContent).toBe("Step 2 of 4");
});

it("hides Back on step 1 and keeps step count text", () => {
  render(
    <OnboardingShell step={1} onSkip={() => {}} footer={null}>
      <p>x</p>
    </OnboardingShell>,
  );
  expect(document.querySelector(".au-onbBack")).toBeNull();
  expect(document.querySelector(".au-onbSpacer")).toBeTruthy();
  expect(document.querySelector(".au-onbStepCount")?.textContent).toBe("1/4");
});

it("wires skip and back to handlers", () => {
  const onSkip = vi.fn();
  const onBack = vi.fn();
  render(
    <OnboardingShell step={3} showBack onBack={onBack} onSkip={onSkip} footer={null}>
      <p>x</p>
    </OnboardingShell>,
  );
  fireEvent.click(document.querySelector(".au-onbSkip") as Element);
  fireEvent.click(document.querySelector(".au-onbBack") as Element);
  expect(onSkip).toHaveBeenCalledOnce();
  expect(onBack).toHaveBeenCalledOnce();
});
