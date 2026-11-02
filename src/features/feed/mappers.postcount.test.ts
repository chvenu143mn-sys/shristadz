import { describe, it, expect } from "vitest";
import { apiCreator, apiBrandCard } from "./mappers";

describe("postCount mapping", () => {
  it("maps RPC videoCount to Creator.postCount", () => {
    const c = apiCreator({ id: "u1", username: "priya", videoCount: 42 });
    expect(c.postCount).toBe(42);
  });

  it("maps RPC videoCount to Brand.postCount", () => {
    const b = apiBrandCard({ id: "b1", username: "cerave", videoCount: 17 });
    expect(b.postCount).toBe(17);
  });

  it("leaves postCount undefined when the RPC payload has no videoCount", () => {
    expect(apiCreator({ id: "u1", username: "priya" }).postCount).toBeUndefined();
    expect(apiBrandCard({ id: "b1", username: "cerave" }).postCount).toBeUndefined();
  });
});
