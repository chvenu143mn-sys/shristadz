import { noindexMetadata } from "@/lib/seo";

import { EditProfileClient } from "./EditProfileClient";

export const metadata = noindexMetadata("Edit profile");

export default function EditProfilePage() {
  return <EditProfileClient />;
}
