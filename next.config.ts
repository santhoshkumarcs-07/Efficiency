import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.JANASHARE_BUILD_DIR || ".next",
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      `connect-src 'self'${process.env.NODE_ENV === "development" ? " ws://127.0.0.1:* ws://localhost:*" : ""}`,
      "object-src 'none'",
      "frame-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value:
              "geolocation=(), camera=(), microphone=(self), payment=(), usb=()",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  async rewrites() {
    const backend = process.env.BACKEND_URL?.replace(/\/+$/, "");
    if (process.env.VERCEL === "1") {
      let valid = false;
      try {
        const url = new URL(backend || "");
        valid =
          url.protocol === "https:" &&
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash &&
          url.pathname === "/" &&
          !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      } catch {
        /* Invalid deployment URLs fail with the actionable message below. */
      }
      if (!valid)
        throw new Error(
          "Set BACKEND_URL to your deployed HTTPS FastAPI Vercel project URL before building the frontend.",
        );
    }
    return [
      {
        source: "/api/:path*",
        destination: `${backend || "http://127.0.0.1:8000"}/api/:path*`,
      },
    ];
  },
};
export default config;
