import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.JANASHARE_BUILD_DIR || ".next",
  devIndicators: false,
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
