import type { MetadataRoute } from "next";

// A private CRM: nothing here belongs in a search index — not the login
// page, and certainly not a shared listing link with a broker's phone on it.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
