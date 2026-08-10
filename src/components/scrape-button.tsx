"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ScrapeResult } from "@/lib/scrape";
import { buttonClass } from "./button";

export function ScrapeButton({
  sourceId,
  label = "Run scrape",
  variant = "primary",
}: {
  /** Omit to scrape every enabled source. */
  sourceId?: number;
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function run() {
    setBusy(true);
    setMessage(null);
    setFailed(false);

    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sourceId ? { sourceId } : {}),
      });
      const data = (await res.json()) as {
        results?: ScrapeResult[];
        error?: string;
      };

      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);

      const results = data.results ?? [];
      const fetched = results.reduce((n, r) => n + r.fetched, 0);
      const inserted = results.reduce((n, r) => n + r.inserted, 0);
      const errors = results.filter((r) => r.error);

      setFailed(errors.length > 0);
      setMessage(
        errors.length > 0
          ? `${errors.length} of ${results.length} failed — ${errors[0].error}`
          : `${fetched} posts fetched, ${inserted} new.`,
      );

      // Every page reads straight from SQLite, so a refresh is all it takes.
      startTransition(() => router.refresh());
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Scrape failed.");
    } finally {
      setBusy(false);
    }
  }

  const working = busy || isPending;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button
        type="button"
        onClick={run}
        disabled={working}
        className={buttonClass(variant)}
      >
        {working ? "Scraping…" : label}
      </button>
      {message && (
        <span
          role="status"
          className={`text-xs ${failed ? "text-series-2" : "text-ink-3"}`}
        >
          {message}
        </span>
      )}
    </div>
  );
}
