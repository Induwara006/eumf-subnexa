import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import SiteFooter from "@/components/SiteFooter";
import { SITE_ORIGIN } from "@/lib/site";

export const metadata: Metadata = {
  title: "Fair use | SubNexa",
  description: "What you can translate and share on SubNexa, the daily limits, and how the public library works.",
  alternates: { canonical: `${SITE_ORIGIN}/fair-use` },
};

const sections: { title: string; paragraphs?: string[]; items?: string[] }[] = [
  {
    title: "What you can translate",
    paragraphs: [
      "Use SubNexa for subtitle files that you have the right to use, for example subtitles you made yourself, or subtitles for a film or series you are entitled to watch. Upload an English SRT file of up to 2 MB, then review every line before you download.",
    ],
  },
  {
    title: "Daily limits",
    items: [
      "Each signed-in account can currently translate up to 4 files a day. Your studio shows how many you have used and when the limit resets.",
      "Limits are shared across your devices, so signing in somewhere else does not give you more.",
      "Resuming the same file with the same settings does not use another file slot.",
      "If you reach the limit, your progress stays saved and the message tells you when you can continue.",
      "There is no personal limit on AI requests, but the AI providers have their own quotas. When they are busy a translation can pause. Resume it when it is ready.",
    ],
    paragraphs: ["Limits may change as capacity changes. The studio always shows the current allowance."],
  },
  {
    title: "Sharing and the library",
    paragraphs: [
      "Completed translations are added to the public library with your display name, so only translate files you are allowed to share. Later edits you make in the editor are included in your download but do not update the library copy.",
      "You can ask for a title with Request a subtitle in the library. Requests are not a promise of delivery.",
      "Rights holders can ask us to remove content. See the copyright and takedown page.",
    ],
  },
  {
    title: "Please do not",
    items: [
      "use scripts or bots to send translation requests in bulk",
      "try to get around the daily limits, for example with extra accounts",
      "share your account with other people",
      "upload content that is unlawful or that you have no right to share",
    ],
    paragraphs: ["We may pause or block accounts that harm the service for other people."],
  },
];

export default function FairUsePage() {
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
            <h1 className="font-display mt-3 text-4xl tracking-tight sm:text-5xl">Fair use</h1>
            <p className="mt-4 text-sm text-content-tertiary">Effective date: November 29, 2026</p>
            <p className="mt-5 text-base leading-7 text-body">
              SubNexa is free to use within fair limits so that everyone gets a turn. This page explains what you can
              translate and share, and the limits that apply.
            </p>
          </header>

          <div className="divide-y divide-border">
            {sections.map((section) => (
              <section key={section.title} className="py-7">
                <h2 className="text-xl font-medium tracking-tight text-ink">{section.title}</h2>
                <div className="mt-3 space-y-3 text-sm leading-7 text-body">
                  {section.items && (
                    <ul className="list-disc space-y-2 pl-5">
                      {section.items.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  )}
                  {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              </section>
            ))}
          </div>

          <footer className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border py-6 text-sm text-body">
            <Link href="/guide" className="transition-colors hover:text-ink">Guide</Link>
            <Link href="/copyright" className="transition-colors hover:text-ink">Copyright and takedown</Link>
            <Link href="/contact" className="transition-colors hover:text-ink">Contact us</Link>
            <Link href="/" className="transition-colors hover:text-ink">SubNexa home</Link>
          </footer>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
