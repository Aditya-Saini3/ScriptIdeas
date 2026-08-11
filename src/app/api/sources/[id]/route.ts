import { NextResponse } from "next/server";
import { deleteSource, updateSource } from "@/lib/db";
import { PROVIDERS } from "@/lib/scrape";
import type { ProviderId } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid source id." }, { status: 400 });
  }

  let body: { enabled?: boolean; label?: string | null; provider?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  if (body.provider && !(body.provider in PROVIDERS)) {
    return NextResponse.json(
      { error: `Unknown provider "${body.provider}".` },
      { status: 400 },
    );
  }

  const source = updateSource(id, {
    enabled: body.enabled,
    label: body.label,
    provider: body.provider === undefined ? undefined : (body.provider as ProviderId | null),
  });

  if (!source) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  return NextResponse.json({ source });
}

export async function DELETE(_request: Request, { params }: Params) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid source id." }, { status: 400 });
  }
  if (!deleteSource(id)) {
    return NextResponse.json({ error: "Source not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
