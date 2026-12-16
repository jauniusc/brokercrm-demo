import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  deleteListing,
  generatePublicLink,
  getOrigin,
  revokePublicLink,
  updateListingEditors,
  updateListingStatus,
} from "../actions";
import { ConfirmSubmitButton } from "../confirm-submit-button";
import { DeleteWithCodeButton } from "../../delete-with-code-button";
import { CopyLinkButton } from "../copy-link-button";
import { getListingImages } from "../get-listing-images";
import { ListingView, formatLocation } from "../listing-view";
import { ListingGallery } from "../listing-gallery";
import { getOrgMembers } from "../../get-org-members";
import { OrgMembersPicker } from "../../org-members-picker";
import { ToastForm } from "../../toast-form";
import { RelatedTasksCard, type RelatedTask } from "../../tasks/related-tasks";
import { ListingDocumentsManager } from "../listing-documents-manager";
import { FlyerPanel } from "../flyer-panel";
import {
  DOCUMENT_CATEGORIES,
  EXTRA_DOCUMENT_CATEGORIES,
  LEGACY_DOCUMENT_CATEGORIES,
  type DocumentLink,
} from "../document-constants";
import {
  ListingCommissionCard,
  ListingContactsCard,
  type ListingContact,
  type ListingDealRow,
} from "../listing-side-cards";
import { getListingDocuments, getListingDocumentTrash } from "../get-listing-documents";
import { getListingImageTrash } from "../get-listing-images";
import { ListingTrash } from "../listing-trash";
import { MemberChip } from "../../avatar";
import { CreateDealButton } from "../../deals/create-deal-button";
import { matchingRequirements, type MatchRequirement } from "../../buyer-requirements/matching";
import { MarkSoldButton } from "../mark-sold-button";
import { CommentsSection } from "../../comments/comments-section";
import { ListingServiceChecklist } from "../../partners/listing-service-checklist";
import type { Partner } from "../../partners/partners-manager";
import type { LinkOption } from "../../tasks/task-constants";
import { formatZonedDate } from "@/lib/time-zone";
import { selectAllPages } from "@/lib/supabase/batch-queries";

// With fewer similar listings than this, an "average" describes one or two
// neighbours rather than the area.
const MIN_COMPARABLE_LISTINGS = 3;

// A listing with a recorded deal is off the market.
const CLOSED_STATUSES = new Set(["sold", "rented"]);

const formatWhole = (n: number) => n.toLocaleString("lt-LT", { maximumFractionDigits: 0 });

// The listing's title in the browser tab, to tell several open listings apart.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("listings").select("title").eq("id", id).maybeSingle();
  return { title: data?.title || "NT objektas" };
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const user = await getAuthUser();

  if (!user) redirect(`/login?redirect=/dashboard/listings/${id}`);

  const supabase = await createClient();

  const [profile, { data: listingRow }] = await Promise.all([
    getCurrentProfile(),
    supabase
      .from("listings")
      .select(
        "id, org_id, title, description, address, property_type, status, price, area_sqm, rooms, floor, floors_total, year_built, house_number, apartment_number, house_number_visible, apartment_number_visible, building_type, heating_types, finishing_status, window_orientation, deal_type, subtype, energy_class, country, municipality, settlement, microdistrict, street, has_elevator, is_renovated, features, extra_rooms, amenities, security_features, land_area_ares, sold_without_land, nearest_water_body, water_distance_m, water_source, has_solar_panels, public_token, created_by, editor_ids, created_at, archived_at, sold_to_client_id, sold_requirement_id, sold_commission, sold_at",
      )
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (!profile?.org_id) notFound();

  // Fetched alongside the profile rather than after it, so the organization
  // check happens here instead of in the query.
  const listing = listingRow && listingRow.org_id === profile.org_id ? listingRow : null;

  if (!listing) notFound();

  const orgId = profile.org_id as string;
  const isOwner = listing.created_by === user.id;
  // The agency owner can edit every listing and decide who else may (see
  // can_edit_listing); deleting stays with the creator.
  const isAgencyOwner = profile.role === "owner";
  const canManageEditors = isOwner || isAgencyOwner;
  const editorIds: string[] = listing.editor_ids ?? [];
  const canEdit = canManageEditors || editorIds.includes(user.id);
  const isRent = listing.deal_type === "Nuoma";

  // Compared with the agency's other active listings of the same type,
  // offered the same way (sale vs rent), in the narrowest location this
  // listing has — and per m², since a studio and a four-room flat on the
  // same street have very different total prices.
  const locationField = listing.microdistrict ? "microdistrict" : "settlement";
  const locationValue = listing.microdistrict || listing.settlement;
  const listingPricePerSqm =
    listing.price != null && listing.area_sqm
      ? Number(listing.price) / Number(listing.area_sqm)
      : null;

  const comparableQuery = (() => {
    if (!canEdit || !locationValue || listingPricePerSqm == null) return null;
    const query = supabase
      .from("listings")
      .select("price, area_sqm")
      .eq("org_id", orgId)
      .eq("property_type", listing.property_type)
      .eq("status", "active")
      .eq(locationField, locationValue)
      .neq("id", id);
    return listing.deal_type ? query.eq("deal_type", listing.deal_type) : query.is("deal_type", null);
  })();

  const none = Promise.resolve({ data: null });

  // Tasks and documents tied to a listing can reveal details about a deal
  // a broker without edit rights has no business seeing — only the owner
  // and the editors they've granted access to get these sections at all.
  // None of the queries depends on another, so they all run together.
  const [
    { data: relatedTaskRows },
    documentsResult,
    { data: requirementRows },
    { data: serviceRows },
    { data: partnerRows },
    { data: priceHistoryRows },
    { data: comparableRows },
    { data: creatorProfile },
    allImages,
    origin,
    orgMembers,
    { data: clientRows },
    trashedImages,
    trashedDocuments,
    { data: linkedClientRows },
    { data: listingDealRows },
    { data: documentLinkRows },
  ] = await Promise.all([
    canEdit
      ? supabase.from("tasks").select("id, title, status, priority, start_time, end_time, description, location").eq("listing_id", id).order("start_time")
      : none,
    canEdit ? getListingDocuments(supabase, orgId, id) : Promise.resolve(null),
    canEdit
      ? selectAllPages((from, to) =>
          supabase
            .from("buyer_requirements")
            .select(
              "id, title, status, deal_type, property_type, property_main, locations, city, district, street, area_min, area_max, price_min, price_max, client_id, clients ( first_name, last_name, company_name )",
            )
            .eq("org_id", orgId)
            .order("id")
            .range(from, to),
        )
      : none,
    canEdit
      ? supabase.from("listing_service_items").select("category, item, done, partner_id").eq("listing_id", id)
      : none,
    canEdit
      ? supabase
          .from("partners")
          .select("id, name, category, phone, email, company, notes")
          .eq("org_id", orgId)
          .order("name")
      : none,
    canEdit
      ? supabase
          .from("listing_price_history")
          .select("price, recorded_at")
          .eq("listing_id", id)
          .order("recorded_at", { ascending: true })
      : none,
    comparableQuery ?? none,
    listing.created_by
      ? supabase.from("profiles").select("id, email, full_name, avatar_url").eq("id", listing.created_by).maybeSingle()
      : none,
    getListingImages(supabase, orgId, listing.id),
    getOrigin(),
    canManageEditors
      ? getOrgMembers(supabase, orgId, user.id)
      : Promise.resolve([] as Awaited<ReturnType<typeof getOrgMembers>>),
    canEdit
      ? selectAllPages((from, to) =>
          supabase
            .from("clients")
            .select("id, first_name, last_name, company_name")
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        )
      : none,
    isAgencyOwner ? getListingImageTrash(supabase, orgId, listing.id) : Promise.resolve([]),
    isAgencyOwner ? getListingDocumentTrash(supabase, orgId, listing.id) : Promise.resolve([]),
    // The contacts tied to this object, and what it has earned so far.
    canEdit
      ? supabase
          .from("clients")
          .select("id, first_name, last_name, company_name, phone, email, client_types")
          .contains("listing_ids", [id])
      : none,
    canEdit
      ? supabase
          .from("deals")
          .select("id, client_id, deal_date, final_price, commission_amount")
          .eq("listing_id", id)
          .order("deal_date", { ascending: false })
      : none,
    // Until the links migration is applied this errors; the page then simply
    // shows no links rather than failing.
    canEdit
      ? supabase
          .from("listing_document_links")
          .select("id, category, url, label, created_at")
          .eq("listing_id", id)
          .order("created_at", { ascending: false })
      : none,
  ]);

  const relatedTasks: RelatedTask[] = relatedTaskRows ?? [];
  const documents: Awaited<ReturnType<typeof getListingDocuments>> = documentsResult ?? {};

  const documentLinks: Record<string, DocumentLink[]> = {};
  for (const row of (documentLinkRows ?? []) as {
    id: string;
    category: string;
    url: string;
    label: string | null;
    created_at: string;
  }[]) {
    (documentLinks[row.category] ??= []).push({
      id: row.id,
      category: row.category,
      url: row.url,
      label: row.label,
      createdAt: row.created_at,
    });
  }

  // The people around this object: the contacts linked to it, whoever
  // bought it, and anyone a task on it names — each listed once.
  const contactById = new Map<string, ListingContact>();

  for (const c of linkedClientRows ?? []) {
    contactById.set(c.id as string, {
      id: c.id as string,
      label: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo",
      phone: (c.phone as string | null) ?? null,
      email: (c.email as string | null) ?? null,
      types: ((c.client_types as string[] | null) ?? []),
      role: "Susietas kontaktas",
    });
  }

  const dealsOfListing: ListingDealRow[] = (listingDealRows ?? []).map(
    (d: { id: string; client_id: string | null; deal_date: string | null; final_price: number | null; commission_amount: number | null }) => ({
      id: d.id,
      date: d.deal_date,
      price: d.final_price != null ? Number(d.final_price) : null,
      commission: d.commission_amount != null ? Number(d.commission_amount) : null,
      clientLabel: null as string | null,
    }),
  );

  // Labels for the buyer and for anyone named on a task come from the same
  // contact list the page already loads for the deal picker.
  const clientLabelById = new Map<string, { label: string; phone: string | null; email: string | null }>(
    (clientRows ?? []).map((c: { id: string; first_name: string | null; last_name: string | null; company_name: string | null }) => [
      c.id,
      {
        label: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo",
        phone: null,
        email: null,
      },
    ]),
  );

  dealsOfListing.forEach((deal, index) => {
    const clientId = (listingDealRows ?? [])[index]?.client_id as string | null;
    if (!clientId) return;
    deal.clientLabel = clientLabelById.get(clientId)?.label ?? null;
    if (!contactById.has(clientId)) {
      contactById.set(clientId, {
        id: clientId,
        label: clientLabelById.get(clientId)?.label ?? "Kontaktas",
        phone: null,
        email: null,
        types: [],
        role: "Sandorio klientas",
      });
    }
  });

  if (listing.sold_to_client_id && !contactById.has(listing.sold_to_client_id as string)) {
    const id = listing.sold_to_client_id as string;
    contactById.set(id, {
      id,
      label: clientLabelById.get(id)?.label ?? "Pirkėjas",
      phone: null,
      email: null,
      types: [],
      role: "Pirkėjas",
    });
  }

  const listingContacts = Array.from(contactById.values());

  const matchedRequirements: (MatchRequirement & { clientLabel: string | null })[] = canEdit
    ? matchingRequirements(
        {
          id: listing.id,
          title: listing.title,
          deal_type: listing.deal_type,
          property_type: listing.property_type,
          price: listing.price,
          area_sqm: listing.area_sqm,
          status: listing.status,
          municipality: listing.municipality,
          settlement: listing.settlement,
          microdistrict: listing.microdistrict,
          street: listing.street,
          address: listing.address,
        },
        requirementRows ?? [],
      ).map((r) => {
        const client = (r as unknown as { clients: { first_name: string | null; last_name: string | null; company_name: string | null } | null }).clients;
        const clientLabel = client
          ? [client.first_name, client.last_name].filter(Boolean).join(" ") || client.company_name
          : null;
        return { ...r, clientLabel: clientLabel ?? null };
      })
    : [];

  // Every open requirement, so a sale can be tied to one even when the
  // object never showed up among the automatic matches.
  const allRequirements: { id: string; title: string }[] = (requirementRows ?? [])
    .filter((r: { status: string }) => r.status === "active")
    .map((r: { id: string; title: string }) => ({ id: r.id, title: r.title }));

  const serviceItems: Record<string, { done: boolean; partnerId: string | null }> = {};
  for (const row of serviceRows ?? []) {
    serviceItems[`${row.category}:${row.item}`] = { done: row.done, partnerId: row.partner_id };
  }

  const partners: Partner[] = partnerRows ?? [];
  const priceHistory: { price: number | null; recorded_at: string }[] = priceHistoryRows ?? [];

  let marketComparison: {
    count: number;
    avgPricePerSqm: number;
    listingPricePerSqm: number;
    diffPct: number;
  } | null = null;

  const pricesPerSqm = (comparableRows ?? [])
    .filter((l: { price: number | null; area_sqm: number | null }) => l.price != null && l.area_sqm && Number(l.area_sqm) > 0)
    .map((l: { price: number | null; area_sqm: number | null }) => Number(l.price) / Number(l.area_sqm));

  if (listingPricePerSqm != null && pricesPerSqm.length >= MIN_COMPARABLE_LISTINGS) {
    const avgPricePerSqm = pricesPerSqm.reduce((sum: number, v: number) => sum + v, 0) / pricesPerSqm.length;
    marketComparison = {
      count: pricesPerSqm.length,
      avgPricePerSqm,
      listingPricePerSqm,
      diffPct: ((listingPricePerSqm - avgPricePerSqm) / avgPricePerSqm) * 100,
    };
  }

  const images = allImages.filter(
    (image): image is { path: string; url: string } => image.url !== null,
  );

  const publicUrl = listing.public_token
    ? `${origin}/l/${listing.public_token}`
    : null;

  const dealClients: LinkOption[] = (clientRows ?? []).map((c: { id: string; first_name: string | null; last_name: string | null; company_name: string | null }) => ({
    id: c.id as string,
    label: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo",
  }));

  const perSqmUnit = isRent ? "€/m² per mėn." : "€/m²";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <Link
            href="/dashboard/listings"
            className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
          >
            ← Atgal į skelbimus
          </Link>

          {creatorProfile && (
            <div className="flex items-center gap-1.5 text-xs text-navy-950/50">
              <span>Sukūrė:</span>
              <MemberChip
                id={creatorProfile.id}
                email={creatorProfile.email}
                fullName={creatorProfile.full_name}
                avatarUrl={creatorProfile.avatar_url}
                size={18}
                className="font-medium text-navy-950/70"
              />
            </div>
          )}
        </div>

        {canEdit && (
          <div className="flex w-full flex-wrap justify-start gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
            {listing.status === "archived" ? (
              <ToastForm action={updateListingStatus} successMessage="Skelbimas atkurtas">
                <input type="hidden" name="listing_id" value={listing.id} />
                <input type="hidden" name="status" value="active" />
                <button type="submit" className="btn-secondary">
                  Atkurti
                </button>
              </ToastForm>
            ) : (
              <>
                {listing.status === "paused" ? (
                  <ToastForm action={updateListingStatus} successMessage="Skelbimas aktyvuotas">
                    <input type="hidden" name="listing_id" value={listing.id} />
                    <input type="hidden" name="status" value="active" />
                    <button type="submit" className="btn-secondary">
                      Aktyvuoti
                    </button>
                  </ToastForm>
                ) : listing.status === "active" ? (
                  <ToastForm action={updateListingStatus} successMessage="Skelbimas pristabdytas">
                    <input type="hidden" name="listing_id" value={listing.id} />
                    <input type="hidden" name="status" value="paused" />
                    <button type="submit" className="btn-secondary">
                      Pristabdyti
                    </button>
                  </ToastForm>
                ) : null}

                {!CLOSED_STATUSES.has(listing.status) && (
                  <MarkSoldButton
                    listingId={listing.id}
                    listingTitle={listing.title}
                    isRent={isRent}
                    clients={dealClients}
                    requirements={allRequirements}
                  />
                )}

                {!CLOSED_STATUSES.has(listing.status) && (
                  <CreateDealButton
                    defaultListingId={listing.id}
                    defaultDealType={isRent ? "rent" : "sale"}
                    listings={[]}
                    clients={dealClients}
                    label={isRent ? "Išnuomotas objektas" : "Parduotas objektas"}
                    className="btn-secondary"
                  />
                )}

                <ToastForm action={updateListingStatus} successMessage="Skelbimas archyvuotas">
                  <input type="hidden" name="listing_id" value={listing.id} />
                  <input type="hidden" name="status" value="archived" />
                  <button type="submit" className="btn-secondary">
                    Archyvuoti
                  </button>
                </ToastForm>
              </>
            )}

            <Link
              href={`/dashboard/listings/${listing.id}/edit`}
              className="btn-secondary"
            >
              Redaguoti
            </Link>

            {isOwner && (
              <ToastForm action={deleteListing} successMessage="Objektas ištrintas">
                <input type="hidden" name="listing_id" value={listing.id} />
                <DeleteWithCodeButton
                  confirmText="Bus negrįžtamai ištrintas šis skelbimas, jo nuotraukos ir dokumentai."
                  confirmValue={listing.title}
                  className="btn-danger"
                >
                  Pašalinti
                </DeleteWithCodeButton>
              </ToastForm>
            )}
          </div>
        )}
      </div>

      {canEdit ? (
        // The object on the left, everything a broker reaches for while
        // working it — papers, people, tasks, money — down the right.
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0 space-y-6">
            <ListingGallery images={images} />
            <ListingView
              listing={listing}
              images={images}
              hideGallery
              editHref={`/dashboard/listings/${listing.id}/edit`}
            />
          </div>

          <div className="space-y-4">
            <ListingDocumentsManager
              orgId={profile.org_id}
              listingId={listing.id}
              documents={documents}
              links={documentLinks}
              canEdit={canEdit}
              categories={DOCUMENT_CATEGORIES}
              description="Kiekvienas įkėlimas išsaugomas kaip atskiras failas — ankstesni neperrašomi. Galima žymėti kelis failus iš karto."
            />
            <ListingContactsCard contacts={listingContacts} />
            <RelatedTasksCard tasks={relatedTasks} title="Užduotys" />
            <ListingCommissionCard
              deals={dealsOfListing}
              soldCommission={listing.sold_commission != null ? Number(listing.sold_commission) : null}
              soldAt={(listing.sold_at as string | null) ?? null}
            />
          </div>
        </div>
      ) : (
        <>
          <ListingGallery images={images} />
          <ListingView listing={listing} images={images} hideGallery />
        </>
      )}

      {canEdit && (
        <FlyerPanel
          listingId={listing.id}
          listingTitle={listing.title}
          price={listing.price != null ? Number(listing.price) : null}
          location={
            listing.property_type === "apartment" || listing.property_type === "house"
              ? formatLocation(listing, true)
              : ((listing.address as string | null) ?? null)
          }
          coverUrl={images[0]?.url ?? null}
          brokerName={creatorProfile?.full_name ?? null}
          brokerPhone={null}
          brokerEmail={creatorProfile?.email ?? null}
        />
      )}

      {canEdit && (
        <ListingDocumentsManager
          orgId={profile.org_id}
          listingId={listing.id}
          documents={documents}
          links={documentLinks}
          canEdit={canEdit}
          categories={[
            ...EXTRA_DOCUMENT_CATEGORIES,
            // A slot that is no longer offered still shows what it holds.
            ...LEGACY_DOCUMENT_CATEGORIES.filter(
              (c) => (documents[c.value] ?? []).length > 0 || (documentLinks[c.value] ?? []).length > 0,
            ),
          ]}
          title="Papildomi dokumentai"
          description="Retesni atvejai — planai, leidimai, servitutai."
          layout="grid"
          collapsible
        />
      )}

      {isAgencyOwner && (
        <ListingTrash listingId={listing.id} images={trashedImages} documents={trashedDocuments} />
      )}

      {canEdit && (
        <div className="card p-5">
          <p className="mb-1 text-sm font-semibold text-navy-950">Paslaugų kontrolinis sąrašas</p>
          <p className="mb-3 text-xs text-navy-950/50">
            Priskirk kiekvieną punktą partneriui iš rekomendacijų sąrašo ir stebėk progresą.
          </p>
          <ListingServiceChecklist listingId={listing.id} initialItems={serviceItems} partners={partners} />
        </div>
      )}

      {canEdit && (
        <div className="card p-5">
          <p className="mb-3 text-sm font-semibold text-navy-950">Komentarai</p>
          <CommentsSection
            entityType="listing"
            entityId={listing.id}
            currentUserId={user.id}
            revalidatePath={`/dashboard/listings/${listing.id}`}
          />
        </div>
      )}

      {canEdit && matchedRequirements.length > 0 && (
        <div className="card p-5">
          <p className="mb-3 text-sm font-semibold text-navy-950">
            Atitinkantys klientų poreikiai ({matchedRequirements.length})
          </p>
          <div className="space-y-2">
            {matchedRequirements.map((r) => (
              <Link
                key={r.id}
                href={`/dashboard/buyer-requirements/${r.id}`}
                className="block rounded-lg border border-navy-900/10 p-3 text-sm hover:bg-navy-50"
              >
                <p className="font-medium text-navy-950">{r.title}</p>
                {r.clientLabel && (
                  <p className="text-xs text-navy-950/50">Klientas: {r.clientLabel}</p>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {canEdit && (priceHistory.length > 1 || marketComparison) && (
        <div className="card p-5">
          <p className="mb-3 text-sm font-semibold text-navy-950">
            Kainos istorija ir palyginimas su agentūros objektais
          </p>

          {priceHistory.length > 1 && (
            <div className="mb-4 space-y-1">
              {priceHistory.map((h, i) => {
                const prev = i > 0 ? priceHistory[i - 1].price : null;
                const delta = prev != null && h.price != null ? Number(h.price) - Number(prev) : null;
                return (
                  <div key={h.recorded_at} className="flex items-center justify-between text-sm">
                    <span className="text-navy-950/50">{formatZonedDate(h.recorded_at)}</span>
                    <span className="font-medium text-navy-950">
                      {h.price != null ? `${Number(h.price).toLocaleString("lt-LT")} €` : "—"}
                    </span>
                    {delta != null && delta !== 0 && (
                      <span className={delta > 0 ? "text-emerald-600" : "text-red-600"}>
                        {delta > 0 ? "▲" : "▼"} {Math.abs(delta).toLocaleString("lt-LT")} €
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {marketComparison && (
            <div className="border-t border-navy-900/[0.06] pt-3 text-sm">
              <p className="text-navy-950/70">
                {marketComparison.count} panašūs aktyvūs agentūros objektai šioje vietovėje (tas pats
                tipas, {isRent ? "nuoma" : "pardavimas"}) — vidutiniškai{" "}
                <span className="font-medium text-navy-950">
                  {formatWhole(marketComparison.avgPricePerSqm)} {perSqmUnit}
                </span>
                .
              </p>
              <p className="mt-1 text-navy-950/50">
                Šis objektas: {formatWhole(marketComparison.listingPricePerSqm)} {perSqmUnit} —{" "}
                <span
                  className={
                    marketComparison.diffPct > 0 ? "font-medium text-amber-600" : "font-medium text-emerald-600"
                  }
                >
                  {marketComparison.diffPct > 0 ? "+" : ""}
                  {marketComparison.diffPct.toFixed(0)}%
                </span>{" "}
                nuo vidurkio.
              </p>
            </div>
          )}
        </div>
      )}

      {canEdit && (
        <div className="card p-5">
          <p className="mb-2 text-sm font-semibold text-navy-950">
            Vieša nuoroda klientui
          </p>
          <p className="mb-3 text-xs text-navy-950/50">
            Bet kas, turintis šią nuorodą, matys tik šį skelbimą (be
            prisijungimo ir be galimybės ką nors redaguoti ar naršyti kitur
            sistemoje). Pristabdytas ar archyvuotas objektas per nuorodą nerodomas.
          </p>

          {publicUrl ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="field-input min-w-0 flex-1 bg-navy-50"
              />

              <CopyLinkButton url={publicUrl} />

              <ToastForm action={revokePublicLink} successMessage="Vieša nuoroda išjungta">
                <input type="hidden" name="listing_id" value={listing.id} />
                <ConfirmSubmitButton
                  confirmText="Išjungus nuorodą, senoji nustos veikti. Tęsti?"
                  className="btn-danger"
                >
                  Išjungti
                </ConfirmSubmitButton>
              </ToastForm>
            </div>
          ) : (
            <div className="space-y-2">
              {listing.created_by && !creatorProfile?.full_name?.trim() && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {listing.created_by === user.id ? (
                    <>
                      Viešame skelbime klientas matys brokerio vardą — pirmiausia{" "}
                      <Link href="/dashboard/settings" className="font-semibold underline">
                        įrašyk jį Nustatymuose
                      </Link>
                      .
                    </>
                  ) : (
                    "Objekto brokeris dar neįrašė savo vardo Nustatymuose, todėl viešos nuorodos sukurti negalima."
                  )}
                </p>
              )}
              <ToastForm action={generatePublicLink} successMessage="Vieša nuoroda sukurta">
                <input type="hidden" name="listing_id" value={listing.id} />
                <button type="submit" className="btn-secondary">
                  Sukurti viešą nuorodą
                </button>
              </ToastForm>
            </div>
          )}
        </div>
      )}

      {canManageEditors && (
        <div className="card p-5">
          <p className="mb-1 text-sm font-semibold text-navy-950">
            Redagavimo teisės
          </p>
          <p className="mb-3 text-xs text-navy-950/50">
            Visi organizacijos nariai mato šį skelbimą. Pažymėtieji čia taip
            pat galės jį redaguoti, keisti nuotraukas ir valdyti viešą
            nuorodą.
          </p>

          <ToastForm
            action={updateListingEditors}
            successMessage="Redagavimo teisės išsaugotos"
            className="space-y-3"
          >
            <input type="hidden" name="listing_id" value={listing.id} />
            <OrgMembersPicker
              name="editor_ids"
              members={orgMembers}
              defaultSelected={editorIds}
            />
            <button type="submit" className="btn-secondary">
              Išsaugoti
            </button>
          </ToastForm>
        </div>
      )}
    </div>
  );
}
