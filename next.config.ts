import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Client-side Supabase calls (auth, storage, rpc) go straight from the
// browser to this origin, so connect-src has to allow it explicitly.
const supabaseOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
  } catch {
    return "";
  }
})();

// No nonce here on purpose — that requires every page to render
// dynamically (see node_modules/next/dist/docs/01-app/02-guides/
// content-security-policy.md), which this app doesn't otherwise need.
// 'unsafe-inline' on script/style is the documented fallback for that
// case; the real defense against the file-upload XSS risk this is meant
// to backstop is the per-bucket allowed_mime_types (SVG is never
// accepted) plus X-Content-Type-Options below.
const cspHeader = `
  default-src 'self';
  script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""};
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob: https:;
  font-src 'self' data:;
  connect-src 'self' ${supabaseOrigin} https://vitals.vercel-insights.com https://vitals.vercel-analytics.com;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';
  upgrade-insecure-requests;
`
  .replace(/\s{2,}/g, " ")
  .trim();

const nextConfig: NextConfig = {
  // Lets several accounts stay signed in side by side during local testing
  // (e.g. owner.localhost:3000 and agent.localhost:3000) — each hostname
  // keeps its own session cookie, which plain localhost tabs can't.
  allowedDevOrigins: ["*.localhost"],
  experimental: {
    serverActions: {
      // Photos and documents go straight from the browser to Storage; the
      // largest thing a server action receives is the AI panel's file
      // (AI_FILE_MAX_BYTES, 4 MB). Vercel caps request bodies at 4.5 MB
      // anyway, so anything above this only invited oversized requests.
      bodySizeLimit: "5mb",
    },
  },
  // Browsers still ask for /favicon.ico on their own; answer with the SVG
  // icon instead of a 404 in every console.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon.svg" }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: cspHeader },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          // Browsers ignore HSTS over plain http, but it's left out of dev
          // anyway so *.localhost testing never gets pinned to https.
          ...(isDev
            ? []
            : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
        ],
      },
    ];
  },
};

export default nextConfig;
