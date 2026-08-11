import Link from "next/link";
import { GenerateIdeas } from "@/components/generate-ideas";
import { IdeaActions } from "@/components/idea-actions";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { isAiConfigured } from "@/lib/analyze/ideas-ai";
import { getPostsByIds, listIdeas } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { FORMAT_LABELS, type Idea, type IdeaStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const TABS: Array<{ value: IdeaStatus | "all"; label: string }> = [
  { value: "new", label: "New" },
  { value: "saved", label: "Saved" },
  { value: "drafted", label: "Drafted" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All" },
];

export default async function IdeasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = (rawStatus ?? "new") as IdeaStatus | "all";

  const all = listIdeas();
  const ideas = status === "all" ? all : all.filter((i) => i.status === status);

  const counts = all.reduce<Record<string, number>>((acc, idea) => {
    acc[idea.status] = (acc[idea.status] ?? 0) + 1;
    return acc;
  }, {});

  // One lookup for every idea's evidence rather than one per idea.
  const evidencePosts = new Map(
    getPostsByIds([...new Set(ideas.flatMap((i) => i.evidence))]).map((p) => [p.id, p]),
  );

  return (
    <>
      <PageHeader
        title="Ideas"
        description="Briefs built from what's actually performing in your corpus. Every one cites the posts it came from."
        action={
          all.length > 0 ? (
            <a
              href={`/api/export?type=ideas&status=${status}`}
              className="text-[13px] text-series-1 hover:underline"
            >
              Export as Markdown ↓
            </a>
          ) : null
        }
      />

      <GenerateIdeas aiAvailable={isAiConfigured()} />

      <nav className="mt-6 flex flex-wrap gap-1 border-b border-line pb-3">
        {TABS.map((tab) => {
          const active = tab.value === status;
          const count = tab.value === "all" ? all.length : (counts[tab.value] ?? 0);
          return (
            <Link
              key={tab.value}
              href={`/ideas?status=${tab.value}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-[13px] transition-colors ${
                active
                  ? "bg-surface-2 font-medium text-ink"
                  : "text-ink-2 hover:bg-surface-2 hover:text-ink"
              }`}
            >
              {tab.label}{" "}
              <span className="tabular-nums text-ink-3">{count}</span>
            </Link>
          );
        })}
      </nav>

      {ideas.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={all.length === 0 ? "No ideas yet" : `Nothing in ${status}`}>
            {all.length === 0 ? (
              <p>
                Generate a batch above. If your corpus is empty, scrape something first from{" "}
                <Link href="/sources" className="text-series-1 hover:underline">
                  Sources
                </Link>
                .
              </p>
            ) : (
              <p>Move ideas here as you work through them.</p>
            )}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-4">
          {ideas.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} evidencePosts={evidencePosts} />
          ))}
        </div>
      )}
    </>
  );
}

function IdeaCard({
  idea,
  evidencePosts,
}: {
  idea: Idea;
  evidencePosts: Map<string, { url: string | null; authorHandle: string; text: string }>;
}) {
  return (
    <article className="rounded-xl border border-line bg-surface-1 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-snug text-ink">{idea.title}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge>{FORMAT_LABELS[idea.format]}</Badge>
            {idea.topics.slice(0, 3).map((t) => (
              <Badge key={t} tone="accent">
                {t}
              </Badge>
            ))}
            <span className="text-[11px] text-ink-3">
              {idea.generator === "claude" ? "Claude" : "Built-in"} ·{" "}
              <span className="tabular-nums">score {idea.score.toFixed(1)}</span> ·{" "}
              {timeAgo(idea.createdAt)}
            </span>
          </div>
        </div>
        <IdeaActions idea={idea} />
      </div>

      <blockquote className="mt-4 border-l-2 border-series-1 pl-3 text-[13px] leading-relaxed text-ink">
        {idea.hook}
      </blockquote>

      {idea.angle && (
        <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{idea.angle}</p>
      )}

      {idea.outline.length > 0 && (
        <ol className="mt-4 flex flex-col gap-1.5">
          {idea.outline.map((step, i) => (
            <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-2">
              <span className="shrink-0 tabular-nums text-ink-3">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}

      {idea.evidence.length > 0 && (
        <details className="mt-4 border-t border-line pt-3">
          <summary className="cursor-pointer text-xs text-ink-3 hover:text-ink-2">
            Evidence — {idea.evidence.length}{" "}
            {idea.evidence.length === 1 ? "post" : "posts"} this came from
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {idea.evidence.map((id) => {
              const post = evidencePosts.get(id);
              if (!post) {
                return (
                  <li key={id} className="text-xs text-ink-3">
                    {id} — no longer in the corpus
                  </li>
                );
              }
              return (
                <li key={id} className="text-xs leading-relaxed text-ink-2">
                  <span className="text-ink-3">@{post.authorHandle}</span>{" "}
                  {post.text.slice(0, 160)}
                  {post.text.length > 160 && "…"}{" "}
                  {post.url && (
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-series-1 hover:underline"
                    >
                      open
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </article>
  );
}
