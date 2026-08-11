import type { Post, ScoredPost } from "../types";
import { classifyFormat, extractHook } from "./formats";

/**
 * Actions are weighted by how much intent they signal. A like is cheap; a
 * bookmark means "I want this later" and a repost means "I'll put my name on
 * this" — those are the signals worth optimising content against.
 *
 * Views are deliberately excluded: impressions measure how much the algorithm
 * pushed a post, not how much anyone cared about it.
 */
export const WEIGHTS = {
  likes: 1,
  replies: 2,
  reposts: 3,
  quotes: 4,
  bookmarks: 5,
} as const;

export function engagementScore(p: Post): number {
  return (
    p.likes * WEIGHTS.likes +
    p.replies * WEIGHTS.replies +
    p.reposts * WEIGHTS.reposts +
    p.quotes * WEIGHTS.quotes +
    p.bookmarks * WEIGHTS.bookmarks
  );
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** An author needs at least this many posts before we trust their own baseline. */
const MIN_POSTS_FOR_OWN_BASELINE = 4;

/**
 * Turn raw posts into scored ones.
 *
 * The number that matters is `outlier`: engagement divided by what that author
 * normally gets. A 400-like post from someone who averages 2,000 is a miss; the
 * same 400 from someone who averages 30 is the thing you want to study. Raw
 * engagement just ranks the biggest accounts, which tells you nothing.
 */
export function scorePosts(posts: Post[], now = Date.now()): ScoredPost[] {
  const engagements = posts.map(engagementScore);
  const globalMedian = Math.max(median(engagements), 1);

  const byAuthor = new Map<string, number[]>();
  posts.forEach((p, i) => {
    const list = byAuthor.get(p.authorHandle);
    if (list) list.push(engagements[i]);
    else byAuthor.set(p.authorHandle, [engagements[i]]);
  });

  const baselines = new Map<string, number>();
  for (const [handle, values] of byAuthor) {
    baselines.set(
      handle,
      values.length >= MIN_POSTS_FOR_OWN_BASELINE
        ? Math.max(median(values), 1)
        : globalMedian,
    );
  }

  return posts.map((p, i) => {
    const engagement = engagements[i];
    const baseline = baselines.get(p.authorHandle) ?? globalMedian;
    const ageHours = Math.max((now - Date.parse(p.createdAt)) / 36e5, 1);

    return {
      ...p,
      engagement,
      outlier: engagement / baseline,
      velocity: engagement / ageHours,
      perMille:
        p.authorFollowers && p.authorFollowers > 0
          ? (engagement / p.authorFollowers) * 1000
          : null,
      format: classifyFormat(p.text),
      hook: extractHook(p.text),
    };
  });
}

/** Posts that beat their author's own baseline by `threshold`x or more. */
export function outliers(posts: ScoredPost[], threshold = 1.5): ScoredPost[] {
  return posts
    .filter((p) => p.outlier >= threshold)
    .sort((a, b) => b.outlier - a.outlier);
}

/** Per-author roll-up for the dashboard's "who to study" table. */
export interface AuthorStat {
  handle: string;
  name: string | null;
  followers: number | null;
  posts: number;
  medianEngagement: number;
  bestOutlier: number;
  topFormat: string;
}

export function authorStats(posts: ScoredPost[]): AuthorStat[] {
  const groups = new Map<string, ScoredPost[]>();
  for (const p of posts) {
    const list = groups.get(p.authorHandle);
    if (list) list.push(p);
    else groups.set(p.authorHandle, [p]);
  }

  return [...groups.entries()]
    .map(([handle, group]) => {
      const formatCounts = new Map<string, number>();
      for (const p of group) {
        formatCounts.set(p.format, (formatCounts.get(p.format) ?? 0) + 1);
      }
      const topFormat = [...formatCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];

      return {
        handle,
        name: group[0].authorName,
        followers: group[0].authorFollowers,
        posts: group.length,
        medianEngagement: median(group.map((p) => p.engagement)),
        bestOutlier: Math.max(...group.map((p) => p.outlier)),
        topFormat,
      };
    })
    .sort((a, b) => b.medianEngagement - a.medianEngagement);
}

/** How each format performs across the corpus, for the dashboard breakdown. */
export interface FormatStat {
  format: string;
  posts: number;
  medianEngagement: number;
  medianOutlier: number;
  share: number;
}

export function formatStats(posts: ScoredPost[]): FormatStat[] {
  const groups = new Map<string, ScoredPost[]>();
  for (const p of posts) {
    const list = groups.get(p.format);
    if (list) list.push(p);
    else groups.set(p.format, [p]);
  }

  return [...groups.entries()]
    .map(([format, group]) => ({
      format,
      posts: group.length,
      medianEngagement: median(group.map((p) => p.engagement)),
      medianOutlier: median(group.map((p) => p.outlier)),
      share: group.length / Math.max(posts.length, 1),
    }))
    .sort((a, b) => b.medianOutlier - a.medianOutlier);
}
