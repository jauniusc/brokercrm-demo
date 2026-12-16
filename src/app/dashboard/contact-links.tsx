"use client";

// Phone numbers and e-mail addresses of clients, leads, partners and
// colleagues open the dialer / the mail app straight away. Clicks don't
// bubble, so a link inside a clickable row or card doesn't also open it.

import { formatPhone, telHref } from "@/lib/phone";

const LINK_CLASS = "hover:text-navy-950 hover:underline";

export function PhoneLink({ phone, className = "" }: { phone: string; className?: string }) {
  return (
    <a
      href={telHref(phone)}
      onClick={(e) => e.stopPropagation()}
      title={`Skambinti ${formatPhone(phone)}`}
      className={`${LINK_CLASS} ${className}`}
    >
      {formatPhone(phone)}
    </a>
  );
}

export function EmailLink({ email, className = "" }: { email: string; className?: string }) {
  return (
    <a
      href={`mailto:${email}`}
      onClick={(e) => e.stopPropagation()}
      title={`Rašyti laišką ${email}`}
      className={`${LINK_CLASS} ${className}`}
    >
      {email}
    </a>
  );
}

// "+370… · vardas@…" with both parts clickable; `fallback` when neither is set.
export function ContactLine({
  phone,
  email,
  emailFirst = false,
  fallback = "—",
}: {
  phone?: string | null;
  email?: string | null;
  emailFirst?: boolean;
  fallback?: string;
}) {
  const phoneLink = phone ? <PhoneLink key="phone" phone={phone} /> : null;
  const emailLink = email ? <EmailLink key="email" email={email} /> : null;
  const links = (emailFirst ? [emailLink, phoneLink] : [phoneLink, emailLink]).filter(Boolean);

  if (links.length === 0) return <>{fallback}</>;
  return (
    <>
      {links[0]}
      {links[1] && <> · {links[1]}</>}
    </>
  );
}
