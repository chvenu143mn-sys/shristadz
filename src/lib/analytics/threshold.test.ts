import { describe, it, expect } from "vitest";
import { groupRare } from "./threshold";

describe("groupRare", () => {
  it("keeps rows at or above the floor and folds the rest into Other", () => {
    const rows = groupRare(
      [
        { source: "feed", value: 6 },
        { source: "search", value: 4 },
      ],
      "source",
      [],
      5
    );
    expect(rows).toEqual([
      { source: "feed", value: 6, label: "feed" },
      { value: 4, label: "Other" },
    ]);
  });

  it("returns [] for empty input", () => {
    expect(groupRare<{ source: string; value: number }>([], "source", [], 5)).toEqual([]);
  });

  it("folds everything when all rows are below the floor", () => {
    const rows = groupRare(
      [
        { source: "a", value: 2 },
        { source: "b", value: 3 },
      ],
      "source",
      [],
      5
    );
    expect(rows).toEqual([{ label: "Other", value: 5 }]);
  });

  it("sums extra numeric fields into the Other row", () => {
    const rows = groupRare(
      [
        { name: "Food", value: 20, storeClicks: 3, watchSec: 100 },
        { name: "Tech", value: 2, storeClicks: 1, watchSec: 5 },
        { name: "DIY", value: 1, storeClicks: 0, watchSec: 3 },
      ],
      "name",
      ["storeClicks", "watchSec"],
      5
    );
    const other = rows.find((r) => r.label === "Other");
    expect(other).toMatchObject({ value: 3, storeClicks: 1, watchSec: 8 });
    expect(rows.filter((r) => r.label !== "Other")).toHaveLength(1);
  });

  it("sorts by value descending", () => {
    const rows = groupRare(
      [
        { source: "small-but-big", value: 9 },
        { source: "big", value: 12 },
        { source: "tiny", value: 1 },
      ],
      "source",
      [],
      5
    );
    expect(rows.map((r) => r.value)).toEqual([12, 9, 1]);
  });
});
