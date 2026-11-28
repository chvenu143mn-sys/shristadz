import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CreatorTrustDrawer } from "./CreatorTrustDrawer";

vi.mock("@/lib/ui/Sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null,
}));

type FetchResponse = {
  ok: boolean;
  json: () => Promise<unknown>;
};

describe("CreatorTrustDrawer", () => {
  let requests: Map<string, (response: FetchResponse) => void>;

  beforeEach(() => {
    requests = new Map();
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const creatorId = String(input).match(/users\/([^/]+)\/moderation/)?.[1];
        return new Promise<FetchResponse>((resolve) => {
          if (creatorId) requests.set(creatorId, resolve);
        });
      })
    );
  });

  it("does not show an earlier creator's response after switching creators", async () => {
    const { rerender } = render(<CreatorTrustDrawer creatorId="creator-a" onClose={() => {}} />);
    rerender(<CreatorTrustDrawer creatorId="creator-b" onClose={() => {}} />);

    await act(async () => {
      requests.get("creator-a")?.({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            user: {
              id: "creator-a",
              name: "Creator A",
              role: "CREATOR",
              plan: "FREE",
              accountStatus: "ACTIVE",
              autoPublishOverride: null,
            },
          },
        }),
      });
    });

    expect(screen.queryByText("Creator A")).not.toBeInTheDocument();
    expect(screen.getByText("Loading creator trust…")).toBeInTheDocument();
  });
});
