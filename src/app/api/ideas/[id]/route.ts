import { NextResponse } from "next/server";
import { deleteIdea, updateIdeaStatus } from "@/lib/db";
import type { IdeaStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUSES: IdeaStatus[] = ["new", "saved", "drafted", "archived"];

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid idea id." }, { status: 400 });
  }

  let body: { status?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  if (!STATUSES.includes(body.status as IdeaStatus)) {
    return NextResponse.json(
      { error: `status must be one of: ${STATUSES.join(", ")}` },
      { status: 400 },
    );
  }

  const idea = updateIdeaStatus(id, body.status as IdeaStatus);
  if (!idea) return NextResponse.json({ error: "Idea not found." }, { status: 404 });
  return NextResponse.json({ idea });
}

export async function DELETE(_request: Request, { params }: Params) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid idea id." }, { status: 400 });
  }
  if (!deleteIdea(id)) {
    return NextResponse.json({ error: "Idea not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
