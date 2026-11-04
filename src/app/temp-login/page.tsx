import { headers } from "next/headers";
import { TempLoginPreview, type AuthVariant } from "./TempLoginPreview";

export const dynamic = "force-dynamic";

const VARIANTS: AuthVariant[] = [
  "login",
  "login-otp",
  "signup",
  "forgot",
  "reset",
  "verify",
  "email-verified",
  "pending",
  "reactivate",
  "delete",
  "mfa",
  "admin-login",
  "staff-otp",
  "admin-mfa",
  "admin-gate",
];

export default async function TempLoginPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const headerList = await headers();
  const userAgent = headerList.get("user-agent") || "";
  const isMobileUa = /iPhone|iPad|iPod|Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);

  const forcedView = typeof params.view === "string" ? params.view.toLowerCase() : undefined;
  const initialDevice: "mobile" | "desktop" =
    forcedView === "mobile"
      ? "mobile"
      : forcedView === "desktop"
      ? "desktop"
      : isMobileUa
      ? "mobile"
      : "desktop";

  const forcedVariant =
    typeof params.variant === "string" && VARIANTS.includes(params.variant as AuthVariant)
      ? (params.variant as AuthVariant)
      : "login";

  return <TempLoginPreview initialDevice={initialDevice} initialVariant={forcedVariant} />;
}
