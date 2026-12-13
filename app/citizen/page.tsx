import Workspace from "../workspace";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Citizen Guidance — JANASHARE AI",
  alternates: { canonical: "/citizen" },
};
export default function CitizenPage() {
  return <Workspace initialView="Citizen workspace" />;
}
