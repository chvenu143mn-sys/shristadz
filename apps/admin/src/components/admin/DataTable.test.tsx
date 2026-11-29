import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable, type Column } from "./DataTable";

type Row = { id: string; name: string; score: number | null };

const rows: Row[] = [
  { id: "b", name: "beta", score: 20 },
  { id: "a", name: "Alpha", score: 5 },
  { id: "c", name: "gamma", score: null },
];

const columns: Column<Row>[] = [
  { key: "name", header: "Name", sortValue: (r) => r.name, render: (r) => r.name },
  { key: "score", header: "Score", sortValue: (r) => r.score, render: (r) => String(r.score) },
  { key: "plain", header: "Plain", render: (r) => r.id },
];

function bodyOrder() {
  const [, tbody] = screen.getAllByRole("rowgroup");
  return within(tbody)
    .getAllByRole("row")
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);
}

describe("DataTable sorting", () => {
  it("exposes aria-sort only on sortable columns", () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />);

    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute("aria-sort", "none");
    expect(screen.getByRole("columnheader", { name: "Plain" })).not.toHaveAttribute("aria-sort");
  });

  it("cycles ascending, descending, then back to the original order", () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />);

    const button = screen.getByRole("button", { name: /Sort by Name/i });
    expect(bodyOrder()).toEqual(["beta", "Alpha", "gamma"]);

    fireEvent.click(button);
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute("aria-sort", "ascending");
    expect(bodyOrder()).toEqual(["Alpha", "beta", "gamma"]);

    fireEvent.click(button);
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute("aria-sort", "descending");
    expect(bodyOrder()).toEqual(["gamma", "beta", "Alpha"]);

    fireEvent.click(button);
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute("aria-sort", "none");
    expect(bodyOrder()).toEqual(["beta", "Alpha", "gamma"]);
  });

  it("keeps missing values last in both directions", () => {
    render(<DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />);

    const button = screen.getByRole("button", { name: /Sort by Score/i });

    fireEvent.click(button);
    expect(bodyOrder()).toEqual(["Alpha", "beta", "gamma"]);

    fireEvent.click(button);
    expect(bodyOrder()).toEqual(["beta", "Alpha", "gamma"]);
  });
});
