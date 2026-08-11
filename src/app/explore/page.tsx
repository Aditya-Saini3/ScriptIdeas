import Link from "next/link";
import { PostCard } from "@/components/post-card";
import { EmptyState, PageHeader } from "@/components/ui";
import { buildInsights } from "@/lib/insights";
import { FORMAT_LABELS, FORMATS, type Format, type ScoredPost } from "@/lib/types";

export const dynamic = "force-dynamic";

const SORTS = {
  outlier: { label: "Outlier score", compare: (a: ScoredPost, b: ScoredPost) => b.outlier - a.outlier },
  engagement: { label: "Engagement", compare: (a: ScoredPost, b: ScoredPost) => b.engagement - a.engagement },
  velocity: { label: "Engagement / hour", compare: (a: ScoredPost, b: ScoredPost) => b.velocity - a.velocity },
  recent: {
    label: "Most recent",
    compare: (a: ScoredPost, b: ScoredPost) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  },
} as const;

type SortKey = keyof typeof SORTS;

const WINDOWS = [
  { value: "", label: "All time" },
  { value: "7", label: "Last 7 days" },
  { value: "14", label: "Last 14 days" },
  { value: "30", label: "Last 30 days" },
];

const SELECT_CLASS =
  "rounded-md border border-line bg-surface-1 px-2.5 py-2 text-[13px] text-ink";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const first = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };

  const q = first("q");
  const author = first("author");
  const days = first("days");
  const formatFilter = first("format") as Format | "";
  const sortKey: SortKey = (first("sort") as SortKey) in SORTS ? (first("sort") as SortKey) : "outlier";

  // Scoring is corpus-relative, so score the whole window first and filter after
  // — otherwise an author filter would make every post look like a 1.0× outlier
  // against a baseline computed from that author alone.
  const insights = buildInsights({ days: days ? Number(days) : undefined });

  const needle = q.toLowerCase();
  const posts = insights.posts
    .filter((p) => (needle ? p.text.toLowerCase().includes(needle) : true))
    .filter((p) => (author ? p.authorHandle.toLowerCase() === author.toLowerCase() : true))
    .filter((p) => (formatFilter ? p.format === formatFilter : true))
    .sort(SORTS[sortKey].compare);

  const authors = [...insights.authors].sort((a, b) => a.handle.localeCompare(b.handle));

  return (
    <>
      <PageHeader
        title="Explore"
        description="Every post in the corpus, scored against its own author's baseline rather than raw follower count."
      />

      <form method="get" className="mb-6 flex flex-wrap items-center gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search post text…"
          className="min-w-[14rem] flex-1 rounded-md border border-line bg-surface-1 px-3 py-2 text-[13px] text-ink placeholder:text-ink-3"
          aria-label="Search post text"
        />

        <select name="author" defaultValue={author} className={SELECT_CLASS} aria-label="Account">
          <option value="">All accounts</option>
          {authors.map((a) => (
            <option key={a.handle} value={a.handle}>
              @{a.handle}
            </option>
          ))}
        </select>

        <select name="format" defaultValue={formatFilter} className={SELECT_CLASS} aria-label="Format">
          <option value="">All formats</option>
          {FORMATS.map((f) => (
            <option key={f} value={f}>
              {FORMAT_LABELS[f]}
            </option>
          ))}
        </select>

        <select name="days" defaultValue={days} className={SELECT_CLASS} aria-label="Time window">
          {WINDOWS.map((w) => (
            <option key={w.value} value={w.value}>
              {w.label}
            </option>
          ))}
        </select>

        <select name="sort" defaultValue={sortKey} className={SELECT_CLASS} aria-label="Sort by">
          {(Object.keys(SORTS) as SortKey[]).map((key) => (
            <option key={key} value={key}>
              {SORTS[key].label}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="rounded-md border border-transparent bg-series-1 px-3 py-2 text-[13px] font-medium text-white hover:opacity-90"
        >
          Apply
        </button>

        <Link href="/explore" className="px-2 py-2 text-[13px] text-ink-3 hover:text-ink">
          Reset
        </Link>
      </form>

      <p className="mb-4 text-[13px] text-ink-3">
        <span className="tabular-nums">{posts.length}</span>{" "}
        {posts.length === 1 ? "post" : "posts"}
        {insights.totals.posts !== posts.length && (
          <> of <span className="tabular-nums">{insights.totals.posts}</span> in the window</>
        )}
        , sorted by {SORTS[sortKey].label.toLowerCase()}.
      </p>

      {posts.length === 0 ? (
        <EmptyState title="Nothing matches those filters">
          <p>Widen the time window or clear the search to see more.</p>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {posts.slice(0, 200).map((post, i) => (
            <PostCard key={post.id} post={post} rank={i + 1} />
          ))}
        </div>
      )}
    </>
  );
}
