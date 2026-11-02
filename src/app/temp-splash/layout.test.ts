import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("/temp-splash metadata", () => {
  it("keeps the dev workbench out of search indexes", () => {
    expect(metadata.robots).toBe("noindex, nofollow");
  });
});
