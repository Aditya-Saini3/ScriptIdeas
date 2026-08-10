import Link from "next/link";
import { PostCard } from "@/components/post-card";
import { QuickStart } from "@/components/quick-start";
import { ScrapeButton } from "@/components/scrape-button";
import { BarRow, Card, EmptyState, PageHeader, StatTile } from "@/components/ui";
import { topicScore } from "@/lib/analyze/topics";
import { listSources } from "@/lib/db";
import { compact, multiplier, percent, plural } from "@/lib/format";
import { buildInsights } from "@/lib/insights";
import { FORMAT_LABELS, type Format } from "@/lib/types";

// Everything is read live from the local SQLite file, so this page must never
// be prerendered at build time or cached between requests.
export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const insights = buildInsights();
  const sources = listSources();
  const { totals, topics, formats, outliers, hookPatterns } = insights;

  if (totals.posts === 0) {
    return (
      <>
        <PageHeader
          title="Dashboard"
          description="Nothing scraped yet. Add a source and run a scrape to fill this in."
        />
        <EmptyState title="No posts in the corpus">
          <p>
            {sources.length === 0 ? (
              <>
                Load the ten bundled sample accounts to see the whole app working with no
                credentials, or add your own on the Sources page.
              </>
            ) : (
              <>
                You have {sources.length} source{sources.length === 1 ? "" : "s"} configured.
                Run a scrape to pull posts in.
              </>
            )}
          </p>
          <div className="mt-5 flex flex-col items-center gap-3">
            {sources.length === 0 ? <QuickStart /> : <ScrapeButton label="Scrape now" />}
            <Link href="/sources" className="text-[13px] text-series-1 hover:underline">
              Manage sources →
            </Link>
          </div>
        </EmptyState>
      </>
    );
  }

  const maxTopicScore = Math.max(...topics.map(topicScore), 0.0001);
  const maxFormatOutlier = Math.max(...formats.map((f) => f.medianOutlier), 0.0001);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="What's working in the accounts you track, and which of it is worth writing about."
        action={<ScrapeButton />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Posts"
          value={compact(totals.posts)}
          hint={`${totals.authors} accounts, ${totals.windowDays} day window`}
        />
        <StatTile
          label="Outliers"
          value={compact(totals.outlierCount)}
          hint="Beat their author's own baseline by 1.5× or more"
        />
        <StatTile
          label="Median engagement"
          value={compact(totals.medianEngagement)}
          hint="Weighted: bookmarks and reposts count most"
        />
        <StatTile
          label="Topics tracked"
          value={compact(topics.length)}
          hint="Terms appearing across multiple posts"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card
          title="Topics with momentum"
          subtitle="Ranked by volume × how much better those posts perform × recency. The bar is that combined score."
        >
          {topics.length === 0 ? (
            <p className="text-[13px] text-ink-3">
              Not enough overlapping posts yet — scrape more to find recurring themes.
            </p>
          ) : (
            <div className="-my-1.5">
              {topics.slice(0, 12).map((topic) => (
                <BarRow
                  key={topic.term}
                  label={topic.term}
                  sublabel={plural(topic.posts, "post")}
                  value={`${multiplier(topic.lift)} lift`}
                  fraction={topicScore(topic) / maxTopicScore}
                  href={`/explore?q=${encodeURIComponent(topic.term)}`}
                  title={`${plural(topic.posts, "post")} · ${multiplier(topic.lift)} the corpus median · ${percent(topic.momentum)} of mentions in the recent half of the window`}
                />
              ))}
            </div>
          )}
        </Card>

        <Card
          title="What format is working"
          subtitle="Median outlier score by format — how far the typical post of each shape beats its own author's baseline."
        >
          <div className="-my-1.5">
            {formats.map((f) => (
              <BarRow
                key={f.format}
                label={FORMAT_LABELS[f.format as Format] ?? f.format}
                sublabel={plural(f.posts, "post")}
                value={multiplier(f.medianOutlier)}
                fraction={f.medianOutlier / maxFormatOutlier}
                title={`${plural(f.posts, "post")} (${percent(f.share)} of the corpus) · median engagement ${compact(f.medianEngagement)}`}
              />
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card
          title="Outlier posts"
          subtitle="Posts that most beat what their own account normally does. This is the list to actually read."
          action={
            <Link href="/explore" className="text-[13px] text-series-1 hover:underline">
              See all →
            </Link>
          }
        >
          {outliers.length === 0 ? (
            <p className="text-[13px] text-ink-3">
              Nothing is meaningfully outperforming yet.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {outliers.slice(0, 5).map((post, i) => (
                <PostCard key={post.id} post={post} rank={i + 1} />
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Hook patterns to steal"
          subtitle="Opening lines from the biggest outliers, with the specifics masked out. What's left is the structure."
        >
          {hookPatterns.length === 0 ? (
            <p className="text-[13px] text-ink-3">No strong hooks in the corpus yet.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {hookPatterns.slice(0, 8).map((p) => (
                <li key={p.sourcePostId} className="border-l-2 border-line pl-3">
                  <p className="text-[13px] leading-relaxed text-ink">{p.template}</p>
                  <p className="mt-1 text-[11px] text-ink-3">
                    @{p.authorHandle} · {FORMAT_LABELS[p.format]} ·{" "}
                    <span className="tabular-nums">{multiplier(p.outlier)}</span> their
                    baseline
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
