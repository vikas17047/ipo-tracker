import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IpoCard, LiveIpoDetail } from "@/components/ipo-ui";
import { getIpoBySlug } from "@/lib/ipos";
import { SITE_NAME, SITE_URL } from "@/lib/config";
import { faqFor, seoDescription, seoTitle } from "@/lib/seo";
import { getReview } from "@/lib/reviews";
import { IpoReviewSection, FinancialPending } from "@/components/ipo-review";

export const revalidate = 60;

// Build me koi page nahi banta; pehli visit par page banta hai aur 60 sec ISR me cache hota hai
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getIpoBySlug(slug);
  if (!data) return { title: "IPO not found", robots: { index: false, follow: false } };
  const { ipo, isSample } = data;
  const title = seoTitle(ipo);
  const description = seoDescription(ipo);
  return {
    title,
    description,
    alternates: { canonical: `/ipo/${ipo.slug}` },
    robots: isSample ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: "article",
      title,
      description,
      url: `/ipo/${ipo.slug}`,
      siteName: SITE_NAME,
      locale: "en_IN",
    },
    twitter: { card: "summary", title, description },
  };
}

export default async function IpoPage({ params }: Props) {
  const { slug } = await params;
  const data = await getIpoBySlug(slug);
  if (!data) notFound();
  const { ipo, related, updatedAt } = data;
  const faqs = faqFor(ipo);
  const review = await getReview(ipo.slug);
  const moreIpos = related.slice(0, 3);
  const listPath =
    ipo.status === "Listed" || ipo.status === "Closed" ? "/closed" : ipo.category === "SME" ? "/sme" : "/";
  const listLabel =
    ipo.status === "Listed"
      ? "Listed IPO"
      : ipo.status === "Closed"
        ? "Closed IPO"
        : ipo.category === "SME"
          ? "SME IPO"
          : "Mainboard IPO";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
          { "@type": "ListItem", position: 2, name: listLabel, item: SITE_URL + listPath },
          { "@type": "ListItem", position: 3, name: `${ipo.name} IPO`, item: `${SITE_URL}/ipo/${ipo.slug}` },
        ],
      },
      {
        "@type": "WebPage",
        name: seoTitle(ipo),
        description: seoDescription(ipo),
        url: `${SITE_URL}/ipo/${ipo.slug}`,
        inLanguage: "en-IN",
        ...(updatedAt ? { dateModified: updatedAt } : {}),
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
      },
    ],
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-4">
      <script
        type="application/ld+json"
        // JSON-LD ke andar "<" escape karna zaruri hai
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      <nav aria-label="Breadcrumb" className="text-[12px] text-slate-500 mb-2">
        <Link href="/" className="hover:underline">Home</Link>
        <span className="mx-1.5">/</span>
        <Link href={listPath} className="hover:underline">{listLabel}</Link>
        <span className="mx-1.5">/</span>
        <span className="text-slate-700">{ipo.name}</span>
      </nav>

      <h1 className="text-xl font-extrabold text-slate-900 leading-snug">{ipo.name} IPO</h1>
      <p className="text-[13px] text-slate-600 mt-1 mb-4">
        {ipo.category} · {ipo.exchange}. {seoDescription(ipo)}
      </p>

      <LiveIpoDetail ipo={ipo} />

      {review ? (
        <IpoReviewSection name={ipo.name} review={review} />
      ) : (
        <section className="mt-6" aria-labelledby="review-h">
          <h2 id="review-h" className="text-xl font-bold text-slate-900 mb-1">
            {ipo.name} IPO Review
          </h2>
          <p className="text-[13px] text-slate-500">RHP review abhi add nahi hua.</p>
          <FinancialPending />
        </section>
      )}
      {faqs.length > 0 && (
        <section className="mt-6" aria-labelledby="faq-h">
          <h2 id="faq-h" className="text-base font-bold text-slate-900 mb-2">
            {ipo.name} IPO - Frequently asked questions
          </h2>
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm divide-y divide-slate-100">
            {faqs.map((f) => (
              <div key={f.q} className="px-4 py-3">
                <h3 className="text-[13px] font-semibold text-slate-900">{f.q}</h3>
                <p className="text-[13px] text-slate-600 mt-1">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {moreIpos.length > 0 && (
        <section className="mt-6" aria-labelledby="rel-h">
          <h2 id="rel-h" className="text-base font-bold text-slate-900 mb-2">
            More {ipo.category} IPO
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {moreIpos.map((r) => (
              <IpoCard key={r.id} ipo={r} />
            ))}
          </div>
        </section>
      )}

      <p className="text-[11px] text-slate-400 mt-6 mb-4">
        {updatedAt ? `Data updated ${new Date(updatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST. ` : ""}
        Issue size aur lot size tabhi dikhte hain jab kam se kam 2 alag sources se match ho jayein.
      </p>
    </div>
  );
}

      
