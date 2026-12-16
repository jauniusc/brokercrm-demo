import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CreateDealButton } from "./create-deal-button";
import { DealsTable } from "./deals-table";
import type { Deal, DealListingOption } from "./deal-modal";
import type { LinkOption } from "../tasks/task-constants";
import { zonedDateString } from "@/lib/time-zone";
import { selectAllPages, selectInChunks } from "@/lib/supabase/batch-queries";

function formatMoney(n: number | null) {
  if (n == null) return "—";
  return `${Math.round(Number(n)).toLocaleString("lt-LT")} €`;
}

const sumOf = (rows: Deal[], pick: (deal: Deal) => number | null) =>
  rows.reduce((total, deal) => total + Number(pick(deal) ?? 0), 0);

function previousMonth(yearMonth: string) {
  const [year, month] = yearMonth.split("-").map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

export const metadata = { title: "Sandoriai" };

export default async function DealsPage() {
  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/deals");

  const supabase = await createClient();

  const [profile, dealsResult, { data: openListingRows }, { data: allClientRows }] = await Promise.all([
    getCurrentProfile(),
    selectAllPages<Deal>((from, to) =>
      supabase
        .from("deals")
        .select(
          "id, listing_id, client_id, deal_type, final_price, commission_amount, investment_amount, admin_fee_amount, expenses_amount, deal_date, notes, created_by",
        )
        .order("deal_date", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    selectAllPages((from, to) =>
      supabase
        .from("listings")
        .select("id, org_id, title, deal_type, created_by, editor_ids")
        .in("status", ["active", "paused", "reserved"])
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    selectAllPages((from, to) =>
      supabase
        .from("clients")
        .select("id, first_name, last_name, company_name")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Sandoriai</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti sandorius.
        </p>
      </div>
    );
  }

  // Owner and admin see every deal; a broker only their own (the database
  // enforces it — colleagues' deals and commissions never reach the page).
  const canSeeAll = profile.role === "owner" || profile.role === "admin";

  if (dealsResult.error) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Sandoriai</h1>
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti sandorių. Perkrauk puslapį po kelių sekundžių.
        </p>
      </div>
    );
  }

  const deals: Deal[] = dealsResult.data;

  const listingIds = Array.from(new Set(deals.map((d) => d.listing_id).filter(Boolean)));
  const clientIds = Array.from(new Set(deals.map((d) => d.client_id).filter(Boolean)));

  const orgId = profile.org_id;

  const [{ data: listingRows }, { data: clientRows }, { data: pipelineListings }] = await Promise.all([
    selectInChunks(listingIds as string[], (chunk) =>
      supabase.from("listings").select("id, title").in("id", chunk),
    ),
    selectInChunks(clientIds as string[], (chunk) =>
      supabase.from("clients").select("id, first_name, last_name, company_name").in("id", chunk),
    ),
    selectAllPages<{ price: number | null }>((from, to) => {
      let query = supabase
        .from("listings")
        .select("price")
        .eq("org_id", orgId)
        .in("status", ["active", "reserved"])
        .or("deal_type.is.null,deal_type.neq.Nuoma")
        .order("id")
        .range(from, to);
      if (!canSeeAll) query = query.eq("created_by", user.id);
      return query;
    }),
  ]);

  const listingTitleById = Object.fromEntries((listingRows ?? []).map((l) => [l.id, l.title]));
  const clientNameById = Object.fromEntries(
    (clientRows ?? []).map((c) => [
      c.id,
      [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo",
    ]),
  );

  // The deal picker offers only listings still on the market that this
  // person can close: their own, ones they edit, or any for owner/admin.
  const listings: DealListingOption[] = (openListingRows ?? [])
    .filter(
      (l) =>
        l.org_id === profile.org_id &&
        (canSeeAll ||
          l.created_by === user.id ||
          ((l.editor_ids as string[] | null) ?? []).includes(user.id)),
    )
    .map((l) => ({
      id: l.id as string,
      label: l.title as string,
      dealType: l.deal_type === "Nuoma" ? "rent" : "sale",
    }));

  const clients: LinkOption[] = (allClientRows ?? []).map((c) => ({
    id: c.id as string,
    label: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo",
  }));

  const sales = deals.filter((d) => d.deal_type !== "rent");
  const rents = deals.filter((d) => d.deal_type === "rent");

  // Month and year boundaries on the Lithuanian calendar; deal_date is a
  // plain YYYY-MM-DD, so prefix matching needs no time-zone conversion.
  const today = zonedDateString();
  const thisMonth = today.slice(0, 7);
  const lastMonth = previousMonth(thisMonth);
  const thisYear = today.slice(0, 4);

  const commissionIn = (rows: Deal[], datePrefix: string) =>
    sumOf(rows.filter((d) => d.deal_date.startsWith(datePrefix)), (d) => d.commission_amount);

  const thisMonthCommission = commissionIn(deals, thisMonth);
  const lastMonthCommission = commissionIn(deals, lastMonth);
  const monthChangePct =
    lastMonthCommission > 0
      ? ((thisMonthCommission - lastMonthCommission) / lastMonthCommission) * 100
      : null;

  // The forecast covers sales only. A rent commission is roughly one
  // month's rent, so mixing rents into "commission as a share of price"
  // made both the rate and the forecast meaningless.

  const pipelineValue = (pipelineListings ?? []).reduce((total, l) => total + Number(l.price ?? 0), 0);
  const pricedSales = sales.filter((d) => d.final_price != null && Number(d.final_price) > 0);
  const salesPriceTotal = sumOf(pricedSales, (d) => d.final_price);
  const saleCommissionRate =
    salesPriceTotal > 0 ? sumOf(pricedSales, (d) => d.commission_amount) / salesPriceTotal : null;
  const forecastCommission = saleCommissionRate != null ? pipelineValue * saleCommissionRate : null;

  const splitLine = (datePrefix: string) =>
    `Pardavimai ${formatMoney(commissionIn(sales, datePrefix))} · Nuoma ${formatMoney(commissionIn(rents, datePrefix))}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">Sandoriai</h1>
          <p className="mt-1 text-sm text-navy-950/60">
            {canSeeAll
              ? "Visi agentūros užbaigti sandoriai — faktinės kainos, komisas ir išlaidos."
              : "Tavo užbaigti sandoriai — kolegų sandoriai ir komisiniai tau nerodomi."}
          </p>
        </div>

        <CreateDealButton listings={listings} clients={clients} />
      </div>

      <div className="card p-5">
        <p className="mb-3 text-sm font-semibold text-navy-950">Pajamų apžvalga</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-navy-950/50">Šio mėnesio komisas</p>
            <p className="text-lg font-bold text-navy-950">{formatMoney(thisMonthCommission)}</p>
            <p className="text-xs text-navy-950/45">{splitLine(thisMonth)}</p>
            {monthChangePct != null && (
              <p className={`text-xs font-medium ${monthChangePct >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {monthChangePct >= 0 ? "▲" : "▼"} {Math.abs(monthChangePct).toFixed(0)}% vs praėjęs mėn.
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-navy-950/50">Šių metų komisas</p>
            <p className="text-lg font-bold text-navy-950">{formatMoney(commissionIn(deals, thisYear))}</p>
            <p className="text-xs text-navy-950/45">{splitLine(thisYear)}</p>
          </div>
          <div>
            <p className="text-xs text-navy-950/50">Parduodamų objektų vertė</p>
            <p className="text-lg font-bold text-navy-950">{formatMoney(pipelineValue)}</p>
            <p className="text-xs text-navy-950/45">
              {canSeeAll ? "Aktyvūs ir rezervuoti agentūros objektai" : "Tavo aktyvūs ir rezervuoti objektai"}
            </p>
          </div>
          <div>
            <p className="text-xs text-navy-950/50">Prognozuojamas pardavimų komisas</p>
            <p className="text-lg font-bold text-sky-700">
              {forecastCommission != null ? formatMoney(forecastCommission) : "—"}
            </p>
            {saleCommissionRate != null && (
              <p className="text-xs text-navy-950/40">
                pagal {(saleCommissionRate * 100).toFixed(1)}% vid. pardavimų komisą
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div className="card p-4">
          <p className="text-xs text-navy-950/50">Sandorių</p>
          <p className="text-lg font-bold text-navy-950">{deals.length}</p>
          <p className="text-xs text-navy-950/45">
            {sales.length} pard. · {rents.length} nuomos
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy-950/50">Pardavimų suma</p>
          <p className="text-lg font-bold text-navy-950">{formatMoney(sumOf(sales, (d) => d.final_price))}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy-950/50">Komisas</p>
          <p className="text-lg font-bold text-emerald-700">{formatMoney(sumOf(deals, (d) => d.commission_amount))}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy-950/50">Investicijos</p>
          <p className="text-lg font-bold text-navy-950">{formatMoney(sumOf(deals, (d) => d.investment_amount))}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy-950/50">Išlaidos</p>
          <p className="text-lg font-bold text-red-600">
            {formatMoney(sumOf(deals, (d) => d.admin_fee_amount) + sumOf(deals, (d) => d.expenses_amount))}
          </p>
        </div>
      </div>

      <DealsTable
        deals={deals}
        listingTitleById={listingTitleById}
        clientNameById={clientNameById}
        listings={listings}
        clients={clients}
        currentUserId={user.id}
      />
    </div>
  );
}
