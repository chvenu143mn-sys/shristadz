import { redirect } from "next/navigation";

export default function SearchRedirect() {
  const qs = typeof window === "undefined" ? "" : window.location.search;
  redirect(`/search/results${qs}`);
}
