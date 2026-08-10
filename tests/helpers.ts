import type { Post } from "@/lib/types";

let counter = 0;

/** Minimal post factory so tests only state the fields they care about. */
export function makePost(overrides: Partial<Post> = {}): Post {
  counter += 1;
  return {
    id: `sample:${counter}`,
    provider: "sample",
    sourceId: null,
    url: null,
    text: "a post",
    lang: "en",
    authorHandle: "someone",
    authorName: "Some One",
    authorFollowers: 10_000,
    createdAt: new Date("2026-01-10T12:00:00Z").toISOString(),
    likes: 0,
    reposts: 0,
    replies: 0,
    quotes: 0,
    bookmarks: 0,
    views: 0,
    isReply: false,
    isRepost: false,
    hasMedia: false,
    hasLink: false,
    fetchedAt: new Date("2026-01-10T12:00:00Z").toISOString(),
    ...overrides,
  };
}

/** `n` posts by one author, each with the given like count. */
export function postsFor(handle: string, likes: number[], extra: Partial<Post> = {}): Post[] {
  return likes.map((n, i) =>
    makePost({
      authorHandle: handle,
      likes: n,
      createdAt: new Date(Date.UTC(2026, 0, 10 - i, 12)).toISOString(),
      ...extra,
    }),
  );
}
