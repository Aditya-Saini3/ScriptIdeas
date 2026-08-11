import { NextResponse } from "next/server";
import { createSource, listSources } from "@/lib/db";
import { PROVIDERS } from "@/lib/scrape";
import type { ProviderId, SourceKind } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ sources: listSources() });
}

export async function POST(request: Request) {
  let body: { kind?: string; value?: string; label?: string; provider?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const kind = body.kind as SourceKind;
  if (kind !== "handle" && kind !== "query") {
    return NextResponse.json(
      { error: 'kind must be "handle" or "query".' },
      { status: 400 },
    );
  }

  const value = (body.value ?? "").trim();
  if (!value) {
    return NextResponse.json({ error: "A handle or query is required." }, { status: 400 });
  }
  if (kind === "handle" && !/^@?[A-Za-z0-9_]{1,15}$/.test(value)) {
    return NextResponse.json(
      { error: "That doesn't look like an X handle (letters, numbers, underscore; max 15)." },
      { status: 400 },
    );
  }

  const provider = body.provider ? (body.provider as ProviderId) : null;
  if (provider && !(provider in PROVIDERS)) {
    return NextResponse.json({ error: `Unknown provider "${provider}".` }, { status: 400 });
  }

  const source = createSource({
    kind,
    value,
    label: body.label?.trim() || null,
    provider,
  });

  return NextResponse.json({ source }, { status: 201 });
}
