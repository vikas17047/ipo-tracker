import { IpoListPage } from "@/components/ipo-list-page";

// Pehla page: Mainboard IPO (Live pehle, phir Upcoming)
export default function Home() {
  return (
    <IpoListPage
      category="Mainboard"
      statuses={["Live", "Upcoming"]}
      emptyText="Abhi koi Mainboard IPO live ya upcoming nahi hai."
    />
  );
}
