import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const dev = process.env.NODE_ENV !== "production";

/**
 * What the pages may load and who may show them. Scripts: Next's own inline ones need 'unsafe-inline' (a nonce would
 * make every page dynamic and lose the cache), dev's reloading needs eval and a socket. Photos come from the API's
 * address (https on a server). No one may put the site in a frame: a hidden frame would put "Place order" under a
 * visitor's click.
 */
/**
 * The counters the panel can switch on (Settings → Analytics, `components/analytics.tsx`): exactly these, so a tag
 * added later inside Tag Manager from another service is blocked until it is added here.
 */
const COUNTERS = {
  script: "https://www.googletagmanager.com https://mc.yandex.ru https://mc.yandex.com https://yastatic.net https://connect.facebook.net",
  connect:
    "https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://mc.yandex.ru https://mc.yandex.com wss://mc.yandex.ru wss://mc.yandex.com https://www.facebook.com https://connect.facebook.net",
  frame: "https://www.googletagmanager.com https://mc.yandex.ru https://mc.yandex.com",
};

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} ${COUNTERS.script}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${dev ? " http:" : ""}`,
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws: http:" : ""} ${COUNTERS.connect}`,
  `frame-src ${COUNTERS.frame}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // A 404 for addresses outside the languages (`app/global-not-found.tsx`): the root layout is under [locale].
  experimental: { globalNotFound: true },
  output: "standalone",
  images: {
    // Photos come from the API already cut to size and in WebP (thumb, card, large).
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          // Browsers keep to https for a year once they have seen it (only on a server: localhost runs on http).
          ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
