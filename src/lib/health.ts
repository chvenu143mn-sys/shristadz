export type HealthPing = () => Promise<{ error: { message?: string } | null }>;

export async function checkLive() {
  return { ok: true, uptimeSeconds: Math.floor(process.uptime()) };
}

export async function checkReadiness(deps: { ping: HealthPing }) {
  try {
    const result = await deps.ping();
    const ok = !result.error;
    return {
      ok,
      checks: { db: { ok, detail: result.error?.message } },
    };
  } catch (error) {
    return {
      ok: false,
      checks: { db: { ok: false, detail: error instanceof Error ? error.message : "Readiness check failed" } },
    };
  }
}
