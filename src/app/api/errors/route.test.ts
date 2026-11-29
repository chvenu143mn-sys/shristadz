import { describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/error-reporting", () => ({
  reportClientError: vi.fn(),
}));

import { reportClientError } from "@/lib/error-reporting";

const report = vi.mocked(reportClientError);

describe("POST /api/errors", () => {
  it("returns 202 without waiting for slow reporting delivery", async () => {
    let release: (() => void) | undefined;
    report.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve({ reported: true });
    }));
    const request = new Request("https://example.test/api/errors", {
      method: "POST",
      headers: { "content-type": "application/json", "x-gn-rid": "header-rid" },
      body: JSON.stringify({ message: "boom", requestId: "body-rid" }),
    });

    const response = await POST(request);

    expect(response.status).toBe(202);
    expect(report.mock.calls[0]?.[1]).toBe("header-rid");
    expect(release).toBeTypeOf("function");
    release?.();
  });

  it("swallows reporting rejection", async () => {
    report.mockRejectedValue(new Error("transport down"));
    const request = new Request("https://example.test/api/errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "boom" }),
    });
    await expect(POST(request)).resolves.toMatchObject({ status: 202 });
  });
});
