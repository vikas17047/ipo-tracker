import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = {
  title: { absolute: "SME IPO GMP Today, Subscription Status & Allotment | IPO Tracker" },
  description:
    "Live aur upcoming SME IPO: GMP today, subscription status, lot size, issue size, allotment aur listing date.",
  alternates: { canonical: "/sme" },
};

export default function SmePage() {
  return (
    <IpoListPage
      category="SME"
      statuses={["Live", "Upcoming"]}
      heading="SME IPO - GMP, Subscription aur Allotment"
      intro="NSE Emerge aur BSE SME ke live aur upcoming IPO. Lot size aur issue size tabhi dikhte hain jab kam se kam 2 sources se confirm ho jayein."
      emptyText="Abhi koi SME IPO live ya upcoming nahi hai."
    />
  );
}
