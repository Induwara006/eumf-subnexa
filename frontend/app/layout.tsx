import type { Metadata } from "next";
import localFont from "next/font/local";
import { Bebas_Neue } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";
import UserPresence from "@/components/UserPresence";
import BackendWarmup from "@/components/BackendWarmup";

const geist = localFont({
  variable: "--font-geist-sans",
  display: "swap",
  src: [{ path: "./fonts/geist-latin.woff2", weight: "100 900", style: "normal" }],
});

const notoSinhala = localFont({
  variable: "--font-sinhala",
  display: "swap",
  src: [{ path: "./fonts/noto-sans-sinhala-sinhala-400-normal.woff2", weight: "400", style: "normal" }],
});

const title = "English to Sinhala Subtitle Translator (SRT) | SubNexa";
const description = "Translate English SRT subtitles to Sinhala online, or download free Sinhala subtitles for movies and TV series. ඉංග්‍රීසි උපසිරැසි සිංහලට.";

export const metadata: Metadata = {
  metadataBase: new URL("https://subnexa.lk"),
  title,
  description,
  openGraph: { title, description, siteName: "SubNexa", type: "website", images: ["/SubNexa_Logo_Transparent.png"] },
  twitter: { card: "summary", title, description },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${notoSinhala.variable} h-full antialiased`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("subnexa-theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark");}catch(e){}})();`,
          }}
        />
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5385625805186296"
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <TooltipProvider>{children}</TooltipProvider>
        <BackendWarmup />
        <UserPresence />
        <Toaster theme="system" position="bottom-right" />
      </body>
    </html>
  );
}
