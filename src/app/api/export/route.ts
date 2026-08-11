import { listIdeas } from "@/lib/db";
import { buildInsights } from "@/lib/insights";
import { FORMAT_LABELS, type IdeaStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUSES: IdeaStatus[] = ["new", "saved", "drafted", "archived"];

/**
 * Export what you've built so it can leave the app — Markdown for ideas (paste
 * straight into a doc or editor) and CSV for posts (open in a spreadsheet).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const type = params.get("type") ?? "ideas";

  if (type === "posts") {
    return csvResponse();
  }

  const statusParam = params.get("status");
  const status = STATUSES.includes(statusParam as IdeaStatus)
    ? (statusParam as IdeaStatus)
    : undefined;

  const ideas = listIdeas(status);
  const today = new Date().toISOString().slice(0, 10);

  const markdown = [
    `# Content ideas — ${today}`,
    "",
    status ? `Filtered to: **${status}**` : "All statuses.",
    "",
    ...ideas.flatMap((idea) => [
      `## ${idea.title}`,
      "",
      `- **Format:** ${FORMAT_LABELS[idea.format]}`,
      `- **Status:** ${idea.status}`,
      `- **Topics:** ${idea.topics.join(", ") || "—"}`,
      `- **Source:** ${idea.generator === "claude" ? "Claude" : "built-in generator"} · score ${idea.score.toFixed(1)}`,
      "",
      `> ${idea.hook}`,
      "",
      idea.angle ? `**Why now:** ${idea.angle}` : "",
      idea.angle ? "" : "",
      ...(idea.outline.length ? ["**Outline**", ""] : []),
      ...idea.outline.map((step, i) => `${i + 1}. ${step}`),
      "",
      idea.evidence.length ? `_Evidence: ${idea.evidence.join(", ")}_` : "",
      "",
      "---",
      "",
    ]),
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="content-ideas-${today}.md"`,
    },
  });
}

function csvResponse(): Response {
  const { posts } = buildInsights();
  const today = new Date().toISOString().slice(0, 10);

  const escape = (value: unknown): string => {
    const s = String(value ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const header = [
    "id",
    "author",
    "followers",
    "created_at",
    "format",
    "engagement",
    "outlier",
    "per_1k_followers",
    "likes",
    "reposts",
    "replies",
    "quotes",
    "bookmarks",
    "views",
    "url",
    "text",
  ];

  const rows = posts.map((p) =>
    [
      p.id,
      p.authorHandle,
      p.authorFollowers ?? "",
      p.createdAt,
      p.format,
      p.engagement,
      p.outlier.toFixed(2),
      p.perMille?.toFixed(2) ?? "",
      p.likes,
      p.reposts,
      p.replies,
      p.quotes,
      p.bookmarks,
      p.views,
      p.url ?? "",
      p.text,
    ]
      .map(escape)
      .join(","),
  );

  return new Response([header.join(","), ...rows].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="posts-${today}.csv"`,
    },
  });
}
