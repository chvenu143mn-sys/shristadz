export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let captured: BeforeInstallPromptEvent | null = null;

export function startInstallPromptCapture() {
  const handler = (event: Event) => {
    event.preventDefault();
    captured = event as BeforeInstallPromptEvent;
  };
  window.addEventListener("beforeinstallprompt", handler);
  return () => window.removeEventListener("beforeinstallprompt", handler);
}

export function getCapturedInstallPromptEvent() {
  return captured;
}
