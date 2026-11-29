import { routeAlert, type AlertPayload, type AlertResult } from "./alert-routing";

type AlertRouter = typeof routeAlert;

// `process.env` and the test doubles both end up here, so the index signature
// has to admit the injected router alongside ordinary string settings.
type ErrorReportEnv = {
  [key: string]: string | undefined | AlertRouter;
  routeAlert?: AlertRouter;
};

export type ErrorReportResult = { reported: true } | { reported: false; reason: string };

export async function reportClientError(
  input: { message: string; stack?: string; url?: string },
  requestId: string | undefined,
  env: ErrorReportEnv = process.env,
): Promise<ErrorReportResult> {
  if (env.ERROR_REPORTING_ENABLED !== "1") return { reported: false, reason: "disabled" };
  const { routeAlert: injected, ...settings } = env;
  const send = injected ?? routeAlert;

  // `routeAlert` reads only string settings, so the injected function must not
  // travel inside the env it is handed.
  const stringEnv: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(settings)) {
    if (typeof value === "string") stringEnv[key] = value;
  }

  const payload: AlertPayload = {
    severity: "warning",
    summary: input.message,
    details: { requestId, url: input.url, stack: input.stack },
  };
  const routingEnv = stringEnv.ERROR_REPORTING_WEBHOOK_URL
    ? { ...stringEnv, ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: stringEnv.ERROR_REPORTING_WEBHOOK_URL }
    : stringEnv;
  const result: AlertResult = await send(payload, routingEnv);
  return result.sent ? { reported: true } : { reported: false, reason: result.reason };
}
