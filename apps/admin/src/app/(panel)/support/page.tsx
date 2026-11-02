"use client";

import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { LifeBuoy } from "lucide-react";

// There is no ticket store. Getnayi has no support-desk table, no inbound
// mail parsing and no thread model, so there is nothing for this panel to
// list  -  the table, detail sheet and reply composer that used to live here
// could never fire.
//
// Real inbound signals land in two live consoles:
//   /reports    -  Report rows (spam, abuse, copyright, …)
//   /waitlist   -  waitlist signups
// Direct support email goes to support@getnayi.com via /api/feedback.
export default function SupportPage() {
  return (
    <>
      <PageHeader title="Support tickets" description="Not available  -  Getnayi has no ticket store" />
      <div className="flex flex-col items-center gap-3 rounded-rmd border border-line bg-surface px-6 py-14 text-center">
        <LifeBuoy size={32} strokeWidth={1.5} className="text-ink-3" aria-hidden />
        <h2 className="text-body font-semibold text-ink">No ticket queue</h2>
        <p className="max-w-md text-micro text-ink-2">
          Nothing is filed here: there is no support table, no inbound mailbox and no thread state,
          so a ticket list would always be empty and a reply could never be sent.
        </p>
        <p className="max-w-md text-micro text-ink-3">
          User reports are triaged in{" "}
          <Link href="/reports" className="text-accent hover:underline">
            Reports
          </Link>
          . Anything emailed to support@getnayi.com arrives through the feedback form.
        </p>
      </div>
    </>
  );
}
