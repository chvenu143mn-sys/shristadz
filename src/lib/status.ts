import { checkReadiness, type HealthPing } from "./health";

type ReadinessResult = { ok: boolean; checks?: Record<string, unknown> };

export type PublicStatus = {
  status: "operational" | "degraded";
  generatedAt: string;
};

export async function getPublicStatus(
  deps: { ready?: () => Promise<ReadinessResult>; maintenance?: boolean; ping?: HealthPing } = {},
): Promise<PublicStatus> {
  const ready = deps.ready ?? (() => deps.ping
    ? checkReadiness({ ping: deps.ping })
    : Promise.resolve({ ok: false }));
  const result = await ready().catch(() => ({ ok: false }));
  return {
    status: result.ok && !deps.maintenance ? "operational" : "degraded",
    generatedAt: new Date().toISOString(),
  };
}
