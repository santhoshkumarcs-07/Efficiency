import Workspace from "../workspace";
import { platformViews } from "../navigation";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Organization Workbench — JANASHARE AI",
  alternates: { canonical: "/workspace" },
  robots: { index: false, follow: false },
};
export default async function WorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const allowed: readonly string[] = [
    ...platformViews,
    "Citizen workspace",
    "Scheme explorer",
    "Eligibility checker",
    "Knowledge library",
    "Benchmark lab",
    "Impact receipts",
    "Settings",
    "About & methodology",
  ];
  return (
    <Workspace
      initialView={view && allowed.includes(view) ? view : "Overview"}
    />
  );
}
