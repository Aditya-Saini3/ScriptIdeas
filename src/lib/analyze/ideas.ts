import type { NewIdea } from "../db";
import type { Format, ScoredPost, Topic } from "../types";
import { formatStats } from "./engagement";
import { hookTemplate } from "./formats";
import { topicScore } from "./topics";

/**
 * A brief is a format applied to a topic. These templates turn "people are
 * talking about X and Y format is working" into something you can actually sit
 * down and write, complete with a structure to fill in.
 */
type Brief = (topic: string, exemplar: ScoredPost) => {
  title: string;
  hook: string;
  outline: string[];
};

const BRIEFS: Record<Format, Brief> = {
  thread: (topic) => ({
    title: `Thread: the part of ${topic} nobody sequences properly`,
    hook: `Everyone has an opinion on ${topic}. Almost nobody walks through what actually happens, in order. 🧵`,
    outline: [
      `Post 1 — the claim, stated flatly. No throat-clearing, no "let me explain".`,
      `Post 2 — the setup: what people currently believe about ${topic} and why it's reasonable.`,
      `Posts 3–6 — one step each. Each post should survive being screenshotted alone.`,
      `Post 7 — the counterexample, so it reads as honest rather than promotional.`,
      `Final post — the one-line takeaway, then the ask.`,
    ],
  }),

  listicle: (topic) => ({
    title: `${5 + Math.floor(Math.random() * 4)} things about ${topic} that cost you time before you learn them`,
    hook: `Things I wish someone had told me about ${topic} before I spent a quarter finding out:`,
    outline: [
      `Pick items that are specific enough to be wrong — "be consistent" is not an item.`,
      `Front-load the two most surprising ones; most readers stop at #3.`,
      `Give each item a concrete number, name, or before/after.`,
      `Close with the item you're least sure about, framed as an open question.`,
    ],
  }),

  "how-to": (topic) => ({
    title: `How to actually do ${topic} (the version with the boring parts left in)`,
    hook: `Here's the exact process I use for ${topic}. It takes longer than the version you've seen.`,
    outline: [
      `State the outcome and the time cost up front — that's the honesty that earns the read.`,
      `Steps in order, each with the tool or command you actually run.`,
      `Name the step where people usually give up, and what to do there.`,
      `Show the output. A screenshot beats three sentences of description.`,
    ],
  }),

  contrarian: (topic) => ({
    title: `The case against how everyone is doing ${topic}`,
    hook: `Unpopular opinion: most of what's written about ${topic} optimises for the wrong thing.`,
    outline: [
      `Steelman the consensus first — one solid paragraph. Skipping this reads as trolling.`,
      `Name the specific assumption that breaks, and the conditions under which it breaks.`,
      `Bring evidence: your own numbers, or a case where the consensus advice failed.`,
      `Say what you'd do instead, concretely enough to be argued with.`,
    ],
  }),

  "data-point": (topic) => ({
    title: `The number that changed how I think about ${topic}`,
    hook: `We measured ${topic} for 30 days. One number was not what we expected.`,
    outline: [
      `Lead with the number alone. Context in the second line, never the first.`,
      `Explain the methodology in one sentence so it's credible without being a paper.`,
      `Show the comparison that makes the number mean something.`,
      `State what you changed as a result — the number is the setup, the decision is the payoff.`,
    ],
  }),

  story: (topic) => ({
    title: `What ${topic} looked like when it went wrong for us`,
    hook: `Last year we bet on ${topic} and it didn't work. Here's the part I'd want to read.`,
    outline: [
      `Anchor in time and stakes: when, what was on the line.`,
      `The decision, and why it was defensible with what you knew then.`,
      `The moment it turned — one scene, specific detail.`,
      `The lesson, stated in a way that's useful to someone who wasn't there.`,
    ],
  }),

  question: (topic) => ({
    title: `Open question: what's the honest state of ${topic}?`,
    hook: `Genuine question for people working on ${topic} — what's the thing you've stopped saying out loud?`,
    outline: [
      `Ask something you don't already have the answer to. Fake questions read as fake.`,
      `Give one line of your own position so people have something to push against.`,
      `Name the specific group you want to hear from.`,
      `Plan to reply to the first ten answers — the replies are the content.`,
    ],
  }),

  resource: (topic) => ({
    title: `The ${topic} references I actually keep open`,
    hook: `Bookmark-worthy ${topic} resources — the short list, not the 47-link dump.`,
    outline: [
      `Cap it at seven. A long list signals you haven't filtered.`,
      `One line per item on *when* you reach for it, not what it is.`,
      `Include at least one thing that isn't obvious to someone already in the field.`,
      `Say what you looked for and couldn't find — invites the best replies.`,
    ],
  }),

  announcement: (topic) => ({
    title: `Shipping notes: what we changed about ${topic}`,
    hook: `We shipped a change to ${topic} today. The interesting part is why it took three tries.`,
    outline: [
      `What's live, in one sentence a stranger could repeat.`,
      `The constraint that shaped the design — this is the part people stay for.`,
      `A before/after that's visible in a single image.`,
      `What's still broken, named honestly.`,
    ],
  }),

  observation: (topic) => ({
    title: `A pattern worth naming in ${topic}`,
    hook: `Noticing a pattern in ${topic} that I don't think has a name yet.`,
    outline: [
      `Describe the pattern in two sentences, without jargon.`,
      `Two examples from different contexts — that's what makes it a pattern.`,
      `Say why it happens, or admit you don't know.`,
      `Ask whether it already has a name. Half the value is in the replies.`,
    ],
  }),
};

export interface GenerateOptions {
  limit?: number;
  /** Only build ideas on topics with at least this much performance lift. */
  minLift?: number;
}

/**
 * Turn analysis into briefs, offline and deterministically.
 *
 * The pairing rule: take the topics with real momentum, and for each one use
 * the format that its own best-performing post used. That keeps the suggestion
 * grounded in something that demonstrably worked in this corpus rather than in
 * a generic idea of what does well on X.
 */
export function generateIdeas(
  posts: ScoredPost[],
  topics: Topic[],
  options: GenerateOptions = {},
): NewIdea[] {
  const limit = options.limit ?? 12;
  const minLift = options.minLift ?? 0.6;
  if (posts.length === 0 || topics.length === 0) return [];

  const byId = new Map(posts.map((p) => [p.id, p]));
  const formatPerformance = new Map(
    formatStats(posts).map((f) => [f.format, f.medianOutlier]),
  );

  const ideas: NewIdea[] = [];
  const usedFormats = new Map<Format, number>();

  for (const topic of topics) {
    if (ideas.length >= limit) break;
    if (topic.lift < minLift) continue;

    const exemplars = topic.examplePostIds
      .map((id) => byId.get(id))
      .filter((p): p is ScoredPost => Boolean(p));
    if (exemplars.length === 0) continue;

    const exemplar = exemplars[0];

    // Prefer the exemplar's own format, but avoid producing twelve threads in
    // a row — after two uses, fall back to the best format not yet over-used.
    let format = exemplar.format;
    if ((usedFormats.get(format) ?? 0) >= 2) {
      const alternative = [...formatPerformance.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([f]) => f as Format)
        .find((f) => (usedFormats.get(f) ?? 0) < 2);
      if (alternative) format = alternative;
    }
    usedFormats.set(format, (usedFormats.get(format) ?? 0) + 1);

    const brief = BRIEFS[format](topic.term, exemplar);
    const performance = formatPerformance.get(format) ?? 1;

    ideas.push({
      title: brief.title,
      hook: brief.hook,
      angle: buildAngle(topic, exemplar, format),
      format,
      outline: brief.outline,
      topics: [topic.term],
      evidence: exemplars.map((p) => p.id),
      score: Number((topicScore(topic) * Math.max(performance, 0.2)).toFixed(3)),
      generator: "heuristic",
    });
  }

  return ideas.sort((a, b) => b.score - a.score);
}

function buildAngle(topic: Topic, exemplar: ScoredPost, format: Format): string {
  const lift = topic.lift.toFixed(1);
  const outlier = exemplar.outlier.toFixed(1);
  const trend =
    topic.momentum >= 0.7
      ? "and it's accelerating — most of those posts are from the recent half of your window"
      : topic.momentum <= 0.3
        ? "though it's cooling off, so this is a catch-up angle rather than a fresh one"
        : "at a steady rate across your window";

  return (
    `"${topic.term}" shows up in ${topic.posts} posts ${trend}. ` +
    `Those posts land ${lift}× the median engagement of everything you've scraped. ` +
    `The strongest one is @${exemplar.authorHandle}'s ${format} at ${outlier}× their own baseline — ` +
    `it opens with: "${hookTemplate(exemplar.hook)}"`
  );
}

/**
 * Hook patterns worth stealing, pulled from the posts that most outperformed
 * their author's baseline. Entities are masked so what's left is the structure.
 */
export interface HookPattern {
  template: string;
  format: Format;
  outlier: number;
  sourcePostId: string;
  authorHandle: string;
}

export function extractHookPatterns(posts: ScoredPost[], limit = 12): HookPattern[] {
  const seen = new Set<string>();
  const patterns: HookPattern[] = [];

  for (const post of [...posts].sort((a, b) => b.outlier - a.outlier)) {
    if (patterns.length >= limit) break;
    if (post.outlier < 1.2) break;

    const template = hookTemplate(post.hook);
    if (template.length < 20) continue;

    // Collapse near-duplicates by their first few significant words.
    const fingerprint = template.toLowerCase().split(" ").slice(0, 5).join(" ");
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);

    patterns.push({
      template,
      format: post.format,
      outlier: post.outlier,
      sourcePostId: post.id,
      authorHandle: post.authorHandle,
    });
  }

  return patterns;
}
