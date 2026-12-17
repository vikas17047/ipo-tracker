import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = { title: "SME IPO · IPO Tracker" };

export default function SmePage() {
  return (
    <IpoListPage
      category="SME"
      statuses={["Live", "Upcoming"]}
      emptyText="Abhi koi SME IPO live ya upcoming nahi hai."
    />
  );
}
