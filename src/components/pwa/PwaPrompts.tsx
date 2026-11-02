"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { startInstallPromptCapture } from "./install-prompt-event";

const InstallPrompt = dynamic(
  () => import("./InstallPrompt").then((m) => m.InstallPrompt),
  { ssr: false }
);

const PushPrompt = dynamic(
  () => import("./PushPrompt").then((m) => m.PushPrompt),
  { ssr: false }
);

export function PwaPrompts() {
  useEffect(() => startInstallPromptCapture(), []);

  return (
    <>
      <InstallPrompt />
      <PushPrompt />
    </>
  );
}
