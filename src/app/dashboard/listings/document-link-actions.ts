"use server";

import { revalidatePath } from "next/cache";
import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ALL_DOCUMENT_CATEGORIES } from "./document-constants";

type Result = { error?: string };

const CATEGORY_VALUES = new Set(ALL_DOCUMENT_CATEGORIES.map((c) => c.value));
const ALLOWED_HOSTS = new Set(["drive.google.com", "docs.google.com"]);

/**
 * Only a Google Drive or Docs address is accepted. Anything else — another
 * site, plain http, a javascript: URL — is refused here and again by the
 * database, so a document name can never lead somewhere unexpected.
 */
function driveUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return null;
    if (!ALLOWED_HOSTS.has(url.hostname)) return null;
    if (url.username || url.password) return null;
    const value = url.toString();
    return value.length <= 2000 ? value : null;
  } catch {
    return null;
  }
}

export async function addListingDocumentLink(formData: FormData): Promise<Result> {
  const user = await getAuthUser();
  if (!user) return { error: "Reikia prisijungti." };

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("org_id").eq("id", user.id).single();
  const orgId = profile?.org_id as string | undefined;
  if (!orgId) return { error: "Paskyra nepriklauso jokiai organizacijai." };

  const listingId = String(formData.get("listing_id") ?? "");
  const category = String(formData.get("category") ?? "");
  const label = String(formData.get("label") ?? "").trim().slice(0, 200) || null;
  const url = driveUrl(String(formData.get("url") ?? ""));

  if (!listingId) return { error: "Trūksta objekto ID." };
  if (!CATEGORY_VALUES.has(category)) return { error: "Nežinoma dokumento rūšis." };
  if (!url) {
    return { error: "Tinka tik Google Drive ar Google Docs nuoroda (https://drive.google.com/…)." };
  }

  const { error } = await supabase.from("listing_document_links").insert({
    org_id: orgId,
    listing_id: listingId,
    category,
    url,
    label,
    created_by: user.id,
  });

  if (error) {
    console.error("Failed to add document link:", error);
    // RLS refuses the row when this broker may not edit the object.
    return {
      error:
        error.code === "42501"
          ? "Neturi teisės keisti šio objekto dokumentų."
          : error.code === "42P01"
            ? "Nuorodų lentelės dar nėra — pritaikyk migraciją 20261016000000."
            : "Nepavyko išsaugoti nuorodos.",
    };
  }

  revalidatePath(`/dashboard/listings/${listingId}`);
  return {};
}

export async function deleteListingDocumentLink(formData: FormData): Promise<Result> {
  const user = await getAuthUser();
  if (!user) return { error: "Reikia prisijungti." };

  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const listingId = String(formData.get("listing_id") ?? "");
  if (!id) return { error: "Trūksta nuorodos ID." };

  const { data: deleted, error } = await supabase
    .from("listing_document_links")
    .delete()
    .eq("id", id)
    .select("id");

  if (error) {
    console.error("Failed to delete document link:", error);
    return { error: "Nepavyko pašalinti nuorodos." };
  }
  if (!deleted || deleted.length === 0) return { error: "Neturi teisės šalinti šios nuorodos." };

  if (listingId) revalidatePath(`/dashboard/listings/${listingId}`);
  return {};
}
