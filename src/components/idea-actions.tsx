"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Idea, IdeaStatus } from "@/lib/types";
import { buttonClass } from "./button";

const NEXT_STATUS: Partial<Record<IdeaStatus, { to: IdeaStatus; label: string }>> = {
  new: { to: "saved", label: "Save" },
  saved: { to: "drafted", label: "Mark drafted" },
  drafted: { to: "saved", label: "Back to saved" },
  archived: { to: "new", label: "Restore" },
};

export function IdeaActions({ idea }: { idea: Idea }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function setStatus(status: IdeaStatus) {
    setBusy(true);
    await fetch(`/api/ideas/${idea.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    startTransition(() => router.refresh());
  }

  async function remove() {
    setBusy(true);
    await fetch(`/api/ideas/${idea.id}`, { method: "DELETE" });
    setBusy(false);
    startTransition(() => router.refresh());
  }

  async function copyBrief() {
    const markdown = [
      `# ${idea.title}`,
      "",
      `**Hook:** ${idea.hook}`,
      "",
      idea.angle ? `**Why now:** ${idea.angle}` : "",
      "",
      "## Outline",
      ...idea.outline.map((step) => `- ${step}`),
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard needs a secure context; the export endpoint is the fallback.
      setCopied(false);
    }
  }

  const next = NEXT_STATUS[idea.status];

  return (
    <div className="flex flex-wrap items-center gap-1">
      {next && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setStatus(next.to)}
          className={buttonClass("secondary")}
        >
          {next.label}
        </button>
      )}
      <button type="button" onClick={copyBrief} className={buttonClass("ghost")}>
        {copied ? "Copied" : "Copy brief"}
      </button>
      {idea.status !== "archived" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => setStatus("archived")}
          className={buttonClass("ghost")}
        >
          Archive
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          className={buttonClass("danger")}
        >
          Delete
        </button>
      )}
    </div>
  );
}
