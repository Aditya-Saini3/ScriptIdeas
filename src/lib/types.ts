/** Where a batch of posts came from. */
export type ProviderId = "sample" | "xapi" | "nitter";

/** What a source tells the scraper to go and fetch. */
export type SourceKind = "handle" | "query";

export interface Source {
  id: number;
  kind: SourceKind;
  /** A handle without the "@", or a search query. */
  value: string;
  label: string | null;
  /** Null means "use whatever SCRAPE_PROVIDER is set to". */
  provider: ProviderId | null;
  enabled: boolean;
  createdAt: string;
  lastRunAt: string | null;
  lastStatus: string | null;
}

export interface Post {
  /** Provider-scoped, e.g. `xapi:1789...`. Stable across re-scrapes. */
  id: string;
  provider: ProviderId;
  sourceId: number | null;
  url: string | null;
  text: string;
  lang: string | null;
  authorHandle: string;
  authorName: string | null;
  authorFollowers: number | null;
  createdAt: string;
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  bookmarks: number;
  views: number;
  isReply: boolean;
  isRepost: boolean;
  hasMedia: boolean;
  hasLink: boolean;
  fetchedAt: string;
}

/** The content shapes we recognise. Order matters — see `classifyFormat`. */
export const FORMATS = [
  "thread",
  "listicle",
  "how-to",
  "contrarian",
  "data-point",
  "story",
  "question",
  "resource",
  "announcement",
  "observation",
] as const;

export type Format = (typeof FORMATS)[number];

export const FORMAT_LABELS: Record<Format, string> = {
  thread: "Thread",
  listicle: "Listicle",
  "how-to": "How-to",
  contrarian: "Contrarian take",
  "data-point": "Data point",
  story: "Story",
  question: "Question",
  resource: "Resource drop",
  announcement: "Announcement",
  observation: "Observation",
};

/** A post plus everything the analysis layer worked out about it. */
export interface ScoredPost extends Post {
  /** Weighted engagement — see `engagementScore`. */
  engagement: number;
  /** Engagement relative to this author's own median. 1.0 = typical for them. */
  outlier: number;
  /** Engagement per hour since posting. Fair across old and new posts. */
  velocity: number;
  /** Engagement per 1,000 followers. Null when follower count is unknown. */
  perMille: number | null;
  format: Format;
  /** First line/sentence — the part that did the work of stopping the scroll. */
  hook: string;
}

export interface Topic {
  term: string;
  /** Number of distinct posts mentioning it. */
  posts: number;
  /** Total weighted engagement across those posts. */
  engagement: number;
  /** Median engagement of posts with the term ÷ median across the corpus. */
  lift: number;
  /** Share of the term's posts published in the recent half of the window. */
  momentum: number;
  examplePostIds: string[];
}

export type IdeaStatus = "new" | "saved" | "drafted" | "archived";

export interface Idea {
  id: number;
  title: string;
  hook: string;
  angle: string | null;
  format: Format;
  outline: string[];
  topics: string[];
  /** Post ids that motivated this idea, so every idea is traceable. */
  evidence: string[];
  score: number;
  status: IdeaStatus;
  generator: "heuristic" | "claude";
  createdAt: string;
}

export interface ScrapeRun {
  id: number;
  sourceId: number | null;
  sourceLabel: string | null;
  provider: ProviderId;
  startedAt: string;
  finishedAt: string | null;
  status: "running" | "ok" | "error";
  fetched: number;
  inserted: number;
  error: string | null;
}
