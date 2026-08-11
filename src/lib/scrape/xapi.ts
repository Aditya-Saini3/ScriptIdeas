import { ScrapeError, type FetchArgs, type RawPost, type ScrapeProvider } from "./types";

const BASE = "https://api.x.com/2";

const TWEET_FIELDS =
  "created_at,public_metrics,lang,referenced_tweets,attachments,entities,author_id";
const USER_FIELDS = "username,name,public_metrics";

interface ApiUser {
  id: string;
  username: string;
  name: string;
  public_metrics?: { followers_count?: number };
}

interface ApiTweet {
  id: string;
  text: string;
  lang?: string;
  created_at?: string;
  author_id?: string;
  public_metrics?: {
    like_count?: number;
    retweet_count?: number;
    reply_count?: number;
    quote_count?: number;
    bookmark_count?: number;
    impression_count?: number;
  };
  referenced_tweets?: Array<{ type: "retweeted" | "quoted" | "replied_to"; id: string }>;
  attachments?: { media_keys?: string[] };
  entities?: { urls?: unknown[] };
}

function token(): string {
  const t = process.env.X_BEARER_TOKEN;
  if (!t) {
    throw new ScrapeError(
      "X_BEARER_TOKEN is not set. Add it to .env.local to use the official X API.",
      "xapi",
    );
  }
  return t;
}

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token()}` },
    // These are user-triggered scrapes; never serve them from a cache.
    cache: "no-store",
  });

  if (res.status === 401) {
    throw new ScrapeError("X rejected the bearer token (401).", "xapi", 401);
  }
  if (res.status === 429) {
    const reset = res.headers.get("x-rate-limit-reset");
    const when = reset
      ? ` Resets at ${new Date(Number(reset) * 1000).toLocaleTimeString()}.`
      : "";
    throw new ScrapeError(`X rate limit reached (429).${when}`, "xapi", 429);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ScrapeError(
      `X API returned ${res.status}. ${body.slice(0, 200)}`,
      "xapi",
      res.status,
    );
  }

  return (await res.json()) as T;
}

function toRawPost(t: ApiTweet, author: ApiUser | undefined): RawPost {
  const m = t.public_metrics ?? {};
  const refs = t.referenced_tweets ?? [];

  return {
    id: t.id,
    url: author ? `https://x.com/${author.username}/status/${t.id}` : null,
    text: t.text,
    lang: t.lang ?? null,
    authorHandle: author?.username ?? "unknown",
    authorName: author?.name ?? null,
    authorFollowers: author?.public_metrics?.followers_count ?? null,
    createdAt: t.created_at ?? new Date().toISOString(),
    likes: m.like_count ?? 0,
    reposts: m.retweet_count ?? 0,
    replies: m.reply_count ?? 0,
    quotes: m.quote_count ?? 0,
    bookmarks: m.bookmark_count ?? 0,
    views: m.impression_count ?? 0,
    isReply: refs.some((r) => r.type === "replied_to"),
    isRepost: refs.some((r) => r.type === "retweeted"),
    hasMedia: Boolean(t.attachments?.media_keys?.length),
    hasLink: Boolean(t.entities?.urls?.length),
  };
}

async function fetchTimeline(handle: string, limit: number): Promise<RawPost[]> {
  const userRes = await call<{ data?: ApiUser; errors?: Array<{ detail?: string }> }>(
    `/users/by/username/${encodeURIComponent(handle)}`,
    { "user.fields": USER_FIELDS },
  );

  const user = userRes.data;
  if (!user) {
    throw new ScrapeError(
      userRes.errors?.[0]?.detail ?? `No X account found for @${handle}.`,
      "xapi",
      404,
    );
  }

  const timeline = await call<{ data?: ApiTweet[] }>(`/users/${user.id}/tweets`, {
    // The API caps a page at 100 and rejects anything under 5.
    max_results: String(Math.min(Math.max(limit, 5), 100)),
    "tweet.fields": TWEET_FIELDS,
    exclude: "retweets",
  });

  return (timeline.data ?? []).map((t) => toRawPost(t, user));
}

async function fetchSearch(query: string, limit: number): Promise<RawPost[]> {
  const res = await call<{
    data?: ApiTweet[];
    includes?: { users?: ApiUser[] };
  }>("/tweets/search/recent", {
    query: `${query} -is:retweet`,
    max_results: String(Math.min(Math.max(limit, 10), 100)),
    "tweet.fields": TWEET_FIELDS,
    expansions: "author_id",
    "user.fields": USER_FIELDS,
  });

  const users = new Map((res.includes?.users ?? []).map((u) => [u.id, u]));
  return (res.data ?? []).map((t) => toRawPost(t, t.author_id ? users.get(t.author_id) : undefined));
}

/**
 * The official X API v2. The only provider that returns bookmark and impression
 * counts, which is what makes engagement scoring meaningful — so this is the one
 * to use if you have access. Note that `search/recent` only reaches back 7 days
 * on every tier.
 */
export const xApiProvider: ScrapeProvider = {
  id: "xapi",
  label: "X API v2 (official)",
  requirement: "Needs X_BEARER_TOKEN from developer.x.com. Paid tiers recommended.",
  isConfigured: () => Boolean(process.env.X_BEARER_TOKEN),
  metrics: {
    likes: true,
    reposts: true,
    replies: true,
    quotes: true,
    bookmarks: true,
    views: true,
  },

  async fetch({ kind, value, limit }: FetchArgs): Promise<RawPost[]> {
    return kind === "handle"
      ? fetchTimeline(value.replace(/^@/, ""), limit)
      : fetchSearch(value, limit);
  },
};
