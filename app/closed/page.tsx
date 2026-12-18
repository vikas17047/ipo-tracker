import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = {
  title: { absolute: "Closed IPO - Final Subscription, Allotment & Listing Date | IPO Tracker" },
  description:
    "Band ho chuke IPO jo abhi list nahi hue: final subscription, allotment status, listing date aur GMP. Listing ke baad ye IPO Listed tab me chale jaate hain.",
  alternates: { canonical: "/closed" },
};

export default function ClosedPage() {
  return (
    <IpoListPage
      statuses={["Closed"]}
      showCategoryFilter
      heading="Closed IPO - Allotment aur Listing ka intezaar"
      intro="Jin IPO ka bidding band ho gaya hai par abhi list nahi hue. Yahan final subscription, allotment aur listing date dekho. Listing hote hi IPO Listed tab me chala jata hai."
      emptyText="Abhi koi closed IPO nahi hai (sab list ho chuke ya naye issue chal rahe hain)."
    />
  );
}
