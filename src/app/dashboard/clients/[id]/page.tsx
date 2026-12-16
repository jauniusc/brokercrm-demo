import { getAuthUser } from "@/lib/auth";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteClientRecord } from "../actions";
import { ClientView, clientDisplayName, type ClientViewData } from "../client-view";
import { QuickComment } from "../quick-comment";
import type { ClientClassification } from "../client-form";
import { DeleteWithCodeButton } from "../../delete-with-code-button";
import { RelatedTasksCard, type RelatedTask } from "../../tasks/related-tasks";
import { ToastForm } from "../../toast-form";
import { memberLabel } from "../../member-label";
import { signContactPhotos } from "../../contact-photo-urls";
import { formatPhone } from "@/lib/phone";
import { formatZonedDate } from "@/lib/time-zone";

// The client's name in the browser tab, to tell several open clients apart.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("clients")
    .select("first_name, last_name, company_name")
    .eq("id", id)
    .maybeSingle();
  const name = data
    ? [data.first_name, data.last_name].filter(Boolean).join(" ") || data.company_name
    : null;
  return { title: name || "Kontaktas" };
}

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect(`/login?redirect=/dashboard/clients/${id}`);

  // The tasks don't wait for the client row — row-level security already
  // limits both to what this user may see.
  const [{ data: client }, { data: relatedTaskRows }, { data: threadRows }] = await Promise.all([
    supabase
      .from("clients")
      .select(
        "id, created_by, client_types, first_name, last_name, phone, email, address, company_name, position, birthday, comment, groups, shared_with, classification, photo_path",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("tasks")
      .select("id, title, status, priority, start_time, end_time, description, location")
      .eq("client_id", id)
      .order("start_time"),
    // The old separate comment thread, now folded into the one comment.
    supabase
      .from("comments")
      .select("id, body, created_at, created_by")
      .eq("entity_type", "client")
      .eq("entity_id", id)
      .order("created_at"),
  ]);

  if (!client) notFound();

  const relatedTasks: RelatedTask[] = relatedTaskRows ?? [];

  const isCreator = client.created_by === user.id;
  const isSharedWithMe = ((client.shared_with as string[] | null) ?? []).includes(user.id);
  const name = clientDisplayName(client);

  // Someone other than the creator only gets here through sharing, or as
  // the owner (who sees every client) — show whose client it is.
  const threadAuthorIds = Array.from(
    new Set((threadRows ?? []).map((r) => r.created_by as string | null).filter((v): v is string => Boolean(v))),
  );

  const [contactPhotos, { data: creatorProfile }, { data: threadAuthors }] = await Promise.all([
    signContactPhotos(supabase, [client.photo_path as string | null]),
    !isCreator && client.created_by
      ? supabase
          .from("profiles")
          .select("email, full_name")
          .eq("id", client.created_by)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    threadAuthorIds.length
      ? supabase.from("profiles").select("id, email, full_name").in("id", threadAuthorIds)
      : Promise.resolve({ data: [] as { id: string; email: string; full_name: string | null }[] }),
  ]);

  // Thread notes the comment doesn't contain yet, in the same
  // "date · author: text" form the migration writes them in.
  const authorById = new Map((threadAuthors ?? []).map((a) => [a.id as string, a]));
  const currentComment = (client.comment as string | null) ?? "";
  const earlierNotes = (threadRows ?? [])
    .filter((r) => !currentComment.includes(r.body as string))
    .map((r) => {
      const author = r.created_by ? authorById.get(r.created_by as string) : undefined;
      return {
        id: r.id as string,
        text: `${formatZonedDate(r.created_at as string)} · ${
          author ? memberLabel(author.full_name, author.email) : "Kolega"
        }: ${r.body as string}`,
      };
    });
  const photoUrl = client.photo_path
    ? (contactPhotos.get(client.photo_path as string) ?? null)
    : null;

  const viewData: ClientViewData = {
    ...client,
    classification: client.classification as ClientClassification,
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <Link
          href="/dashboard/clients"
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į kontaktus
        </Link>

        {isCreator ? (
          <div className="flex shrink-0 gap-2">
            <Link
              href={`/dashboard/clients/${client.id}/edit`}
              className="btn-secondary"
            >
              Redaguoti
            </Link>

            <ToastForm action={deleteClientRecord}>
              <input type="hidden" name="client_id" value={client.id} />
              <DeleteWithCodeButton
                confirmText={`Bus negrįžtamai ištrintas klientas „${name}" ir jo istorija.`}
                confirmValue={name}
                className="btn-danger"
              >
                Pašalinti
              </DeleteWithCodeButton>
            </ToastForm>
          </div>
        ) : (
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="badge bg-navy-100 text-navy-800">
              {isSharedWithMe ? "Pasidalinta su tavimi" : "Agentūros klientas"}
            </span>
            <span className="text-xs text-navy-950/50">
              Brokeris:{" "}
              {creatorProfile
                ? memberLabel(creatorProfile.full_name, creatorProfile.email)
                : "buvęs narys"}
            </span>
          </div>
        )}
      </div>

      <ClientView
        client={viewData}
        photoUrl={photoUrl}
        shareHref={`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(
          `Kontaktas: ${name}`,
        )}&body=${encodeURIComponent(
          [
            name,
            client.company_name ? String(client.company_name) : null,
            client.phone ? `Tel.: ${formatPhone(client.phone as string)}` : null,
            client.email ? `El. paštas: ${client.email}` : null,
            client.address ? `Adresas: ${client.address}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
        )}`}
      />

      {/* Rewritten right here after a call — no need to open the form. */}
      <QuickComment
        clientId={client.id as string}
        comment={(client.comment as string | null) ?? null}
        canEdit={isCreator}
        earlier={earlierNotes}
      />

      <RelatedTasksCard tasks={relatedTasks} />
    </div>
  );
}
