import { getAuthUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { geocode } from "@/lib/geocode";

export type { GeocodeResult } from "@/lib/geocode";

export async function GET(request: NextRequest) {
  // Only for signed-in users — otherwise this route was an open proxy to
  // Nominatim that anyone could use, with our contact address attached.
  const user = await getAuthUser();

  if (!user) {
    return NextResponse.json({ results: [] }, { status: 401 });
  }

  // An address is never this long; anything longer isn't worth a call to
  // Nominatim (whose usage policy allows about one request a second).
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  try {
    return NextResponse.json({ results: await geocode(q) });
  } catch (err) {
    console.error("Geocoding failed:", err);
    return NextResponse.json({ results: [] }, { status: 502 });
  }
}
