import { formatPhone, telHref } from "@/lib/phone";
import Link from "next/link";

export type ListingContact = {
  id: string;
  label: string;
  phone: string | null;
  email: string | null;
  types: string[];
  /** How this person is tied to the object — linked, buyer, or on a task. */
  role: string;
};

export type ListingDealRow = {
  id: string;
  date: string | null;
  price: number | null;
  commission: number | null;
  clientLabel: string | null;
};

const money = (value: number) => `${new Intl.NumberFormat("lt-LT").format(Math.round(value))} €`;

/** Who is around this object: the owner, the buyer, whoever a task names. */
export function ListingContactsCard({ contacts }: { contacts: ListingContact[] }) {
  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-950">
          Kontaktai
          {contacts.length > 0 && (
            <span className="ml-1.5 text-xs font-normal text-navy-950/45">{contacts.length}</span>
          )}
        </p>
        <Link
          href="/dashboard/clients"
          className="shrink-0 text-xs font-medium whitespace-nowrap text-navy-950/50 hover:text-navy-950"
        >
          Visi →
        </Link>
      </div>

      {contacts.length === 0 ? (
        <p className="text-sm text-navy-950/40">
          Su šiuo objektu dar nesusietas nė vienas kontaktas.
        </p>
      ) : (
        <ul className="space-y-2">
          {contacts.map((contact) => (
            <li key={contact.id} className="rounded-lg border border-navy-900/[0.06] px-2.5 py-2">
              <Link href={`/dashboard/clients/${contact.id}`} className="block">
                <span className="block truncate text-sm font-medium text-navy-950">
                  {contact.label}
                </span>
                <span className="block text-xs text-navy-950/45">
                  {contact.role}
                  {contact.types.length > 0 && ` · ${contact.types.join(", ")}`}
                </span>
              </Link>
              {(contact.phone || contact.email) && (
                <div className="mt-1 flex flex-wrap gap-x-3 text-xs">
                  {contact.phone && (
                    <a href={telHref(contact.phone)} className="text-navy-700 hover:underline">
                      {formatPhone(contact.phone)}
                    </a>
                  )}
                  {contact.email && (
                    <a
                      href={`mailto:${contact.email}`}
                      className="min-w-0 truncate text-navy-700 hover:underline"
                    >
                      {contact.email}
                    </a>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the object brought in: the deals booked against it and the sale. */
export function ListingCommissionCard({
  deals,
  soldCommission,
  soldAt,
}: {
  deals: ListingDealRow[];
  soldCommission: number | null;
  soldAt: string | null;
}) {
  const total =
    deals.reduce((sum, d) => sum + (d.commission ?? 0), 0) +
    // The sale's own commission only counts when no deal already records it.
    (deals.length === 0 ? (soldCommission ?? 0) : 0);

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-950">Komisas</p>
        <Link
          href="/dashboard/deals"
          className="shrink-0 text-xs font-medium whitespace-nowrap text-navy-950/50 hover:text-navy-950"
        >
          Sandoriai →
        </Link>
      </div>

      <p className="text-2xl font-extrabold tracking-tight text-navy-950">
        {total > 0 ? money(total) : "—"}
      </p>

      {deals.length > 0 ? (
        <ul className="space-y-1.5">
          {deals.map((deal) => (
            <li
              key={deal.id}
              className="flex items-center justify-between gap-2 border-t border-navy-900/[0.06] pt-1.5 text-xs"
            >
              <span className="min-w-0">
                <span className="block truncate text-navy-950">{deal.clientLabel ?? "Be kliento"}</span>
                <span className="text-navy-950/40">{deal.date ?? "—"}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-medium text-navy-950">
                  {deal.commission != null ? money(deal.commission) : "—"}
                </span>
                {deal.price != null && (
                  <span className="text-navy-950/40">{money(deal.price)}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : soldCommission != null ? (
        <p className="text-xs text-navy-950/50">
          Pažymėta parduota{soldAt ? ` ${soldAt.slice(0, 10)}` : ""} — sandoris dar
          neužregistruotas.
        </p>
      ) : (
        <p className="text-xs text-navy-950/40">Sandorių dar nėra.</p>
      )}
    </div>
  );
}
