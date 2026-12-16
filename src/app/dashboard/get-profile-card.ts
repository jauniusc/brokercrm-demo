"use server";

import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ProfileCard = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string | null;
  bio: string | null;
  phone: string | null;
  specializations: string[] | null;
  languages: string[] | null;
  testimonials: { author: string; text: string }[] | null;
};

// Backs the hover card on MemberChip — fetched on demand (not eagerly with
// every list) since most chips on a page are never actually hovered.
// Relies on the existing "colleagues in org" RLS policy on profiles, so
// this only ever returns a row for someone in the caller's own org.
export async function getProfileCard(userId: string): Promise<ProfileCard | null> {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, avatar_url, role, bio, phone, specializations, languages, testimonials")
    .eq("id", userId)
    .single();

  return (data as ProfileCard | null) ?? null;
}
