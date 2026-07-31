import { cn } from "@/utils/cn";

type StatCardProps = {
  label: string;
  value: string;
  delta?: string;
  up?: boolean;
  className?: string;
};

export function StatCard({ label, value, delta, up, className }: StatCardProps) {
  return (
    <div className={cn("rounded-rmd border border-line bg-surface p-4", className)}>
      <p className="text-micro text-ink-2">{label}</p>
      <p className="pt-1.5 text-title font-bold text-ink">{value}</p>
      {delta && (
        <p className={cn("pt-1 text-micro font-medium", up ? "text-emerald-400" : "text-like")}>
          {delta}
        </p>
      )}
    </div>
  );
}
