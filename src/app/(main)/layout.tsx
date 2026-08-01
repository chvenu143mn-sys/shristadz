import { BottomNav } from "@/components/navigation/BottomNav";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[100dvh] bg-bg text-white">
      <div className="mx-auto w-full max-w-[520px] lg:max-w-[960px]">
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
