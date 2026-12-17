import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = { title: "Listed IPO · IPO Tracker" };

export default function ListedPage() {
  return (
    <IpoListPage
      statuses={["Listed"]}
      showCategoryFilter
      emptyText="Abhi koi listed IPO nahi mila."
    />
  );
}
