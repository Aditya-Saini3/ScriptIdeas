import { describe, expect, it } from "vitest";
import { classifyFormat, extractHook, hookTemplate } from "@/lib/analyze/formats";

describe("classifyFormat", () => {
  const cases: Array<[string, string]> = [
    ["Here is what I learned 🧵", "thread"],
    ["1/ We cut latency by half this week", "thread"],
    ["7 things I wish I knew about pricing", "listicle"],
    ["My stack:\n- Postgres\n- Redis\n- a cron job", "listicle"],
    ["Here's how we migrated 400 tables", "how-to"],
    ["Unpopular opinion: RAG is mostly search", "contrarian"],
    ["Stop writing hooks that bury the payoff", "contrarian"],
    ["Conversion dropped 9% and revenue went up 27%", "data-point"],
    ["Last year we bet on the wrong database", "story"],
    ["What are you all using for evals?", "question"],
    ["Bookmark this — the only three docs I open", "resource"],
    ["Introducing pgbench-lite, a tiny harness", "announcement"],
    ["The build is green and I have no idea why", "observation"],
  ];

  for (const [text, expected] of cases) {
    it(`classifies "${text.slice(0, 40)}…" as ${expected}`, () => {
      expect(classifyFormat(text)).toBe(expected);
    });
  }

  it("prefers the more specific rule when several could match", () => {
    // Contains both a thread marker and a number-led list; thread wins.
    expect(classifyFormat("🧵 5 things about caching")).toBe("thread");
  });
});

describe("extractHook", () => {
  it("takes the first non-empty line", () => {
    expect(extractHook("\n\nThe real hook\nsecond line")).toBe("The real hook");
  });

  it("cuts a long opening paragraph at the first sentence", () => {
    const text = `${"A".repeat(60)}. ${"B".repeat(200)}`;
    expect(extractHook(text)).toBe(`${"A".repeat(60)}.`);
  });

  it("truncates with an ellipsis when there is no sentence break", () => {
    const hook = extractHook("x".repeat(300));
    expect(hook.length).toBe(140);
    expect(hook.endsWith("…")).toBe(true);
  });

  it("collapses runs of whitespace", () => {
    expect(extractHook("too    many     spaces")).toBe("too many spaces");
  });
});

describe("hookTemplate", () => {
  it("masks the specifics and keeps the structure", () => {
    expect(hookTemplate("I spent 6 months and $12,000 building this with @someone")).toBe(
      "I spent [number] months and [amount] building this with [person]",
    );
  });

  it("masks percentages and links", () => {
    expect(hookTemplate("Conversion rose 27% after https://example.com/post")).toBe(
      "Conversion rose [percent] after [link]",
    );
  });
});
