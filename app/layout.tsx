import type { Metadata } from "next";
import "./globals.css";
import "./platform.css";
import "./flow.css";
export const metadata: Metadata = {
  title: "JANASHARE AI 2.0 — Collective Compute Infrastructure",
  description:
    "Generate once. Verify continuously. Reuse responsibly. Serve more.",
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
