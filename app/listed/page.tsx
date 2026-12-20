import { redirect } from "next/navigation";

// Listed tab hata diya: listed IPO ab /closed me dikhte hain
export default function ListedPage() {
  redirect("/closed");
}
