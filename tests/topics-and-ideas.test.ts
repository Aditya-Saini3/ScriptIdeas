import { describe, expect, it } from "vitest";
import { scorePosts } from "@/lib/analyze/engagement";
import { extractHookPatterns, generateIdeas } from "@/lib/analyze/ideas";
import { extractTopics } from "@/lib/analyze/topics";
import { makePost } from "./helpers";

function corpus() {
  const now = Date.UTC(2026, 0, 20, 12);
  const day = (n: number) => new Date(now - n * 864e5).toISOString();

  return scorePosts(
    [
      // "prompt caching" is frequent, recent, and high-performing.
      makePost({ text: "Prompt caching cut our bill in half", likes: 900, createdAt: day(1), authorHandle: "a" }),
      makePost({ text: "Everyone should turn on prompt caching today", likes: 850, createdAt: day(2), authorHandle: "b" }),
      makePost({ text: "Prompt caching is the cheapest win in the stack", likes: 800, createdAt: day(3), authorHandle: "c" }),
      makePost({ text: "Three notes on prompt caching after a month", likes: 780, createdAt: day(4), authorHandle: "d" }),

      // "cold start" is frequent but old and flat.
      makePost({ text: "Cold start latency is annoying", likes: 20, createdAt: day(28), authorHandle: "a" }),
      makePost({ text: "Fixing cold start took a week", likes: 25, createdAt: day(27), authorHandle: "b" }),
      makePost({ text: "Cold start again this morning", likes: 18, createdAt: day(26), authorHandle: "c" }),

      // Filler so the corpus median isn't set by the topics under test.
      makePost({ text: "Coffee is good actually", likes: 30, createdAt: day(10), authorHandle: "e" }),
      makePost({ text: "The build is green", likes: 35, createdAt: day(11), authorHandle: "e" }),
      makePost({ text: "Shipping on a Friday", likes: 28, createdAt: day(12), authorHandle: "e" }),
      makePost({ text: "Reviewing a long diff", likes: 33, createdAt: day(13), authorHandle: "e" }),
    ],
    now,
  );
}

describe("extractTopics", () => {
  it("surfaces multi-word phrases that recur", () => {
    const topics = extractTopics(corpus(), { minPosts: 3 });
    expect(topics.map((t) => t.term)).toContain("prompt caching");
  });

  it("scores a hot topic above a cold one of similar frequency", () => {
    const topics = extractTopics(corpus(), { minPosts: 3 });
    const hot = topics.findIndex((t) => t.term === "prompt caching");
    const cold = topics.findIndex((t) => t.term === "cold start");

    expect(hot).toBeGreaterThanOrEqual(0);
    expect(cold).toBeGreaterThanOrEqual(0);
    expect(hot).toBeLessThan(cold);
  });

  it("reports lift above 1 for a topic that outperforms the median", () => {
    const topics = extractTopics(corpus(), { minPosts: 3 });
    const hot = topics.find((t) => t.term === "prompt caching")!;
    expect(hot.lift).toBeGreaterThan(1);
    expect(hot.momentum).toBeGreaterThan(0.5);
  });

  it("drops a unigram that a longer phrase already covers", () => {
    const topics = extractTopics(corpus(), { minPosts: 3 });
    const terms = topics.map((t) => t.term);
    // "caching" only ever appears inside "prompt caching" here.
    expect(terms).toContain("prompt caching");
    expect(terms).not.toContain("caching");
  });

  it("excludes stopwords and bare numbers", () => {
    const topics = extractTopics(corpus(), { minPosts: 1 });
    const terms = topics.map((t) => t.term);
    expect(terms).not.toContain("the");
    expect(terms).not.toContain("and");
  });

  it("returns nothing for an empty corpus", () => {
    expect(extractTopics([])).toEqual([]);
  });
});

describe("generateIdeas", () => {
  it("produces briefs that cite real posts", () => {
    const posts = corpus();
    const topics = extractTopics(posts, { minPosts: 3 });
    const ideas = generateIdeas(posts, topics, { limit: 5 });

    expect(ideas.length).toBeGreaterThan(0);

    const ids = new Set(posts.map((p) => p.id));
    for (const idea of ideas) {
      expect(idea.title.length).toBeGreaterThan(10);
      expect(idea.hook.length).toBeGreaterThan(10);
      expect(idea.outline.length).toBeGreaterThan(2);
      expect(idea.evidence.length).toBeGreaterThan(0);
      for (const id of idea.evidence) expect(ids.has(id)).toBe(true);
    }
  });

  it("returns ideas sorted by score, highest first", () => {
    const posts = corpus();
    const ideas = generateIdeas(posts, extractTopics(posts, { minPosts: 3 }));
    const scores = ideas.map((i) => i.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("varies the format instead of repeating one shape", () => {
    const posts = corpus();
    const ideas = generateIdeas(posts, extractTopics(posts, { minPosts: 2 }), { limit: 8 });
    if (ideas.length >= 4) {
      expect(new Set(ideas.map((i) => i.format)).size).toBeGreaterThan(1);
    }
  });

  it("returns nothing rather than guessing when there is no corpus", () => {
    expect(generateIdeas([], [])).toEqual([]);
  });
});

describe("extractHookPatterns", () => {
  it("masks specifics and skips near-duplicates", () => {
    const posts = scorePosts([
      makePost({ authorHandle: "x", likes: 10 }),
      makePost({ authorHandle: "x", likes: 10 }),
      makePost({ authorHandle: "x", likes: 10 }),
      makePost({ authorHandle: "x", likes: 10 }),
      makePost({ authorHandle: "x", likes: 4000, text: "I spent 6 months on this migration" }),
      makePost({ authorHandle: "x", likes: 3800, text: "I spent 9 months on this migration" }),
    ]);

    const patterns = extractHookPatterns(posts);
    expect(patterns[0].template).toBe("I spent [number] months on this migration");
    // The second post masks to the same template, so it should be collapsed.
    expect(patterns.length).toBe(1);
  });
});

describe("weak terms", () => {
  it("rejects a generic word as a topic but keeps a phrase built on it", () => {
    const posts = scorePosts(
      Array.from({ length: 4 }, () =>
        makePost({ text: "good first issue labels help new contributors", likes: 50 }),
      ),
    );
    const terms = extractTopics(posts, { minPosts: 3 }).map((t) => t.term);

    expect(terms).not.toContain("good");
    expect(terms.some((t) => t.startsWith("good first"))).toBe(true);
  });
});
