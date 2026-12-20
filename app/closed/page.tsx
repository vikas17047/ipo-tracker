import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = {
  title: { absolute: "Closed & Listed IPO - Allotment, Listing Price & Listing Gain | IPO Tracker" },
  description:
    "Band ho chuke aur list ho chuke IPO: final subscription, allotment status, listing date, listing price aur listing gain.",
  alternates: { canonical: "/closed" },
};

export default function ClosedPage() {
  return (
    <IpoListPage
      statuses={["Closed", "Listed"]}
      showCategoryFilter
      heading="Closed aur Listed IPO"
      intro="Band ho chuke IPO: listing se pehle final subscription aur allotment, listing ke baad listing price aur listing gain (plus = green, minus = red)."
      emptyText="Abhi koi closed ya listed IPO nahi hai."
    />
  );
}
