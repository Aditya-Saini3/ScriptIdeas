import { NextResponse } from "next/server";
import { seedSampleSources } from "@/lib/scrape";

export const dynamic = "force-dynamic";

/** Registers the bundled sample accounts as sources. Idempotent. */
export async function POST() {
  const added = seedSampleSources();
  return NextResponse.json({ added });
}
