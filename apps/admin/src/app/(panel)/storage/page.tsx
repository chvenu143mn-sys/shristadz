import { PageHeader } from "@/components/admin/PageHeader";
import { StorageClient } from "./StorageClient";

export default function StoragePage() {
  return (
    <>
      <PageHeader title="Storage" description="Real DB size + Bunny pull zone" />
      <StorageClient />
    </>
  );
}
