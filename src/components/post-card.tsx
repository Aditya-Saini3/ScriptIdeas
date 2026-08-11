import { compact, multiplier, timeAgo } from "@/lib/format";
import { FORMAT_LABELS, type ScoredPost } from "@/lib/types";
import { Badge } from "./ui";

export function PostCard({ post, rank }: { post: ScoredPost; rank?: number }) {
  return (
    <article className="rounded-xl border border-line bg-surface-1 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          {rank !== undefined && (
            <span className="text-[11px] tabular-nums text-ink-3">{rank}</span>
          )}
          <span className="truncate text-[13px] font-medium text-ink">
            {post.authorName ?? `@${post.authorHandle}`}
          </span>
          <span className="truncate text-xs text-ink-3">@{post.authorHandle}</span>
          <span className="shrink-0 text-xs text-ink-3">· {timeAgo(post.createdAt)}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Badge>{FORMAT_LABELS[post.format]}</Badge>
          <Badge tone="accent">{multiplier(post.outlier)}</Badge>
        </div>
      </div>

      <p className="post-text mt-3 text-[13px] leading-relaxed text-ink-2">{post.text}</p>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-nums text-ink-3">
        <span title="Weighted engagement">{compact(post.engagement)} engagement</span>
        <span>{compact(post.likes)} likes</span>
        <span>{compact(post.reposts)} reposts</span>
        <span>{compact(post.replies)} replies</span>
        {post.bookmarks > 0 && <span>{compact(post.bookmarks)} bookmarks</span>}
        {post.perMille !== null && (
          <span title="Weighted engagement per 1,000 followers">
            {post.perMille >= 100 ? compact(post.perMille) : post.perMille.toFixed(1)} per 1k
            followers
          </span>
        )}
        {post.url && (
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-series-1 hover:underline"
          >
            Open on X
          </a>
        )}
      </div>
    </article>
  );
}
