"use client";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Wrench } from "lucide-react";
import { BrandFeaturesToggle } from "./BrandFeaturesToggle";

export default function AdminSettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Real AppSetting — no mock" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-2 text-body font-semibold text-ink">Site content</h2>
        <p className="pb-4 text-label text-ink-2">
          Global site text is managed in CMS → Site settings.
        </p>
        <Link href="/content">
          <Button size="sm" variant="secondary">Open Site settings</Button>
        </Link>
      </section>

      <BrandFeaturesToggle />

      <section className="mt-4 rounded-rmd border border-like/30 bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Danger zone</h2>
        <div className="flex flex-wrap gap-2">
          <Link href="/maintenance">
            <Button variant="secondary" size="sm">
              <Wrench size={15} /> Maintenance mode
            </Button>
          </Link>
        </div>
      </section>
    </>
  );
}
