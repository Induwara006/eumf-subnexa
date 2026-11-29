import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import SiteFooter from "@/components/SiteFooter";
import { SITE_ORIGIN, SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact us | SubNexa",
  description: "Email SubNexa support for help with subtitles, your account, data requests or copyright notices.",
  alternates: { canonical: `${SITE_ORIGIN}/contact` },
};

const reasons = [
  "Help with a translation or a subtitle in the library",
  "Problems signing in or with your account",
  "Requests about your data (access, correction or deletion)",
  "Copyright notices and takedown requests",
  "Feedback and ideas",
];

export default function ContactPage() {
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
            <h1 className="font-display mt-3 text-4xl tracking-tight sm:text-5xl">Contact us</h1>
            <p className="mt-5 text-base leading-7 text-body">
              The fastest way to reach SubNexa is email. Tell us what happened and include the page link or the
              title of the subtitle if it is about the library.
            </p>
          </header>

          <section className="border-b border-border py-7">
            <p className="text-sm text-content-tertiary">Email</p>
            <p className="mt-1 break-all text-2xl font-medium tracking-tight sm:text-3xl">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline-offset-4 hover:underline">{SUPPORT_EMAIL}</a>
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("SubNexa support")}`}
              className="mt-6 inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Send an email
            </a>
            <p className="mt-4 text-xs text-content-tertiary">
              If the button does nothing on your device, copy the address above into your email app.
            </p>
          </section>

          <section className="py-7">
            <h2 className="text-xl font-medium tracking-tight text-ink">Write to us about</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7 text-body">
              {reasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          </section>

          <footer className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border py-6 text-sm text-body">
            <Link href="/privacy" className="transition-colors hover:text-ink">Privacy Policy</Link>
            <Link href="/cookies" className="transition-colors hover:text-ink">Cookie Policy</Link>
            <Link href="/copyright" className="transition-colors hover:text-ink">Copyright</Link>
            <Link href="/" className="transition-colors hover:text-ink">SubNexa home</Link>
          </footer>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
