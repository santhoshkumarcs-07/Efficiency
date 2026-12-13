import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/workspace", "/welcome"],
    },
    sitemap: "https://janashare-ai.vercel.app/sitemap.xml",
  };
}
