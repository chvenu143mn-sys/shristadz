import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Legal & Policies",
    template: "%s | Getnayi",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-bg text-ink">
      <div className="mx-auto w-full max-w-[720px]">{children}</div>
    </div>
  );
}
