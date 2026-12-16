import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { DOCUMENT_LABELS } from "../listings/document-constants";
import type { DocumentRow } from "./documents-hub-manager";
import type { RequestTemplate } from "./templates-library";
import type { MunicipalityContact } from "./municipality-contacts-manager";
import { DocumentsTabs } from "./documents-tabs";
import { selectInChunks } from "@/lib/supabase/batch-queries";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
type StoredFile = { bucket_id: string; name: string; updated_at: string | null };

async function signedUrlsByPath(
  supabase: SupabaseServerClient,
  bucket: string,
  paths: string[],
): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
  return Object.fromEntries(
    (data ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl]] : [])),
  );
}

// Uploads are stored as "<timestamp>-<file name>" so versions never clash.
const withoutUploadPrefix = (fileName: string) => fileName.replace(/^\d+-/, "");

export const metadata = { title: "Dokumentai" };

export default async function DocumentsHubPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/documents");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Dokumentai</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti dokumentus.
        </p>
      </div>
    );
  }

  // One query returns every listing document and task attachment this user
  // may open — the storage policies decide which — instead of listing
  // Storage folder by folder for every listing and task.
  const [{ data: fileRows }, { data: templateRows }, { data: contactRows }] = await Promise.all([
    supabase.rpc("list_visible_documents"),
    supabase
      .from("request_templates")
      .select("id, title, body, category, created_by")
      .order("created_at", { ascending: false }),
    supabase
      .from("municipality_contacts")
      .select("id, municipality, department, contact_name, email, phone, notes, created_by")
      .order("municipality"),
  ]);
  // A document an editor deleted sits in the listing's owner-only _trash
  // folder until the owner restores or purges it — not a live document.
  const files = ((fileRows ?? []) as StoredFile[]).filter((f) => !f.name.includes("/_trash/"));

  const listingFiles = files.filter((f) => f.bucket_id === "listing-documents");
  const taskFiles = files.filter((f) => f.bucket_id === "task-attachments");
  const folderId = (name: string) => name.split("/")[1];

  const listingIds = Array.from(new Set(listingFiles.map((f) => folderId(f.name))));
  const taskIds = Array.from(new Set(taskFiles.map((f) => folderId(f.name))));

  const [{ data: listingRows }, { data: taskRows }, listingUrls, taskUrls] = await Promise.all([
    selectInChunks(listingIds, (chunk) => supabase.from("listings").select("id, title").in("id", chunk)),
    selectInChunks(taskIds, (chunk) => supabase.from("tasks").select("id, title").in("id", chunk)),
    signedUrlsByPath(supabase, "listing-documents", listingFiles.map((f) => f.name)),
    signedUrlsByPath(supabase, "task-attachments", taskFiles.map((f) => f.name)),
  ]);

  const listingTitleById = Object.fromEntries((listingRows ?? []).map((l) => [l.id, l.title as string]));
  const taskTitleById = Object.fromEntries((taskRows ?? []).map((t) => [t.id, t.title as string]));

  const categoryLabels = DOCUMENT_LABELS;

  const listingDocRows: DocumentRow[] = listingFiles.map((file) => {
    const [, listingId, ...rest] = file.name.split("/");
    const storedName = rest[rest.length - 1];
    // Newer uploads: "<category>/<timestamp>-<file>"; older: "<category>.<ext>".
    const isVersioned = rest.length > 1;
    const category = isVersioned ? rest[0] : storedName.split(".")[0];
    const fileName = isVersioned ? withoutUploadPrefix(storedName) : storedName;

    return {
      id: `listing:${file.name}`,
      fileName,
      label: `${categoryLabels[category] ?? category} · ${fileName}`,
      url: listingUrls[file.name] ?? null,
      updatedAt: file.updated_at,
      sourceLabel: listingTitleById[listingId] ?? "NT objektas",
      sourceHref: `/dashboard/listings/${listingId}`,
      commentEntityId: `${listingId}:${category}`,
    };
  });

  const taskDocRows: DocumentRow[] = taskFiles.map((file) => {
    const taskId = folderId(file.name);
    return {
      id: `task:${file.name}`,
      fileName: withoutUploadPrefix(file.name.split("/").pop() ?? file.name),
      label: null,
      url: taskUrls[file.name] ?? null,
      updatedAt: file.updated_at,
      sourceLabel: taskTitleById[taskId] ?? "Užduotis",
      sourceHref: `/dashboard/tasks/${taskId}`,
      commentEntityId: file.name,
    };
  });

  const allDocuments = [...listingDocRows, ...taskDocRows].sort((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
  );

  const templates: RequestTemplate[] = templateRows ?? [];

  const contacts: MunicipalityContact[] = contactRows ?? [];

  const initialTab =
    tab === "sablonai" || tab === "savivaldybes" ? tab : "dokumentai";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">Dokumentai</h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Dokumentai, prašymų šablonai ir savivaldybių kontaktai — vienoje vietoje.
        </p>
      </div>

      <DocumentsTabs
        documents={allDocuments}
        templates={templates}
        contacts={contacts}
        currentUserId={user.id}
        isOwner={profile.role === "owner"}
        initialTab={initialTab}
      />
    </div>
  );
}
