import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type {
  Idea,
  IdeaStatus,
  Post,
  ProviderId,
  ScrapeRun,
  Source,
  SourceKind,
} from "./types";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sources (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  kind         TEXT    NOT NULL,
  value        TEXT    NOT NULL,
  label        TEXT,
  provider     TEXT,
  enabled      INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL,
  last_run_at  TEXT,
  last_status  TEXT,
  UNIQUE (kind, value)
);

CREATE TABLE IF NOT EXISTS posts (
  id               TEXT    PRIMARY KEY,
  provider         TEXT    NOT NULL,
  source_id        INTEGER REFERENCES sources(id) ON DELETE SET NULL,
  url              TEXT,
  text             TEXT    NOT NULL,
  lang             TEXT,
  author_handle    TEXT    NOT NULL,
  author_name      TEXT,
  author_followers INTEGER,
  created_at       TEXT    NOT NULL,
  likes            INTEGER NOT NULL DEFAULT 0,
  reposts          INTEGER NOT NULL DEFAULT 0,
  replies          INTEGER NOT NULL DEFAULT 0,
  quotes           INTEGER NOT NULL DEFAULT 0,
  bookmarks        INTEGER NOT NULL DEFAULT 0,
  views            INTEGER NOT NULL DEFAULT 0,
  is_reply         INTEGER NOT NULL DEFAULT 0,
  is_repost        INTEGER NOT NULL DEFAULT 0,
  has_media        INTEGER NOT NULL DEFAULT 0,
  has_link         INTEGER NOT NULL DEFAULT 0,
  fetched_at       TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS posts_created_at_idx ON posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_author_idx     ON posts (author_handle);
CREATE INDEX IF NOT EXISTS posts_source_idx     ON posts (source_id);

CREATE TABLE IF NOT EXISTS scrape_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id   INTEGER,
  provider    TEXT    NOT NULL,
  started_at  TEXT    NOT NULL,
  finished_at TEXT,
  status      TEXT    NOT NULL,
  fetched     INTEGER NOT NULL DEFAULT 0,
  inserted    INTEGER NOT NULL DEFAULT 0,
  error       TEXT
);

CREATE TABLE IF NOT EXISTS ideas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT    NOT NULL UNIQUE,
  hook       TEXT    NOT NULL,
  angle      TEXT,
  format     TEXT    NOT NULL,
  outline    TEXT    NOT NULL DEFAULT '[]',
  topics     TEXT    NOT NULL DEFAULT '[]',
  evidence   TEXT    NOT NULL DEFAULT '[]',
  score      REAL    NOT NULL DEFAULT 0,
  status     TEXT    NOT NULL DEFAULT 'new',
  generator  TEXT    NOT NULL,
  created_at TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS ideas_status_idx ON ideas (status, score DESC);
`;

type Db = InstanceType<typeof Database>;

// Next.js reloads modules on every edit in dev. Without a global handle we'd
// open a new SQLite connection per reload and eventually exhaust file handles.
const globalForDb = globalThis as unknown as { __scriptideasDb?: Db };

/**
 * Kept statically scoped to `<cwd>/data` in the default case — a bare
 * `path.resolve(env)` makes the bundler trace the entire project into the
 * server output because it can't prove where the path points.
 */
function dataDir(): string {
  const configured = process.env.DATA_DIR;
  if (!configured) return path.join(process.cwd(), "data");
  // A relative DATA_DIR is resolved at runtime, so the bundler can't know where
  // it lands. That's fine — nothing under it is ever imported.
  return path.isAbsolute(configured)
    ? configured
    : path.join(/* turbopackIgnore: true */ process.cwd(), configured);
}

function open(): Db {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });

  const db = new Database(path.join(dir, "scriptideas.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

export function getDb(): Db {
  if (!globalForDb.__scriptideasDb) globalForDb.__scriptideasDb = open();
  return globalForDb.__scriptideasDb;
}

/* ─────────────────────────── row ↔ object mapping ────────────────────────── */

type Row = Record<string, unknown>;

function toSource(r: Row): Source {
  return {
    id: r.id as number,
    kind: r.kind as SourceKind,
    value: r.value as string,
    label: (r.label as string) ?? null,
    provider: (r.provider as ProviderId) ?? null,
    enabled: Boolean(r.enabled),
    createdAt: r.created_at as string,
    lastRunAt: (r.last_run_at as string) ?? null,
    lastStatus: (r.last_status as string) ?? null,
  };
}

function toPost(r: Row): Post {
  return {
    id: r.id as string,
    provider: r.provider as ProviderId,
    sourceId: (r.source_id as number) ?? null,
    url: (r.url as string) ?? null,
    text: r.text as string,
    lang: (r.lang as string) ?? null,
    authorHandle: r.author_handle as string,
    authorName: (r.author_name as string) ?? null,
    authorFollowers: (r.author_followers as number) ?? null,
    createdAt: r.created_at as string,
    likes: r.likes as number,
    reposts: r.reposts as number,
    replies: r.replies as number,
    quotes: r.quotes as number,
    bookmarks: r.bookmarks as number,
    views: r.views as number,
    isReply: Boolean(r.is_reply),
    isRepost: Boolean(r.is_repost),
    hasMedia: Boolean(r.has_media),
    hasLink: Boolean(r.has_link),
    fetchedAt: r.fetched_at as string,
  };
}

function toIdea(r: Row): Idea {
  const parse = (v: unknown): string[] => {
    try {
      const out = JSON.parse((v as string) || "[]");
      return Array.isArray(out) ? out.map(String) : [];
    } catch {
      return [];
    }
  };
  return {
    id: r.id as number,
    title: r.title as string,
    hook: r.hook as string,
    angle: (r.angle as string) ?? null,
    format: r.format as Idea["format"],
    outline: parse(r.outline),
    topics: parse(r.topics),
    evidence: parse(r.evidence),
    score: r.score as number,
    status: r.status as IdeaStatus,
    generator: r.generator as Idea["generator"],
    createdAt: r.created_at as string,
  };
}

/* ───────────────────────────────── sources ───────────────────────────────── */

export function listSources(): Source[] {
  return getDb()
    .prepare("SELECT * FROM sources ORDER BY enabled DESC, id ASC")
    .all()
    .map((r) => toSource(r as Row));
}

export function getSource(id: number): Source | null {
  const r = getDb().prepare("SELECT * FROM sources WHERE id = ?").get(id);
  return r ? toSource(r as Row) : null;
}

export function createSource(input: {
  kind: SourceKind;
  value: string;
  label?: string | null;
  provider?: ProviderId | null;
}): Source {
  const value = input.value.trim().replace(/^@/, "");
  getDb()
    .prepare(
      `INSERT INTO sources (kind, value, label, provider, enabled, created_at)
       VALUES (@kind, @value, @label, @provider, 1, @createdAt)
       ON CONFLICT (kind, value) DO UPDATE SET
         label = COALESCE(excluded.label, sources.label),
         provider = excluded.provider,
         enabled = 1`,
    )
    .run({
      kind: input.kind,
      value,
      label: input.label ?? null,
      provider: input.provider ?? null,
      createdAt: new Date().toISOString(),
    });

  const row = getDb()
    .prepare("SELECT * FROM sources WHERE kind = ? AND value = ?")
    .get(input.kind, value);
  return toSource(row as Row);
}

export function updateSource(
  id: number,
  patch: { enabled?: boolean; label?: string | null; provider?: ProviderId | null },
): Source | null {
  const current = getSource(id);
  if (!current) return null;

  getDb()
    .prepare("UPDATE sources SET enabled = ?, label = ?, provider = ? WHERE id = ?")
    .run(
      (patch.enabled ?? current.enabled) ? 1 : 0,
      patch.label === undefined ? current.label : patch.label,
      patch.provider === undefined ? current.provider : patch.provider,
      id,
    );
  return getSource(id);
}

export function deleteSource(id: number): boolean {
  return getDb().prepare("DELETE FROM sources WHERE id = ?").run(id).changes > 0;
}

export function markSourceRun(id: number, status: string): void {
  getDb()
    .prepare("UPDATE sources SET last_run_at = ?, last_status = ? WHERE id = ?")
    .run(new Date().toISOString(), status, id);
}

/* ──────────────────────────────── posts ──────────────────────────────────── */

/**
 * Insert posts, replacing any we already have. Re-scraping the same post is
 * expected and should refresh its metrics rather than duplicate the row.
 * Returns the number of rows that were *new*.
 */
export function upsertPosts(posts: Post[]): number {
  if (posts.length === 0) return 0;
  const db = getDb();

  const existing = db.prepare("SELECT 1 FROM posts WHERE id = ?");
  const insert = db.prepare(
    `INSERT INTO posts (
       id, provider, source_id, url, text, lang, author_handle, author_name,
       author_followers, created_at, likes, reposts, replies, quotes, bookmarks,
       views, is_reply, is_repost, has_media, has_link, fetched_at
     ) VALUES (
       @id, @provider, @sourceId, @url, @text, @lang, @authorHandle, @authorName,
       @authorFollowers, @createdAt, @likes, @reposts, @replies, @quotes, @bookmarks,
       @views, @isReply, @isRepost, @hasMedia, @hasLink, @fetchedAt
     )
     ON CONFLICT (id) DO UPDATE SET
       likes = excluded.likes,
       reposts = excluded.reposts,
       replies = excluded.replies,
       quotes = excluded.quotes,
       bookmarks = excluded.bookmarks,
       views = excluded.views,
       author_followers = COALESCE(excluded.author_followers, posts.author_followers),
       source_id = COALESCE(excluded.source_id, posts.source_id),
       fetched_at = excluded.fetched_at`,
  );

  const run = db.transaction((batch: Post[]) => {
    let added = 0;
    for (const p of batch) {
      if (!existing.get(p.id)) added += 1;
      insert.run({
        ...p,
        isReply: p.isReply ? 1 : 0,
        isRepost: p.isRepost ? 1 : 0,
        hasMedia: p.hasMedia ? 1 : 0,
        hasLink: p.hasLink ? 1 : 0,
      });
    }
    return added;
  });

  return run(posts);
}

export interface PostQuery {
  search?: string;
  author?: string;
  sourceId?: number;
  /** Only posts newer than this many days. */
  days?: number;
  limit?: number;
}

export function listPosts(q: PostQuery = {}): Post[] {
  const where: string[] = [];
  const params: Record<string, unknown> = {};

  if (q.search) {
    where.push("(text LIKE @search OR author_handle LIKE @search)");
    params.search = `%${q.search}%`;
  }
  if (q.author) {
    where.push("author_handle = @author");
    params.author = q.author.replace(/^@/, "");
  }
  if (q.sourceId !== undefined) {
    where.push("source_id = @sourceId");
    params.sourceId = q.sourceId;
  }
  if (q.days !== undefined && Number.isFinite(q.days)) {
    where.push("created_at >= @since");
    params.since = new Date(Date.now() - q.days * 864e5).toISOString();
  }

  const sql = `SELECT * FROM posts
               ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
               ORDER BY created_at DESC
               LIMIT @limit`;
  params.limit = Math.min(q.limit ?? 500, 2000);

  return getDb()
    .prepare(sql)
    .all(params)
    .map((r) => toPost(r as Row));
}

export function getPostsByIds(ids: string[]): Post[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(",");
  return getDb()
    .prepare(`SELECT * FROM posts WHERE id IN (${placeholders})`)
    .all(...ids)
    .map((r) => toPost(r as Row));
}

export function countPosts(): number {
  const r = getDb().prepare("SELECT COUNT(*) AS n FROM posts").get() as Row;
  return (r.n as number) ?? 0;
}

export function clearPosts(): number {
  return getDb().prepare("DELETE FROM posts").run().changes;
}

/* ─────────────────────────────── scrape runs ─────────────────────────────── */

export function startRun(sourceId: number | null, provider: ProviderId): number {
  const info = getDb()
    .prepare(
      `INSERT INTO scrape_runs (source_id, provider, started_at, status)
       VALUES (?, ?, ?, 'running')`,
    )
    .run(sourceId, provider, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

export function finishRun(
  id: number,
  patch: { status: "ok" | "error"; fetched?: number; inserted?: number; error?: string | null },
): void {
  getDb()
    .prepare(
      `UPDATE scrape_runs
         SET finished_at = ?, status = ?, fetched = ?, inserted = ?, error = ?
       WHERE id = ?`,
    )
    .run(
      new Date().toISOString(),
      patch.status,
      patch.fetched ?? 0,
      patch.inserted ?? 0,
      patch.error ?? null,
      id,
    );
}

export function listRuns(limit = 20): ScrapeRun[] {
  return getDb()
    .prepare(
      `SELECT r.*, s.label AS source_label, s.value AS source_value
         FROM scrape_runs r
         LEFT JOIN sources s ON s.id = r.source_id
        ORDER BY r.id DESC
        LIMIT ?`,
    )
    .all(limit)
    .map((raw) => {
      const r = raw as Row;
      return {
        id: r.id as number,
        sourceId: (r.source_id as number) ?? null,
        sourceLabel: (r.source_label as string) ?? (r.source_value as string) ?? null,
        provider: r.provider as ProviderId,
        startedAt: r.started_at as string,
        finishedAt: (r.finished_at as string) ?? null,
        status: r.status as ScrapeRun["status"],
        fetched: r.fetched as number,
        inserted: r.inserted as number,
        error: (r.error as string) ?? null,
      };
    });
}

/* ──────────────────────────────── ideas ──────────────────────────────────── */

export type NewIdea = Omit<Idea, "id" | "createdAt" | "status"> & {
  status?: IdeaStatus;
};

/** Insert ideas, skipping any whose title we already have. Returns new count. */
export function insertIdeas(ideas: NewIdea[]): number {
  if (ideas.length === 0) return 0;
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO ideas (title, hook, angle, format, outline, topics, evidence, score, status, generator, created_at)
     VALUES (@title, @hook, @angle, @format, @outline, @topics, @evidence, @score, @status, @generator, @createdAt)
     ON CONFLICT (title) DO NOTHING`,
  );

  const run = db.transaction((batch: NewIdea[]) => {
    let added = 0;
    for (const i of batch) {
      const info = stmt.run({
        title: i.title,
        hook: i.hook,
        angle: i.angle,
        format: i.format,
        outline: JSON.stringify(i.outline),
        topics: JSON.stringify(i.topics),
        evidence: JSON.stringify(i.evidence),
        score: i.score,
        status: i.status ?? "new",
        generator: i.generator,
        createdAt: new Date().toISOString(),
      });
      added += info.changes;
    }
    return added;
  });

  return run(ideas);
}

export function listIdeas(status?: IdeaStatus): Idea[] {
  const sql = status
    ? "SELECT * FROM ideas WHERE status = ? ORDER BY score DESC, id DESC"
    : "SELECT * FROM ideas ORDER BY score DESC, id DESC";
  const rows = status ? getDb().prepare(sql).all(status) : getDb().prepare(sql).all();
  return rows.map((r) => toIdea(r as Row));
}

export function updateIdeaStatus(id: number, status: IdeaStatus): Idea | null {
  getDb().prepare("UPDATE ideas SET status = ? WHERE id = ?").run(status, id);
  const r = getDb().prepare("SELECT * FROM ideas WHERE id = ?").get(id);
  return r ? toIdea(r as Row) : null;
}

export function deleteIdea(id: number): boolean {
  return getDb().prepare("DELETE FROM ideas WHERE id = ?").run(id).changes > 0;
}
