export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startObservability } = await import("./lib/observability");
    startObservability();
  }
}
