# ScriptIdeas

A local web app that scrapes X (Twitter), works out what's actually performing in
the accounts you track, and turns that into content briefs you can sit down and write.

It runs entirely on your machine against a local SQLite file. Nothing is sent
anywhere unless you turn on the optional Claude-powered idea writer.

<!-- Dashboard: stat tiles, topic/format bar charts, outlier posts, hook patterns -->

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000> and click **Load sample data**. That registers ten
bundled sample accounts, scrapes them, and fills in every view — no API keys, no
signup, no network calls. From there, **Generate** on the Ideas page produces
briefs from the corpus.

To use real data, see [Scrapers](#scrapers) below.

## The idea

Raw engagement just ranks the biggest accounts. A post with 400 likes is a miss
from someone who averages 2,000 and a breakout from someone who averages 30 — and
only the second one teaches you anything.

So the central number here is the **outlier score**: a post's engagement divided
by what that author normally gets. Everything else is built on top of that.

- **Engagement** is weighted by intent, not volume: `likes ×1, replies ×2,
  reposts ×3, quotes ×4, bookmarks ×5`. A bookmark means "I want this later"; a
  like costs nothing. Views are excluded entirely — impressions measure how hard
  the algorithm pushed a post, not whether anyone cared.
- **Baselines** come from the author's own median once they have four or more
  posts in the corpus; below that, the corpus median is used, so a single
  breakout post from a new account isn't flattened to exactly 1.0×.
- **Topics** are 1–3-word phrases scored on volume × performance lift × recency,
  with the lift shrunk toward 1 in proportion to how few posts back it. Without
  that shrinkage the top of the list is entirely three-post terms whose median
  happened to be high.
- **Formats** are classified by an ordered set of rules — thread, listicle,
  how-to, contrarian, data point, story, question, resource, announcement,
  observation. Rules rather than a model so the classification is explainable and
  cheap enough to run on every page load.

## What's in it

| Page | What it does |
|---|---|
| **Dashboard** | Corpus stats, topics ranked by momentum, format performance, the top outlier posts, and hook patterns extracted from them |
| **Explore** | Every post, filterable by text, account, format and time window; sortable by outlier score, engagement, velocity or recency |
| **Ideas** | Generated briefs — title, the literal opening line, why-now rationale, an outline, and the posts each came from. Save / draft / archive, copy as Markdown, export the board |
| **Sources** | Add handles and search queries, pick a scraper per source, see scraper status and recent run history |

## Scrapers

Sources are pluggable. Set a default with `SCRAPE_PROVIDER` in `.env.local`, or
pick one per source in the UI.

| Provider | Setup | Metrics | Notes |
|---|---|---|---|
| `sample` | none | all | Bundled synthetic corpus. The default, so the app works before you configure anything. |
| `xapi` | `X_BEARER_TOKEN` | all | Official [X API v2](https://developer.x.com). The only source for bookmark and impression counts. Free tier is heavily rate limited; `search/recent` reaches back 7 days on every tier. |
| `nitter` | `NITTER_BASE_URL` | no bookmarks or views | Scrapes a [Nitter](https://github.com/zedeus/nitter) instance's HTML. Public instances are mostly dead or rate limited, so plan on self-hosting. |

**On scraping X directly:** the official API is the only route that is both
reliable and within X's terms. Nitter is included because it's what people
actually reach for without API access, but it's fragile by nature, and its output
lacks the bookmark counts that carry the most signal in the engagement weighting.
Don't mix providers within one corpus if you care about comparing scores — the
missing metrics make Nitter-sourced posts score systematically lower.

Copy `.env.example` to `.env.local` to configure. Every variable is optional.

## AI-written ideas (optional)

Set `ANTHROPIC_API_KEY` and the Ideas page offers to write briefs with Claude
instead of the built-in generator. It gets the same material — ranked topics and
the posts that most outperformed their author's baseline — and is required to
cite the post ids behind every idea, which are validated against the corpus so a
hallucinated citation is dropped rather than displayed.

If the key is missing or the call fails, the built-in generator runs instead and
says so. It's fully offline and needs no configuration.

```bash
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-5   # optional, this is the default
```

## Architecture

```
src/
├── lib/
│   ├── db.ts              SQLite schema + all queries (better-sqlite3)
│   ├── insights.ts        The single analysis pass every page reads
│   ├── scrape/
│   │   ├── index.ts       Provider registry, dispatch, run bookkeeping
│   │   ├── xapi.ts        X API v2
│   │   ├── nitter.ts      Nitter HTML scraping (cheerio)
│   │   └── sample.ts      Bundled corpus
│   └── analyze/
│       ├── engagement.ts  Weighting, baselines, outliers, roll-ups
│       ├── formats.ts     Format rules, hook extraction, templating
│       ├── topics.ts      N-gram extraction, lift, momentum
│       ├── ideas.ts       Offline brief generation
│       └── ideas-ai.ts    Claude generation (structured outputs)
├── components/            Server components + a few client islands
└── app/                   Pages and API routes
```

Pages are React Server Components reading SQLite directly — no fetch layer
between the database and the page. The analysis pass isn't cached: the corpus is
small, SQLite is local, and the whole pass takes single-digit milliseconds, so
caching would only mean a scrape not showing up until something invalidated it.

Posts are keyed by `provider:id` and upserted, so re-scraping refreshes metrics
rather than duplicating rows. Ideas dedupe on title.

## Commands

```bash
npm run dev        # dev server
npm run build      # production build
npm start          # serve the build
npm test           # unit tests for the analysis layer
npm run typecheck  # tsc --noEmit
```

The database lives at `data/scriptideas.db` (override with `DATA_DIR`) and is
gitignored. Delete the directory to start over.

## Limitations

- Scrape runs are synchronous inside the request. Fine for tens of sources; a
  few hundred wants a job queue.
- Sources are scraped sequentially on purpose — every real provider is rate
  limited, and parallel requests are the fastest way to a 429.
- Format rules and stopwords are tuned for English tech/startup content. Both are
  plain lists in `analyze/formats.ts` and `analyze/topics.ts`, meant to be edited
  for your niche.
- There's no auth. It's built to run on localhost.
