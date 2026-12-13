import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://janashare-ai.vercel.app", priority: 1 },
    { url: "https://janashare-ai.vercel.app/citizen", priority: 0.8 },
  ];
}
