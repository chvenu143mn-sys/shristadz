import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type PageHeaderProps = {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  children?: React.ReactNode;
};

export function PageHeader({ title, description, back, children }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-6">
      {back && (
        <Link
          href={back.href}
          className="inline-flex w-full items-center gap-1.5 text-label text-ink-2 hover:text-ink"
        >
          <ArrowLeft size={15} /> {back.label}
        </Link>
      )}
      <div>
        <h1 className="text-title font-bold text-ink">{title}</h1>
        {description && <p className="pt-1 text-label text-ink-2">{description}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}
