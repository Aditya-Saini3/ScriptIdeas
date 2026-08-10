import {
  authorStats,
  formatStats,
  median,
  outliers,
  scorePosts,
  type AuthorStat,
  type FormatStat,
} from "./analyze/engagement";
import { extractHookPatterns, type HookPattern } from "./analyze/ideas";
import { extractTopics } from "./analyze/topics";
import { listPosts, type PostQuery } from "./db";
import type { ScoredPost, Topic } from "./types";

export interface Insights {
  posts: ScoredPost[];
  topics: Topic[];
  outliers: ScoredPost[];
  authors: AuthorStat[];
  formats: FormatStat[];
  hookPatterns: HookPattern[];
  totals: {
    posts: number;
    authors: number;
    medianEngagement: number;
    /** Days between the oldest and newest post actually in the window. */
    windowDays: number;
    outlierCount: number;
  };
}

/**
 * The one call every read-only page makes. Loads posts, scores them, and runs
 * the whole analysis pass in memory.
 *
 * This is deliberately not cached: the corpus is small (hundreds to a few
 * thousand posts), SQLite is local, and the entire pass takes single-digit
 * milliseconds. Caching it would mean a scrape wouldn't show up until something
 * invalidated it, which is a worse trade at this size.
 */
export function buildInsights(query: PostQuery = {}): Insights {
  const posts = scorePosts(listPosts({ limit: 1000, ...query }));

  const topics = extractTopics(posts);
  const authors = authorStats(posts);
  const formats = formatStats(posts);
  const outlierPosts = outliers(posts);

  const times = posts.map((p) => Date.parse(p.createdAt));
  const windowDays =
    times.length > 1 ? (Math.max(...times) - Math.min(...times)) / 864e5 : 0;

  return {
    posts,
    topics,
    outliers: outlierPosts,
    authors,
    formats,
    hookPatterns: extractHookPatterns(posts),
    totals: {
      posts: posts.length,
      authors: authors.length,
      medianEngagement: median(posts.map((p) => p.engagement)),
      windowDays: Math.round(windowDays * 10) / 10,
      outlierCount: outlierPosts.length,
    },
  };
}
