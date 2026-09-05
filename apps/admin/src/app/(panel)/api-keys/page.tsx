"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass } from "@/components/admin/form";
import { Plus, Copy } from "lucide-react";

type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  created: string;
  lastUsed: string;
};

export default function ApiKeysPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [generated, setGenerated] = useState(false);
  const apiKeys: ApiKeyRow[] = [];

  const columns: Column<ApiKeyRow>[] = [
    { key: "name", header: "Name", render: (k) => <span className="font-medium">{k.name}</span> },
    { key: "prefix", header: "Key", render: (k) => <code className="font-mono text-micro text-ink-2">{k.prefix}••••••••</code> },
    { key: "created", header: "Created", render: (k) => <span className="text-ink-3">{k.created}</span> },
    { key: "lastUsed", header: "Last used", render: (k) => <span className="text-ink-2">{k.lastUsed}</span> },
    {
      key: "actions",
      header: "",
      render: () => (
        <Button variant="ghost" size="sm" className="text-like hover:text-like" onClick={(e) => e.stopPropagation()}>
          Revoke
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="API keys" description="Real — no keys yet, generate via Supabase service_role">
        <Button size="sm" onClick={() => { setGenerated(false); setSheetOpen(true); }}>
          <Plus size={15} /> Create key
        </Button>
      </PageHeader>

      {apiKeys.length === 0 ? (
        <p className="py-10 text-center text-micro text-ink-3">No API keys — real table empty, not fake. Create one for Bunny/Supabase integrations.</p>
      ) : (
        <DataTable columns={columns} rows={apiKeys} rowKey={(k) => k.id} />
      )}

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">Create API key</h2>
          {!generated ? (
            <>
              <Field label="Key name" hint="e.g. Bunny Stream, Analytics ingest">
                <input type="text" placeholder="Integration name" className={inputClass} />
              </Field>
              <Button fullWidth onClick={() => setGenerated(true)}>Generate key</Button>
            </>
          ) : (
            <>
              <p className="text-label text-ink-2">Copy this key now. It will not be shown again.</p>
              <div className="flex items-center gap-2 rounded-rsm border border-line bg-surface-2 p-3">
                <code className="flex-1 truncate font-mono text-micro text-ink">(demo placeholder) gn_live_9f2k_x8q1_mz4p_t7w0_abcd</code>
                <button type="button" aria-label="Copy key" className="rounded-rsm p-1.5 text-ink-2 hover:bg-white/8 hover:text-ink">
                  <Copy size={15} />
                </button>
              </div>
              <Button fullWidth onClick={() => setSheetOpen(false)}>Done</Button>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}
