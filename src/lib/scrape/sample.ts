import { SAMPLE_AUTHORS, SAMPLE_POSTS } from "./sample-data";
import type { FetchArgs, RawPost, ScrapeProvider } from "./types";

const AUTHORS = new Map(SAMPLE_AUTHORS.map((a) => [a.handle, a]));

/**
 * The zero-config provider. Serves the bundled corpus so every view in the app
 * has something in it before you've wired up any credentials, and so the
 * analysis code has a stable fixture to be developed against.
 */
export const sampleProvider: ScrapeProvider = {
  id: "sample",
  label: "Bundled sample data",
  requirement: "No setup — a built-in corpus for exploring the app.",
  isConfigured: () => true,
  metrics: {
    likes: true,
    reposts: true,
    replies: true,
    quotes: true,
    bookmarks: true,
    views: true,
  },

  async fetch({ kind, value, limit }: FetchArgs): Promise<RawPost[]> {
    const now = Date.now();
    const needle = value.trim().replace(/^@/, "").toLowerCase();

    const matches = SAMPLE_POSTS.filter((p) => {
      if (kind === "handle") return p.handle.toLowerCase() === needle;
      if (!needle) return true;
      // Treat a query as a set of terms that must all appear.
      return needle
        .split(/\s+/)
        .filter((t) => t && !t.startsWith("-"))
        .every((term) => p.text.toLowerCase().includes(term));
    });

    return matches.slice(0, limit).map((p) => {
      const author = AUTHORS.get(p.handle);
      return {
        // Stable across runs so re-scraping updates rather than duplicates.
        id: `${p.handle}-${p.hoursAgo}`,
        url: `https://x.com/${p.handle}/status/${p.handle}-${p.hoursAgo}`,
        text: p.text,
        lang: "en",
        authorHandle: p.handle,
        authorName: author?.name ?? null,
        authorFollowers: author?.followers ?? null,
        createdAt: new Date(now - p.hoursAgo * 36e5).toISOString(),
        likes: p.likes,
        reposts: p.reposts,
        replies: p.replies,
        quotes: p.quotes,
        bookmarks: p.bookmarks,
        views: p.views,
        isReply: p.isReply ?? false,
        isRepost: false,
        hasMedia: p.hasMedia ?? false,
        hasLink: p.hasLink ?? /https?:\/\//.test(p.text),
      };
    });
  },
};

/** Every handle in the bundled corpus — used to seed sources on first run. */
export const SAMPLE_HANDLES = SAMPLE_AUTHORS.map((a) => a.handle);
