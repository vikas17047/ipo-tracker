import type { Metadata } from "next";
import { IpoListPage } from "@/components/ipo-list-page";

export const metadata: Metadata = {
  title: { absolute: "Mainboard IPO Live Subscription, Allotment & Listing Date | IPO Tracker" },
  description:
    "Aaj ke live aur upcoming Mainboard IPO: subscription status, price band, issue size, allotment date aur listing date. Har IPO ka alag detail page.",
  alternates: { canonical: "/" },
};

// Pehla page: Mainboard IPO (Live pehle, phir Upcoming)
export default function Home() {
  return (
    <IpoListPage
      category="Mainboard"
      statuses={["Live", "Upcoming"]}
      heading="Mainboard IPO - Subscription aur Allotment"
      intro="Abhi khule aur aane wale Mainboard IPO ki list. Kisi bhi IPO par View dabao: price band, issue size, subscription aur allotment chance ka poora page khulega."
      emptyText="Abhi koi Mainboard IPO live ya upcoming nahi hai."
    />
  );
}
