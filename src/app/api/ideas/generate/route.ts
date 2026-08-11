import { NextResponse } from "next/server";
import { generateIdeas } from "@/lib/analyze/ideas";
import {
  AiUnavailableError,
  generateIdeasWithClaude,
  isAiConfigured,
} from "@/lib/analyze/ideas-ai";
import { topicScore } from "@/lib/analyze/topics";
import { insertIdeas, type NewIdea } from "@/lib/db";
import { buildInsights } from "@/lib/insights";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { useAi?: boolean; limit?: number; brief?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    // Defaults are fine.
  }

  const limit = Math.min(Math.max(body.limit ?? 12, 1), 30);
  const { posts, topics } = buildInsights();

  if (posts.length === 0) {
    return NextResponse.json(
      { error: "No posts to work from. Run a scrape first." },
      { status: 400 },
    );
  }

  let ideas: NewIdea[];
  let generator: "claude" | "heuristic" = "heuristic";
  let note: string | undefined;

  if (body.useAi && isAiConfigured()) {
    try {
      ideas = await generateIdeasWithClaude(posts, topics, { limit, brief: body.brief });
      generator = "claude";

      // The model doesn't set scores; rank its ideas by the topics they lean on
      // so AI and built-in ideas sort against each other consistently.
      const scoreByTerm = new Map(topics.map((t) => [t.term.toLowerCase(), topicScore(t)]));
      for (const idea of ideas) {
        const scores = idea.topics
          .map((t) => scoreByTerm.get(t.toLowerCase()))
          .filter((s): s is number => s !== undefined);
        idea.score = Number(
          (scores.length ? Math.max(...scores) : 0.5 * (topics[0] ? topicScore(topics[0]) : 1)).toFixed(3),
        );
      }
    } catch (err) {
      if (!(err instanceof AiUnavailableError)) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "AI generation failed." },
          { status: 502 },
        );
      }
      // A model-side problem shouldn't leave the user with nothing.
      note = `Claude was unavailable (${err.message}) so the built-in generator ran instead.`;
      ideas = generateIdeas(posts, topics, { limit });
    }
  } else {
    ideas = generateIdeas(posts, topics, { limit });
    if (body.useAi && !isAiConfigured()) {
      note = "ANTHROPIC_API_KEY isn't set, so the built-in generator ran instead.";
    }
  }

  const created = insertIdeas(ideas);
  return NextResponse.json({ created, generated: ideas.length, generator, note });
}
