"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "./button";

export function GenerateIdeas({ aiAvailable }: { aiAvailable: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [useAi, setUseAi] = useState(aiAvailable);
  const [brief, setBrief] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function generate() {
    setBusy(true);
    setMessage(null);
    setFailed(false);

    try {
      const res = await fetch("/api/ideas/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useAi, brief: brief.trim() || undefined }),
      });
      const data = (await res.json()) as {
        created?: number;
        generator?: string;
        note?: string;
        error?: string;
      };

      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);

      const created = data.created ?? 0;
      setMessage(
        [
          created === 0
            ? "No new ideas — everything generated was already on the board."
            : `${created} new ${created === 1 ? "idea" : "ideas"} from the ${data.generator} generator.`,
          data.note,
        ]
          .filter(Boolean)
          .join(" "),
      );
      startTransition(() => router.refresh());
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setBusy(false);
    }
  }

  const working = busy || isPending;

  return (
    <div className="rounded-xl border border-line bg-surface-1 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Generate ideas</h2>
          <p className="mt-1 text-[13px] text-ink-3">
            Reads the topics and outlier posts currently in your corpus.
          </p>
        </div>
        <button
          type="button"
          onClick={generate}
          disabled={working}
          className={buttonClass("primary")}
        >
          {working ? "Thinking…" : "Generate"}
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <label
          className={`flex items-start gap-2.5 text-[13px] ${
            aiAvailable ? "text-ink-2" : "text-ink-3"
          }`}
        >
          <input
            type="checkbox"
            checked={useAi && aiAvailable}
            disabled={!aiAvailable}
            onChange={(e) => setUseAi(e.target.checked)}
            className="mt-0.5 accent-[var(--series-1)]"
          />
          <span>
            Write ideas with Claude
            {!aiAvailable && (
              <span className="block text-xs text-ink-3">
                Set <code className="font-mono">ANTHROPIC_API_KEY</code> in{" "}
                <code className="font-mono">.env.local</code> to enable. Without it the
                built-in generator runs offline.
              </span>
            )}
          </span>
        </label>

        {useAi && aiAvailable && (
          <input
            type="text"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Optional steer — e.g. 'for solo founders, skip anything about hiring'"
            className="w-full rounded-md border border-line bg-surface-0 px-3 py-2 text-[13px] text-ink placeholder:text-ink-3"
          />
        )}
      </div>

      {message && (
        <p
          role="status"
          className={`mt-3 text-xs ${failed ? "text-series-2" : "text-ink-3"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
