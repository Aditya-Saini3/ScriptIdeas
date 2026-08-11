import type { ProviderId, SourceKind } from "../types";

/** What a provider returns. The dispatcher fills in provider/sourceId/fetchedAt. */
export interface RawPost {
  /** Provider-local id. Namespaced by the dispatcher, so it need not be unique globally. */
  id: string;
  url?: string | null;
  text: string;
  lang?: string | null;
  authorHandle: string;
  authorName?: string | null;
  authorFollowers?: number | null;
  /** ISO 8601. */
  createdAt: string;
  likes?: number;
  reposts?: number;
  replies?: number;
  quotes?: number;
  bookmarks?: number;
  views?: number;
  isReply?: boolean;
  isRepost?: boolean;
  hasMedia?: boolean;
  hasLink?: boolean;
}

export interface FetchArgs {
  kind: SourceKind;
  /** Handle without "@", or a search query. */
  value: string;
  limit: number;
}

export interface ScrapeProvider {
  id: ProviderId;
  label: string;
  /** One line explaining what this provider needs, shown in the UI. */
  requirement: string;
  /** Whether the environment has what this provider needs to run. */
  isConfigured(): boolean;
  /** Which metrics this provider can actually supply. */
  metrics: {
    likes: boolean;
    reposts: boolean;
    replies: boolean;
    quotes: boolean;
    bookmarks: boolean;
    views: boolean;
  };
  fetch(args: FetchArgs): Promise<RawPost[]>;
}

export class ScrapeError extends Error {
  constructor(
    message: string,
    readonly provider: ProviderId,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ScrapeError";
  }
}
