import type { Metadata } from "next";
import "./globals.css";
import "./platform.css";
import "./flow.css";
export const metadata: Metadata = {
  metadataBase: new URL("https://janashare-ai.vercel.app"),
  alternates: { canonical: "/" },
  title: "JANASHARE AI 2.0 — Collective Compute Infrastructure",
  description:
    "Generate once. Verify continuously. Reuse responsibly. Serve more.",
  openGraph: {
    type: "website",
    siteName: "JANASHARE AI",
    title: "JANASHARE AI — Collective Compute for Social Good",
    description:
      "Explore public welfare guidance and infrastructure for responsibly reusing verified knowledge.",
    url: "/",
    images: [
      {
        url: "/social-preview.png",
        width: 1200,
        height: 630,
        alt: "JANASHARE AI — Generate once. Reuse responsibly. Serve more.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "JANASHARE AI — Collective Compute for Social Good",
    description: "Public welfare guidance and responsible knowledge reuse.",
    images: ["/social-preview.png"],
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
