export type HealthPing = () => Promise<{ error: { message?: string } | null }>;

export async function checkLive() {
  return { ok: true, uptimeSeconds: Math.floor(process.uptime()) };
}

export async function checkReadiness(deps: { ping: HealthPing }) {
  const result = await deps.ping();
  const ok = !result.error;
  return {
    ok,
    checks: { db: { ok, detail: result.error?.message } },
  };
}
