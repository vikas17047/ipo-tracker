import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";
import { getServerIpos } from "@/lib/ipos";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { ipos, updatedAt } = await getServerIpos();
  const now = updatedAt ? new Date(updatedAt) : new Date();
  const statics: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "hourly", priority: 1 },
    { url: `${SITE_URL}/sme`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/closed`, lastModified: now, changeFrequency: "hourly", priority: 0.7 },
    { url: `${SITE_URL}/listed`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
  ];
  const pages: MetadataRoute.Sitemap = ipos
    .map((i) => ({
      url: `${SITE_URL}/ipo/${i.slug}`,
      lastModified: now,
      changeFrequency: i.status === "Listed" ? "weekly" : "hourly",
      priority: i.status === "Live" ? 0.9 : i.status === "Upcoming" ? 0.8 : 0.5,
    }));
  return [...statics, ...pages];
}
