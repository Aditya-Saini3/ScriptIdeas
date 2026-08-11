import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScriptIdeas",
  description: "Scrape X and turn what's working into content ideas.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <div className="mx-auto flex min-h-screen w-full max-w-[1400px] flex-col lg:flex-row">
          <header className="shrink-0 border-line lg:w-60 lg:border-r">
            <div className="flex items-center justify-between gap-4 px-6 py-5 lg:block">
              <Link href="/" className="block">
                <span className="text-[15px] font-semibold tracking-tight">
                  Script<span className="text-series-1">Ideas</span>
                </span>
                <span className="mt-0.5 hidden text-xs text-ink-3 lg:block">
                  X → content ideas
                </span>
              </Link>
              <Nav />
            </div>
          </header>

          <main className="min-w-0 flex-1 px-6 pb-24 pt-4 lg:px-10 lg:pt-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
