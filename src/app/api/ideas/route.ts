import { NextResponse } from "next/server";
import { listIdeas } from "@/lib/db";
import type { IdeaStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUSES: IdeaStatus[] = ["new", "saved", "drafted", "archived"];

export async function GET(request: Request) {
  const status = new URL(request.url).searchParams.get("status");
  const filter = STATUSES.includes(status as IdeaStatus)
    ? (status as IdeaStatus)
    : undefined;
  return NextResponse.json({ ideas: listIdeas(filter) });
}
