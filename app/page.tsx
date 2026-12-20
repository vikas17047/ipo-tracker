import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";
import { NewsFooter } from "@/components/news-footer";

export const metadata: Metadata = {
  title: { absolute: "Mainboard IPO Today, Live Subscription & Allotment Status | IPO Tracker" },
  description:
    "Aaj ke live aur upcoming Mainboard IPO: subscription status, price band, issue size, allotment date aur listing date. Har IPO ka alag detail page.",
  alternates: { canonical: "/" },
};

// Pehla page: Mainboard IPO (Live pehle, phir Upcoming)
export default function Home() {
  return (
    <div className="pb-24">
      <IpoListPage
        category="Mainboard"
        statuses={["Live", "Upcoming"]}
        heading="Mainboard IPO - Subscription aur Allotment"
        intro="Abhi khule aur aane wale Mainboard IPO ki list. Kisi bhi IPO par View dabao: price band, issue size, subscription aur allotment details dekho."
        emptyText="Abhi koi Mainboard IPO live ya upcoming nahi hai."
      />
      <NewsFooter />
    </div>
  );
}
