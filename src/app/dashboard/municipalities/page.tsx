import { redirect } from "next/navigation";

// Savivaldybės (municipality contacts + request templates) merged into the
// Dokumentai page as tabs — keep this route alive as a redirect for any
// bookmarks/links pointing at the old location.
export default function MunicipalitiesPage() {
  redirect("/dashboard/documents?tab=savivaldybes");
}
