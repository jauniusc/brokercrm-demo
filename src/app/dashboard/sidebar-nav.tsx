"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = { href: string; label: string; icon: string };

// One entry per sidebar link; the icon is the path data of a 24×24 stroke
// icon. Kept as data so the active-page highlight only lives in one place.
const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Pagrindinis",
    icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z",
  },
  {
    href: "/dashboard/calendar",
    label: "Kalendorius",
    icon: "M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6Zm0 4h16M8 3v4m8-4v4",
  },
  {
    href: "/dashboard/tasks",
    label: "Užduotys",
    icon: "m9 12 2 2 4-4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  },
  {
    href: "/dashboard/listings",
    label: "NT objektai",
    icon: "M3 21h18M5 21V10l7-6 7 6v11M9 21v-6h6v6",
  },
  {
    href: "/dashboard/clients",
    label: "Kontaktai",
    icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 19v-1a3.5 3.5 0 0 0-2.5-3.36M15.5 4.14A3.5 3.5 0 0 1 15.5 11",
  },
  {
    href: "/dashboard/partners",
    label: "Partneriai",
    icon: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 14c-4.418 0-8 2.239-8 5v1h16v-1c0-2.761-3.582-5-8-5Z",
  },
  {
    href: "/dashboard/buyer-requirements",
    label: "Klientų poreikiai",
    icon: "M11 4a7 7 0 1 0 4.9 12.02l4.54 4.54a1 1 0 0 0 1.42-1.42l-4.54-4.54A7 7 0 0 0 11 4Z",
  },
  {
    href: "/dashboard/documents",
    label: "Dokumentai",
    icon: "M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM14 3v5h5M9 13h6M9 17h6",
  },
  {
    href: "/dashboard/deals",
    label: "Sandoriai",
    icon: "M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  },
  {
    href: "/dashboard/groups",
    label: "Grupės",
    icon: "M17 20h5v-1a4 4 0 0 0-4-4h-1M9 20H4v-1a4 4 0 0 1 4-4h1m0-4a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  },
  {
    href: "/dashboard/activity",
    label: "Veiksmų žurnalas",
    icon: "M4 6h16M4 12h16M4 18h10M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  },
];

const ADMIN_ITEM: NavItem = {
  href: "/admin/organizations",
  label: "Admin panelė",
  icon: "M3 21V8l9-5 9 5v13M9 21v-6h6v6M3 21h18",
};

// "/dashboard" only matches itself; every other link also stays lit on its
// sub-pages (a client's own page keeps "Kontaktai" highlighted).
function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  const items = showAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;

  return (
    <nav className="flex-1 space-y-1" aria-label="Pagrindinis meniu">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-white/15 text-white"
                : "text-navy-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth={1.8}
              stroke="currentColor"
              className="h-5 w-5 shrink-0"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
            </svg>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
