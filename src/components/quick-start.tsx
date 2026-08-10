"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "./button";

/**
 * First-run path: register the bundled sample accounts and scrape them in one
 * click, so a fresh install goes from empty to a populated dashboard without
 * the user having to think of ten handles or configure a provider first.
 */
export function QuickStart() {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await fetch("/api/sources/seed", { method: "POST" });
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Scrape failed");
      }
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the sample data.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className={buttonClass("primary")}
      >
        {busy ? "Loading sample data…" : "Load sample data"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-series-2">
          {error}
        </p>
      )}
    </div>
  );
}
