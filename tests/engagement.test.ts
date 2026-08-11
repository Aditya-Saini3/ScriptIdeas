import { describe, expect, it } from "vitest";
import {
  authorStats,
  engagementScore,
  formatStats,
  median,
  outliers,
  scorePosts,
} from "@/lib/analyze/engagement";
import { makePost, postsFor } from "./helpers";

describe("median", () => {
  it("returns 0 for an empty set", () => {
    expect(median([])).toBe(0);
  });

  it("averages the middle pair for an even count", () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it("does not depend on input order", () => {
    expect(median([9, 1, 5])).toBe(median([1, 5, 9]));
  });
});

describe("engagementScore", () => {
  it("weights saves and reposts above likes", () => {
    const likeOnly = engagementScore(makePost({ likes: 10 }));
    const bookmarkOnly = engagementScore(makePost({ bookmarks: 10 }));
    const repostOnly = engagementScore(makePost({ reposts: 10 }));

    expect(bookmarkOnly).toBeGreaterThan(repostOnly);
    expect(repostOnly).toBeGreaterThan(likeOnly);
  });

  it("ignores views entirely", () => {
    expect(engagementScore(makePost({ likes: 5, views: 1_000_000 }))).toBe(
      engagementScore(makePost({ likes: 5, views: 0 })),
    );
  });
});

describe("scorePosts", () => {
  it("measures a post against its own author's baseline, not the corpus", () => {
    // A big account whose posts all do ~1000, and a small one that does ~10
    // except for a single breakout at 100.
    const posts = [
      ...postsFor("big", [1000, 1000, 1000, 1000, 1000]),
      ...postsFor("small", [10, 10, 10, 10, 100]),
    ];

    const scored = scorePosts(posts);
    const breakout = scored.find((p) => p.authorHandle === "small" && p.likes === 100);
    const typicalBig = scored.find((p) => p.authorHandle === "big");

    // Raw engagement says the big account wins by 10x.
    expect(typicalBig!.engagement).toBeGreaterThan(breakout!.engagement);
    // Outlier scoring says the breakout is the interesting one.
    expect(breakout!.outlier).toBeGreaterThan(typicalBig!.outlier);
    expect(breakout!.outlier).toBeCloseTo(10, 1);
    expect(typicalBig!.outlier).toBeCloseTo(1, 1);
  });

  it("falls back to the corpus baseline for thinly-sampled authors", () => {
    // "newcomer" has one post; with a self-baseline its outlier would be exactly
    // 1.0, hiding the fact that it beat everyone else.
    const posts = [
      ...postsFor("regular", [100, 100, 100, 100, 100]),
      makePost({ authorHandle: "newcomer", likes: 900 }),
    ];

    const scored = scorePosts(posts);
    const newcomer = scored.find((p) => p.authorHandle === "newcomer");
    expect(newcomer!.outlier).toBeGreaterThan(5);
  });

  it("computes velocity per hour and engagement per 1k followers", () => {
    const now = Date.parse("2026-01-10T12:00:00Z");
    const [scored] = scorePosts(
      [
        makePost({
          likes: 200,
          authorFollowers: 100_000,
          createdAt: new Date(now - 10 * 36e5).toISOString(),
        }),
      ],
      now,
    );

    expect(scored.velocity).toBeCloseTo(20, 5);
    expect(scored.perMille).toBeCloseTo(2, 5);
  });

  it("leaves perMille null when follower count is unknown", () => {
    const [scored] = scorePosts([makePost({ authorFollowers: null, likes: 10 })]);
    expect(scored.perMille).toBeNull();
  });
});

describe("outliers", () => {
  it("returns only posts over the threshold, best first", () => {
    const posts = [...postsFor("a", [10, 10, 10, 10, 10, 200, 60])];
    const result = outliers(scorePosts(posts), 1.5);

    expect(result.length).toBe(2);
    expect(result[0].likes).toBe(200);
    expect(result[1].likes).toBe(60);
  });
});

describe("roll-ups", () => {
  it("summarises authors by median engagement", () => {
    const scored = scorePosts([
      ...postsFor("high", [500, 500, 500, 500]),
      ...postsFor("low", [5, 5, 5, 5]),
    ]);
    const stats = authorStats(scored);

    expect(stats[0].handle).toBe("high");
    expect(stats[0].posts).toBe(4);
    expect(stats.at(-1)!.handle).toBe("low");
  });

  it("summarises formats with shares that sum to 1", () => {
    const scored = scorePosts([
      makePost({ text: "Unpopular opinion: this is wrong" }),
      makePost({ text: "How I shipped it in a week" }),
      makePost({ text: "Just an observation about the weather" }),
    ]);

    const stats = formatStats(scored);
    const total = stats.reduce((sum, s) => sum + s.share, 0);
    expect(total).toBeCloseTo(1, 5);
  });
});
