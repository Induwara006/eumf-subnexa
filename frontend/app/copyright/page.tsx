import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import SiteFooter from "@/components/SiteFooter";
import { SITE_ORIGIN, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Copyright and takedown | SubNexa",
  description: "How SubNexa handles copyright, who owns what, and how to ask us to remove content.",
  alternates: { canonical: `${SITE_ORIGIN}/copyright` },
};

const notice = [
  "The title of the work and a link to the SubNexa page where the content appears.",
  "A description of the work you own or represent, and what in it you believe is being used without permission.",
  "Your name, your relationship to the rights holder, and an email address we can reply to.",
  "A statement that you believe in good faith that the use is not authorised by the rights holder, the law or the licence.",
  "A statement that the information in your notice is accurate and that you are the rights holder or authorised to act for them.",
];

const ownership = [
  "Films, series, their titles, dialogue and artwork belong to their respective owners.",
  "Poster images are supplied through TMDB. SubNexa uses the TMDB API but is not endorsed or certified by TMDB.",
  "The SubNexa name, logo, website design and software belong to SubNexa.",
  "Subtitle files in the library are translations of dialogue that belongs to the original rights holders.",
];

export default function CopyrightPage() {
  return (
    <div className="dark framer-landing relative isolate min-h-screen overflow-hidden bg-background text-ink">
      <Header overlay showThemeToggle={false} />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(232,232,238,0.12),transparent_70%)]" />
      <main className="relative mx-auto w-full max-w-[1200px] px-5 pb-24 pt-36 sm:px-8 sm:pt-44">
        <article className="mx-auto max-w-3xl">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-body transition-colors hover:text-ink">
            ← Back to SubNexa
          </Link>
          <header className="mt-8 border-b border-border pb-8">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">subnexa.lk</p>
            <h1 className="font-display mt-3 text-4xl tracking-tight sm:text-5xl">Copyright and takedown</h1>
            <p className="mt-4 text-sm text-content-tertiary">Effective date: November 29, 2026</p>
            <p className="mt-5 text-base leading-7 text-body">
              This page explains how SubNexa treats copyright and how a rights holder can ask us to remove content.
            </p>
          </header>

          <div className="divide-y divide-border">
            <section className="py-7">
              <h2 className="text-xl font-medium tracking-tight text-ink">What SubNexa is</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-body">
                <p>
                  SubNexa is a service that helps people translate subtitle files into Sinhala and share the
                  resulting subtitle text in a public library. SubNexa does not host, stream or distribute films,
                  series or other video.
                </p>
              </div>
            </section>

            <section className="py-7">
              <h2 className="text-xl font-medium tracking-tight text-ink">Who owns what</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-body">
                {ownership.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>

            <section className="py-7">
              <h2 className="text-xl font-medium tracking-tight text-ink">Your responsibilities</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-body">
                <p>
                  Only upload, translate or share subtitle files that you have the right to use. When a translation
                  is completed it can be added to the public library under your display name, so do not translate
                  files you are not allowed to share.
                </p>
              </div>
            </section>

            <section className="py-7">
              <h2 className="text-xl font-medium tracking-tight text-ink">Asking us to remove content</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-body">
                <p>
                  If you are a rights holder, or act for one, and believe a subtitle, poster or other content on
                  SubNexa infringes your rights, email{" "}
                  <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Copyright notice")}`} className="text-ink underline underline-offset-4">{SUPPORT_EMAIL}</a>{" "}
                  with the subject &quot;Copyright notice&quot; and include:
                </p>
                <ol className="list-decimal space-y-2 pl-5">
                  {notice.map((item) => <li key={item}>{item}</li>)}
                </ol>
                <p>
                  We review each notice and may remove or disable access to the content while we do. We may share
                  the notice with the person who published the content so they can respond. Sending a notice that
                  you know to be false may have legal consequences.
                </p>
              </div>
            </section>
          </div>

          <footer className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border py-6 text-sm text-body">
            <Link href="/contact" className="transition-colors hover:text-ink">Contact us</Link>
            <Link href="/privacy" className="transition-colors hover:text-ink">Privacy Policy</Link>
            <Link href="/cookies" className="transition-colors hover:text-ink">Cookie Policy</Link>
            <Link href="/" className="transition-colors hover:text-ink">SubNexa home</Link>
          </footer>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
