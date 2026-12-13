import Workspace from "../workspace";
import { platformViews } from "../navigation";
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
