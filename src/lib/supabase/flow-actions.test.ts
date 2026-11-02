import { beforeEach, expect, it, vi } from "vitest";
import { completeOnboarding } from "./flow-actions";

const { rpcMock, revalidateMock, stateMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(async (..._args: unknown[]) => ({ error: null })),
  revalidateMock: vi.fn(),
  stateMock: vi.fn(async () => ({ status: "ONBOARDING_COMPLETE" })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: rpcMock }),
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidateMock }));
vi.mock("@/lib/flow/server", () => ({ getFlowState: stateMock }));

beforeEach(() => {
  rpcMock.mockClear();
});

it("sends only executable category slugs through p_categories", async () => {
  await completeOnboarding(undefined, "ananya", undefined, ["skincare", "<script>", "", "makeup"]);
  expect(rpcMock).toHaveBeenCalledOnce();
  expect(rpcMock.mock.calls[0]?.[1]).toEqual({
    p_profile: undefined,
    p_username: "ananya",
    p_content_preferences: undefined,
    p_categories: ["skincare", "makeup"],
  });
});

it("omits p_categories when empty or invalid", async () => {
  await completeOnboarding(undefined, undefined, undefined, []);
  expect(rpcMock).toHaveBeenCalledOnce();
  const args = rpcMock.mock.calls[0]?.[1] as Record<string, unknown>;
  expect("p_categories" in args).toBe(false);
  expect(args.p_profile).toBeUndefined();
  expect(args.p_content_preferences).toBeUndefined();
});
