import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MinorConfirmation } from "./MinorConfirmation";

vi.mock("@/providers/consent-context", () => ({
  ConsentContext: { Provider: ({ children }: { children: React.ReactNode }) => children },
}));

describe("MinorConfirmation", () => {
  it("renders nothing for adults (no minor prop)", () => {
    const { container } = render(<MinorConfirmation value={false} onChange={() => {}} />);
    expect(container.querySelector("input[type='checkbox']")).toBeNull();
  });

  it("renders the guardian checkbox when the server-computed minor flag is true", () => {
    render(<MinorConfirmation value={false} onChange={() => {}} minor />);
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeInTheDocument();
    expect(screen.getByText(/parent or guardian/i)).toBeInTheDocument();
  });

  it("reports check state through onChange", () => {
    const onChange = vi.fn();
    render(<MinorConfirmation value={false} onChange={onChange} minor />);
    screen.getByRole("checkbox").click();
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
