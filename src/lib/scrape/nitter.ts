import * as cheerio from "cheerio";
import { ScrapeError, type FetchArgs, type RawPost, type ScrapeProvider } from "./types";

/** A Nitter page holds ~20 posts, so deep fetches need to follow "load more". */
const MAX_PAGES = 5;
const REQUEST_TIMEOUT_MS = 20_000;

function baseUrl(): string {
  const base = process.env.NITTER_BASE_URL;
  if (!base) {
    throw new ScrapeError(
      "NITTER_BASE_URL is not set. Point it at a Nitter instance you control.",
      "nitter",
    );
  }
  return base.replace(/\/+$/, "");
}

async function getHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "ScriptIdeas/0.1 (+https://github.com/Aditya-Saini3/ScriptIdeas)",
      Accept: "text/html",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (res.status === 429) {
    throw new ScrapeError("Nitter instance is rate limiting (429).", "nitter", 429);
  }
  if (!res.ok) {
    throw new ScrapeError(`Nitter returned ${res.status} for ${url}`, "nitter", res.status);
  }
  return res.text();
}

/** Nitter renders counts as "1,234", sometimes "1.2K". Empty means zero. */
function parseCount(raw: string | undefined): number {
  if (!raw) return 0;
  const text = raw.trim().replace(/,/g, "");
  const match = text.match(/^([\d.]+)\s*([KMB])?$/i);
  if (!match) return 0;

  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value)) return 0;

  const multiplier = { k: 1e3, m: 1e6, b: 1e9 }[match[2]?.toLowerCase() ?? ""] ?? 1;
  return Math.round(value * multiplier);
}

/** Nitter's date title looks like "Mar 3, 2024 · 4:32 PM UTC". */
function parseDate(title: string | undefined): string {
  if (!title) return new Date().toISOString();

  const cleaned = title.replace(/\s*·\s*/, " ").trim();
  const parsed = Date.parse(cleaned);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString();

  // Fall back to rebuilding it explicitly if the host's locale parsing differs.
  const m = cleaned.match(
    /^(\w{3})\s+(\d{1,2}),\s*(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i,
  );
  if (m) {
    const months = "JanFebMarAprMayJunJulAugSepOctNovDec";
    const month = months.indexOf(m[1].slice(0, 3)) / 3;
    let hour = Number(m[4]);
    if (m[6]?.toUpperCase() === "PM" && hour < 12) hour += 12;
    if (m[6]?.toUpperCase() === "AM" && hour === 12) hour = 0;
    if (month >= 0) {
      return new Date(
        Date.UTC(Number(m[3]), month, Number(m[2]), hour, Number(m[5])),
      ).toISOString();
    }
  }

  return new Date().toISOString();
}

interface Page {
  posts: RawPost[];
  nextPath: string | null;
  followers: number | null;
}

function parsePage(html: string, base: string): Page {
  const $ = cheerio.load(html);

  const errorText = $(".error-panel").first().text().trim();
  if (errorText) throw new ScrapeError(`Nitter: ${errorText}`, "nitter");

  // Only present on profile pages, and only useful there.
  const followersText = $(".profile-statlist .followers .profile-stat-num").first().text();
  const followers = followersText ? parseCount(followersText) : null;

  const posts: RawPost[] = [];

  $(".timeline-item").each((_, el) => {
    const item = $(el);
    if (item.hasClass("show-more") || item.hasClass("unavailable")) return;

    const href = item.find("a.tweet-link").first().attr("href") ?? "";
    const idMatch = href.match(/status\/(\d+)/);
    if (!idMatch) return;

    const text = item.find(".tweet-content").first().text().trim();
    if (!text) return;

    const handle = (item.find("a.username").first().attr("title") ?? "")
      .trim()
      .replace(/^@/, "");
    if (!handle) return;

    // Stats are icon-classed spans; the count is the text of the parent div.
    const stat = (icon: string): number => {
      const container = item.find(`.tweet-stats .icon-${icon}`).first().parent();
      return parseCount(container.text());
    };

    posts.push({
      id: idMatch[1],
      url: `https://x.com/${handle}/status/${idMatch[1]}`,
      text,
      lang: null,
      authorHandle: handle,
      authorName: item.find("a.fullname").first().attr("title")?.trim() ?? null,
      authorFollowers: null, // filled in by the caller for profile scrapes
      createdAt: parseDate(item.find(".tweet-date a").first().attr("title")),
      likes: stat("heart"),
      reposts: stat("retweet"),
      replies: stat("comment"),
      quotes: stat("quote"),
      // Nitter has no access to either of these — they aren't in the HTML.
      bookmarks: 0,
      views: 0,
      isReply: item.find(".replying-to").length > 0,
      isRepost: item.find(".retweet-header").length > 0,
      hasMedia: item.find(".attachments").length > 0,
      hasLink: /https?:\/\//.test(text) || item.find(".card-container").length > 0,
    });
  });

  const nextPath = $(".show-more").last().find("a").attr("href") ?? null;
  void base;
  return { posts, nextPath, followers };
}

/**
 * Scrapes a Nitter instance's HTML.
 *
 * Nitter is the practical option when you don't have X API access, but two
 * caveats matter: public instances are mostly dead or rate limited, so plan on
 * self-hosting; and the HTML carries no bookmark or impression counts, so those
 * arrive as zero and engagement scores will be lower than the API's for the
 * same post. Comparisons stay valid as long as you don't mix providers.
 */
export const nitterProvider: ScrapeProvider = {
  id: "nitter",
  label: "Nitter (HTML scrape)",
  requirement: "Needs NITTER_BASE_URL pointing at a Nitter instance. Self-hosting recommended.",
  isConfigured: () => Boolean(process.env.NITTER_BASE_URL),
  metrics: {
    likes: true,
    reposts: true,
    replies: true,
    quotes: true,
    bookmarks: false,
    views: false,
  },

  async fetch({ kind, value, limit }: FetchArgs): Promise<RawPost[]> {
    const base = baseUrl();
    const start =
      kind === "handle"
        ? `${base}/${encodeURIComponent(value.replace(/^@/, ""))}`
        : `${base}/search?f=tweets&q=${encodeURIComponent(value)}`;

    const collected: RawPost[] = [];
    const seen = new Set<string>();
    let followers: number | null = null;
    let url: string | null = start;

    for (let page = 0; page < MAX_PAGES && url && collected.length < limit; page++) {
      const parsed: Page = parsePage(await getHtml(url), base);
      if (followers === null) followers = parsed.followers;

      for (const post of parsed.posts) {
        if (seen.has(post.id)) continue;
        seen.add(post.id);
        collected.push(post);
        if (collected.length >= limit) break;
      }

      // "Load more" is a relative path with a cursor; an empty page ends it.
      url = parsed.nextPath && parsed.posts.length > 0 ? `${base}${parsed.nextPath}` : null;
    }

    if (followers !== null) {
      for (const post of collected) {
        if (post.authorHandle.toLowerCase() === value.replace(/^@/, "").toLowerCase()) {
          post.authorFollowers = followers;
        }
      }
    }

    return collected;
  },
};
