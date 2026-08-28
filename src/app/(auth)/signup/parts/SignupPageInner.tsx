"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreateAccount } from "./CreateAccount";
import { ForgotPassword } from "./ForgotPassword";

type Mode = "create" | "forgot";

export function SignupPageInner() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "forgot" ? "forgot" : "create");

  return mode === "create" ? (
    <CreateAccount onForgot={() => setMode("forgot")} />
  ) : (
    <ForgotPassword onBack={() => setMode("create")} />
  );
}
