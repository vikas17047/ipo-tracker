import type { Metadata } from "next";
import { RhpUploader } from "@/components/rhp-uploader";
import { getServerIpos } from "@/lib/ipos";

export const metadata: Metadata = { title: "RHP upload (admin)", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const { ipos } = await getServerIpos();
  const options = ipos
    .filter((i) => i.status !== "Listed")
    .map((i) => ({ slug: i.slug, name: i.name }));
  return (
    <div className="mx-auto max-w-xl px-4 py-5">
      <h1 className="text-xl font-extrabold text-slate-900">RHP upload</h1>
      <p className="text-[13px] text-slate-600 mt-1 mb-4">
        IPO chuno, RHP ka link paste karo (ya chhoti PDF chuno) aur Submit dabao. Review khud ban jayega.
      </p>
      <RhpUploader options={options} />
    </div>
  );
}
