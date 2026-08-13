import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { TopBar } from "./TopBar";

describe("TopBar Component", () => {
  it("renders title and back button", () => {
    render(<TopBar title="Settings" showBack />);
    expect(screen.getByText("Settings")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("fires onBack when back clicked", () => {
    const onBack = vi.fn();
    render(<TopBar title="Settings" showBack onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("hides back when showBack=false", () => {
    render(<TopBar title="Feed" />);
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
  });

  it("renders right slot actions", () => {
    render(<TopBar title="Activity" right={<button>Filter</button>} />);
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
  });

  it("shows spinner instead of right slot when loading", () => {
    render(<TopBar title="Profile" right={<button>Edit</button>} loading />);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("search variant submits value on Enter", () => {
    const onSubmit = vi.fn();
    render(
      <TopBar
        variant="search"
        search={{ value: "shoes", onChange: () => {}, onSubmit }}
      />
    );
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("shoes");
  });

  it("search variant renders input with value and clear", () => {
    const onChange = vi.fn();
    render(
      <TopBar
        variant="search"
        search={{ value: "shoes", onChange, onClear: () => {} }}
      />
    );
    expect(screen.getByRole("searchbox")).toHaveValue("shoes");
  });

  it("uses z-header and h-14 bar with bottom border", () => {
    render(<TopBar title="Settings" showBack />);
    const bar = screen.getByText("Settings").closest("header")!;
    expect(bar.className).toContain("z-header");
    expect(bar.className).toContain("h-14");
    expect(bar.className).toContain("border-b");
  });

  it("combines back, title and right slot together", () => {
    render(
      <TopBar title="Following" showBack onBack={() => {}} right={<span>12</span>} />
    );
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByText("Following")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });
});
