import { NextResponse } from "next/server";
import { getSource } from "@/lib/db";
import { scrapeAll, scrapeSource } from "@/lib/scrape";

export const dynamic = "force-dynamic";
// Real providers are slow; give a full batch room to finish.
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { sourceId?: number; limit?: number } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    // An empty body means "scrape everything".
  }

  const limit = Math.min(Math.max(body.limit ?? 60, 5), 200);

  try {
    if (body.sourceId !== undefined) {
      const source = getSource(Number(body.sourceId));
      if (!source) {
        return NextResponse.json({ error: "Source not found." }, { status: 404 });
      }
      return NextResponse.json({ results: [await scrapeSource(source, limit)] });
    }

    const results = await scrapeAll(limit);
    if (results.length === 0) {
      return NextResponse.json(
        { error: "No enabled sources to scrape. Add one on the Sources page." },
        { status: 400 },
      );
    }
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scrape failed." },
      { status: 500 },
    );
  }
}
