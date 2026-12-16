import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type TaskAttachment = {
  path: string;
  fileName: string;
  url: string | null;
  updatedAt: string | null;
};

export async function getTaskAttachments(
  supabase: SupabaseServerClient,
  orgId: string,
  taskId: string,
): Promise<TaskAttachment[]> {
  const { data: files } = await supabase.storage
    .from("task-attachments")
    .list(`${orgId}/${taskId}`);

  const found = (files ?? []).filter((file) => file.id !== null);
  if (found.length === 0) return [];

  const paths = found.map((file) => `${orgId}/${taskId}/${file.name}`);
  // One request for every file instead of one per attachment.
  const { data: signed } = await supabase.storage.from("task-attachments").createSignedUrls(paths, 3600);
  const urlByPath = new Map(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl] as const] : [])),
  );

  return found.map((file, i) => ({
    path: paths[i],
    fileName: file.name,
    url: urlByPath.get(paths[i]) ?? null,
    updatedAt: (file.updated_at as string | null) ?? null,
  }));
}
