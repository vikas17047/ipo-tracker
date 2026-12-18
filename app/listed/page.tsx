import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = {
  title: { absolute: "Recently Listed IPO - Listing Price & Listing Gain | IPO Tracker" },
  description: "Haal hi me list hue Mainboard aur SME IPO: issue price, listing price aur listing gain.",
  alternates: { canonical: "/listed" },
};

export default function ListedPage() {
  return (
    <IpoListPage
      statuses={["Listed"]}
      showCategoryFilter
      heading="Recently Listed IPO"
      intro="Pichle kuch hafton me list hue IPO ka issue price, listing price aur listing gain."
      emptyText="Abhi koi listed IPO nahi mila."
    />
  );
}
