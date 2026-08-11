import {
  createSource,
  finishRun,
  listSources,
  markSourceRun,
  startRun,
  upsertPosts,
} from "../db";
import type { Post, ProviderId, Source } from "../types";
import { nitterProvider } from "./nitter";
import { SAMPLE_HANDLES, sampleProvider } from "./sample";
import { ScrapeError, type RawPost, type ScrapeProvider } from "./types";
import { xApiProvider } from "./xapi";

export const PROVIDERS: Record<ProviderId, ScrapeProvider> = {
  sample: sampleProvider,
  xapi: xApiProvider,
  nitter: nitterProvider,
};

export function defaultProviderId(): ProviderId {
  const configured = process.env.SCRAPE_PROVIDER as ProviderId | undefined;
  return configured && configured in PROVIDERS ? configured : "sample";
}

export function resolveProvider(source: Pick<Source, "provider">): ScrapeProvider {
  const id = source.provider ?? defaultProviderId();
  const provider = PROVIDERS[id];
  if (!provider) throw new ScrapeError(`Unknown provider "${id}".`, "sample");
  if (!provider.isConfigured()) {
    throw new ScrapeError(
      `Provider "${provider.label}" is not configured. ${provider.requirement}`,
      id,
    );
  }
  return provider;
}

/** What the Sources page needs to render the provider picker. */
export function providerSummary() {
  return (Object.keys(PROVIDERS) as ProviderId[]).map((id) => ({
    id,
    label: PROVIDERS[id].label,
    requirement: PROVIDERS[id].requirement,
    configured: PROVIDERS[id].isConfigured(),
    isDefault: id === defaultProviderId(),
    metrics: PROVIDERS[id].metrics,
  }));
}

function toPost(raw: RawPost, provider: ProviderId, sourceId: number | null): Post {
  const fetchedAt = new Date().toISOString();
  return {
    id: `${provider}:${raw.id}`,
    provider,
    sourceId,
    url: raw.url ?? null,
    text: raw.text,
    lang: raw.lang ?? null,
    authorHandle: raw.authorHandle.replace(/^@/, ""),
    authorName: raw.authorName ?? null,
    authorFollowers: raw.authorFollowers ?? null,
    createdAt: raw.createdAt,
    likes: raw.likes ?? 0,
    reposts: raw.reposts ?? 0,
    replies: raw.replies ?? 0,
    quotes: raw.quotes ?? 0,
    bookmarks: raw.bookmarks ?? 0,
    views: raw.views ?? 0,
    isReply: raw.isReply ?? false,
    isRepost: raw.isRepost ?? false,
    hasMedia: raw.hasMedia ?? false,
    hasLink: raw.hasLink ?? false,
    fetchedAt,
  };
}

export interface ScrapeResult {
  sourceId: number;
  sourceLabel: string;
  provider: ProviderId;
  fetched: number;
  inserted: number;
  error?: string;
}

export async function scrapeSource(source: Source, limit = 60): Promise<ScrapeResult> {
  const label = source.label ?? (source.kind === "handle" ? `@${source.value}` : source.value);

  let provider: ScrapeProvider;
  try {
    provider = resolveProvider(source);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markSourceRun(source.id, `error: ${message}`);
    return {
      sourceId: source.id,
      sourceLabel: label,
      provider: source.provider ?? defaultProviderId(),
      fetched: 0,
      inserted: 0,
      error: message,
    };
  }

  const runId = startRun(source.id, provider.id);

  try {
    const raw = await provider.fetch({ kind: source.kind, value: source.value, limit });
    const posts = raw.map((r) => toPost(r, provider.id, source.id));
    const inserted = upsertPosts(posts);

    finishRun(runId, { status: "ok", fetched: posts.length, inserted });
    markSourceRun(source.id, `ok: ${posts.length} fetched, ${inserted} new`);

    return {
      sourceId: source.id,
      sourceLabel: label,
      provider: provider.id,
      fetched: posts.length,
      inserted,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    finishRun(runId, { status: "error", error: message });
    markSourceRun(source.id, `error: ${message}`);
    return {
      sourceId: source.id,
      sourceLabel: label,
      provider: provider.id,
      fetched: 0,
      inserted: 0,
      error: message,
    };
  }
}

/**
 * Scrape every enabled source. Sources run sequentially on purpose — the real
 * providers are all rate limited, and a burst of parallel requests is the
 * fastest way to get a 429 for the whole batch.
 */
export async function scrapeAll(limit = 60): Promise<ScrapeResult[]> {
  const sources = listSources().filter((s) => s.enabled);
  const results: ScrapeResult[] = [];
  for (const source of sources) {
    results.push(await scrapeSource(source, limit));
  }
  return results;
}

/**
 * First-run convenience: register the bundled sample accounts as sources so a
 * new install has something to scrape without the user having to think of ten
 * handles first.
 */
export function seedSampleSources(): number {
  const existing = new Set(listSources().map((s) => `${s.kind}:${s.value}`));
  let added = 0;

  for (const handle of SAMPLE_HANDLES) {
    if (existing.has(`handle:${handle}`)) continue;
    createSource({ kind: "handle", value: handle, provider: "sample" });
    added += 1;
  }

  return added;
}

export { ScrapeError };
