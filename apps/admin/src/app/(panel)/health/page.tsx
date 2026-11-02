import { PageHeader } from "@/components/admin/PageHeader";
import { HealthClient } from "./HealthClient";

export default function HealthPage() {
  return (
    <>
      <PageHeader title="System health" description="Live status  -  DB, Auth, Redis, Bunny, API" />
      <HealthClient />
    </>
  );
}
