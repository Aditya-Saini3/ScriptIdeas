"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ProviderId, Source, SourceKind } from "@/lib/types";
import { buttonClass } from "./button";

interface ProviderOption {
  id: ProviderId;
  label: string;
  configured: boolean;
  isDefault: boolean;
}

export function AddSourceForm({ providers }: { providers: ProviderOption[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [kind, setKind] = useState<SourceKind>("handle");
  const [value, setValue] = useState("");
  const [provider, setProvider] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          value: value.trim(),
          provider: provider || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not add source");

      setValue("");
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add source");
    } finally {
      setBusy(false);
    }
  }

  const defaultProvider = providers.find((p) => p.isDefault);

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as SourceKind)}
          className="rounded-md border border-line bg-surface-0 px-2.5 py-2 text-[13px] text-ink"
          aria-label="Source type"
        >
          <option value="handle">Handle</option>
          <option value="query">Search query</option>
        </select>

        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            kind === "handle" ? "@handle to track" : 'e.g. "prompt caching" lang:en'
          }
          className="min-w-[16rem] flex-1 rounded-md border border-line bg-surface-0 px-3 py-2 text-[13px] text-ink placeholder:text-ink-3"
          aria-label="Handle or query"
        />

        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="rounded-md border border-line bg-surface-0 px-2.5 py-2 text-[13px] text-ink"
          aria-label="Scraper"
        >
          <option value="">Default ({defaultProvider?.label ?? "sample"})</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.configured}>
              {p.label}
              {p.configured ? "" : " — not configured"}
            </option>
          ))}
        </select>

        <button type="submit" disabled={busy} className={buttonClass("primary")}>
          {busy ? "Adding…" : "Add source"}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs text-series-2">
          {error}
        </p>
      )}
    </form>
  );
}

export function SourceControls({ source }: { source: Source }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  async function call(method: "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    await fetch(`/api/sources/${source.id}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    setBusy(false);
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => call("PATCH", { enabled: !source.enabled })}
        className={buttonClass("ghost")}
      >
        {source.enabled ? "Disable" : "Enable"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => call("DELETE")}
        className={buttonClass("danger")}
      >
        Remove
      </button>
    </div>
  );
}

export function SeedSamplesButton() {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      className={buttonClass("secondary")}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/sources/seed", { method: "POST" });
        setBusy(false);
        startTransition(() => router.refresh());
      }}
    >
      {busy ? "Adding…" : "Add sample accounts"}
    </button>
  );
}
