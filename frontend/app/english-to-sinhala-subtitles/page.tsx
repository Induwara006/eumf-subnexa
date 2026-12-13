import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import SiteFooter from "@/components/SiteFooter";
import { SITE_ORIGIN } from "@/lib/site";

const url = `${SITE_ORIGIN}/english-to-sinhala-subtitles`;
const title = "English SRT to Sinhala SRT: Translate Subtitles Online | SubNexa";
const description = "How to translate English subtitles to Sinhala subtitles online. Upload an English SRT, review it, download a Sinhala SRT. සිංහල උපසිරැසි.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, siteName: "SubNexa", type: "website" },
};

const steps = [
  "Sign in with Google. / Google ගිණුමෙන් sign in වන්න.",
  "Upload your English SRT file (up to 2 MB). / ඉංග්‍රීසි SRT ගොනුව upload කරන්න.",
  "Translate, review each line, then download the Sinhala SRT. / පරිවර්තනය පරීක්ෂා කර සිංහල SRT ගොනුව download කරන්න.",
];

const faqs = [
  ["Do the subtitle timings change?", "No. Only the dialogue is translated. Timestamps stay as they are."],
  ["සිංහල උපසිරැසි නොමිලේ download කරන්න පුළුවන්ද?", "ඔව්. Library එකේ ඇති සිංහල උපසිරැසි sign in නොවී නොමිලේ download කළ හැක."],
  ["How many files can I translate?", "Each signed-in account can currently translate up to 4 files a day."],
];

export default function Page() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <div className="dark framer-landing relative isolate min-h-screen bg-background text-ink">
      <Header overlay showThemeToggle={false} />
      <main className="mx-auto max-w-3xl space-y-10 px-6 pb-24 pt-32">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <h1 className="font-display text-4xl font-bold">English to Sinhala Subtitles</h1>
        <p className="text-body">
          SubNexa translates an English SRT file into a Sinhala SRT file. <span lang="si">ඉංග්‍රීසි උපසිරැසි ස්වාභාවික සිංහලට පරිවර්තනය කරන්න.</span>
        </p>
        <section>
          <h2 className="text-2xl font-semibold">How to translate an English SRT to Sinhala</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-body">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </section>
        <section>
          <h2 className="text-2xl font-semibold">Questions</h2>
          {faqs.map(([q, a]) => (
            <div key={q} className="mt-4">
              <h3 className="font-semibold">{q}</h3>
              <p className="text-body">{a}</p>
            </div>
          ))}
        </section>
        <p className="flex gap-6 text-primary">
          <Link href="/">Translate a subtitle</Link>
          <Link href="/library">Download Sinhala subtitles</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
