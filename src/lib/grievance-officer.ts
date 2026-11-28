import "server-only";
import { getContentEntries } from "@/lib/content";

/**
 * The statutory Grievance Officer block. The IT (Intermediary Guidelines)
 * Rules, 2021 require a named officer and a real postal address, so the page
 * reads both from the CMS and 404s when either is missing. Publishing
 * bracketed counsel placeholders was worse than publishing nothing.
 *
 * Keys live in `cms_content` (prefix `contact.`), so an operator fills them in
 * Admin → Content → Site settings and publishes them without a redeploy.
 */
export type GrievanceOfficer = {
  name: string;
  address: string;
  email: string;
};

const NAME_KEY = "contact.grievance_officer";
const ADDRESS_KEY = "contact.grievance_address";
const EMAIL_KEY = "contact.grievance_email";
const DEFAULT_EMAIL = "privacy@getnayi.com";

function clean(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(/\s+/g, " ").trim();
  return collapsed ? collapsed : null;
}

export async function getGrievanceOfficer(): Promise<GrievanceOfficer | null> {
  const entries = await getContentEntries([NAME_KEY, ADDRESS_KEY, EMAIL_KEY]);
  const name = clean(entries[NAME_KEY]);
  const address = clean(entries[ADDRESS_KEY]);
  if (!name || !address) return null;
  return {
    name,
    address,
    email: clean(entries[EMAIL_KEY]) ?? DEFAULT_EMAIL,
  };
}
