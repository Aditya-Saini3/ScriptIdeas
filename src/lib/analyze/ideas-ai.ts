import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { NewIdea } from "../db";
import { FORMATS, type ScoredPost, type Topic } from "../types";

const DEFAULT_MODEL = "claude-opus-5";

const IdeaSchema = z.object({
  title: z
    .string()
    .describe("Specific enough that two people would write the same post from it."),
  hook: z
    .string()
    .describe("The literal opening line of the post. No preamble, no 'in this thread'."),
  angle: z
    .string()
    .describe(
      "Why this idea, right now, for this audience — citing the evidence it came from.",
    ),
  format: z.enum(FORMATS),
  outline: z
    .array(z.string())
    .describe("3-6 beats. Each one an instruction to the writer, not a summary."),
  topics: z.array(z.string()).describe("The corpus terms this idea draws on."),
  evidence: z
    .array(z.string())
    .describe("Post ids from the supplied evidence that motivated this idea."),
});

const ResponseSchema = z.object({
  ideas: z.array(IdeaSchema),
});

export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export class AiUnavailableError extends Error {}

export interface AiGenerateOptions {
  limit?: number;
  /** Free-text steer, e.g. "for a solo founder audience, skip anything about hiring". */
  brief?: string;
}

/**
 * Ask Claude to write briefs grounded in the scraped corpus.
 *
 * The prompt gives it the same material the heuristic generator works from —
 * ranked topics and the posts that most outperformed their author's baseline —
 * and requires every idea to cite the post ids it came from, so nothing that
 * comes back is untraceable.
 */
export async function generateIdeasWithClaude(
  posts: ScoredPost[],
  topics: Topic[],
  options: AiGenerateOptions = {},
): Promise<NewIdea[]> {
  if (!isAiConfigured()) {
    throw new AiUnavailableError(
      "ANTHROPIC_API_KEY is not set. Add it to .env.local to use AI-written ideas.",
    );
  }
  if (posts.length === 0) return [];

  const limit = options.limit ?? 10;
  const client = new Anthropic();

  const evidence = [...posts]
    .sort((a, b) => b.outlier - a.outlier)
    .slice(0, 40)
    .map((p) => ({
      id: p.id,
      author: `@${p.authorHandle}`,
      posted: p.createdAt.slice(0, 10),
      format: p.format,
      outlier: Number(p.outlier.toFixed(2)),
      engagement: p.engagement,
      text: p.text.length > 600 ? `${p.text.slice(0, 600)}…` : p.text,
    }));

  const topicSummary = topics.slice(0, 25).map((t) => ({
    term: t.term,
    posts: t.posts,
    lift: Number(t.lift.toFixed(2)),
    momentum: Number(t.momentum.toFixed(2)),
  }));

  const system = [
    "You are a content strategist working from scraped X (Twitter) data.",
    "",
    "You are given two things: ranked topics from a corpus, and the individual posts",
    "that most outperformed their own author's baseline. `outlier` is engagement",
    "divided by what that author normally gets, so 3.0 means the post did three times",
    "that account's usual numbers. `lift` is how much better posts on a topic perform",
    "than the corpus median. `momentum` is the share of a topic's posts from the recent",
    "half of the window.",
    "",
    "Write content ideas that are specific enough to sit down and execute. A good idea",
    "names the actual argument, not the subject area: 'the case against RAG for",
    "sub-10k-document corpora' rather than 'a post about RAG'.",
    "",
    "Rules:",
    "- Every idea must cite the post ids that motivated it, in `evidence`.",
    "- `hook` is the literal first line of the post, written out. Not a description of it.",
    "- Do not restate a scraped post. Find the angle it opened up and didn't take.",
    "- Prefer topics with both lift and momentum, but a high-lift topic that's cooling",
    "  is still worth one catch-up idea.",
    "- Vary the formats. Ten threads is a failure.",
  ].join("\n");

  const userContent = [
    options.brief ? `Additional direction from the user: ${options.brief}\n` : "",
    `Write ${limit} content ideas.`,
    "",
    "## Ranked topics",
    JSON.stringify(topicSummary, null, 2),
    "",
    "## Top-performing posts (the evidence)",
    JSON.stringify(evidence, null, 2),
  ]
    .filter(Boolean)
    .join("\n");

  const response = await client.messages.parse({
    model: process.env.ANTHROPIC_MODEL ?? DEFAULT_MODEL,
    max_tokens: 8000,
    system,
    messages: [{ role: "user", content: userContent }],
    output_config: {
      format: zodOutputFormat(ResponseSchema),
      effort: "medium",
    },
  });

  // Safety classifiers can decline a request outright — check before reading
  // content. The caller falls back to the offline generator, which is a better
  // answer for this app than routing to a second model.
  if (response.stop_reason === "refusal") {
    throw new AiUnavailableError(
      "The model declined this request. Falling back to the built-in generator.",
    );
  }

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new AiUnavailableError("The model returned no parseable ideas.");
  }

  const validIds = new Set(posts.map((p) => p.id));

  return parsed.ideas.map((idea) => ({
    title: idea.title.trim(),
    hook: idea.hook.trim(),
    angle: idea.angle.trim(),
    format: idea.format,
    outline: idea.outline,
    topics: idea.topics,
    // Drop any id the model invented, so "evidence" always resolves to a post.
    evidence: idea.evidence.filter((id) => validIds.has(id)),
    score: 0,
    generator: "claude" as const,
  }));
}
