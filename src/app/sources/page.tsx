import { ScrapeButton } from "@/components/scrape-button";
import {
  AddSourceForm,
  SeedSamplesButton,
  SourceControls,
} from "@/components/source-manager";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { countPosts, listRuns, listSources } from "@/lib/db";
import { compact, timeAgo } from "@/lib/format";
import { providerSummary } from "@/lib/scrape";

export const dynamic = "force-dynamic";

export default function SourcesPage() {
  const sources = listSources();
  const providers = providerSummary();
  const runs = listRuns(12);
  const posts = countPosts();

  return (
    <>
      <PageHeader
        title="Sources"
        description="Accounts and searches to pull from, and which scraper each one uses."
        action={sources.length > 0 ? <ScrapeButton label="Scrape all" /> : undefined}
      />

      <Card
        title="Scrapers"
        subtitle="Which backends this install can reach. Configure them in .env.local — the app falls back to the bundled sample data when nothing else is set up."
        className="mb-6"
      >
        <div className="flex flex-col divide-y divide-[var(--border)]">
          {providers.map((p) => (
            <div key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium text-ink">{p.label}</span>
                  {p.isDefault && (
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">
                      default
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-3">{p.requirement}</p>
                {!p.metrics.bookmarks && (
                  <p className="mt-1 text-xs leading-relaxed text-ink-3">
                    No bookmark or view counts available — engagement scores from this
                    scraper run lower than the API's for the same post. Don't mix
                    providers in one corpus if you care about the comparison.
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 text-xs ${p.configured ? "text-series-3" : "text-ink-3"}`}
              >
                {p.configured ? "● Ready" : "○ Not configured"}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Add a source" className="mb-6">
        <AddSourceForm providers={providers} />
      </Card>

      <Card
        title={`Tracked sources (${sources.length})`}
        subtitle={`${compact(posts)} posts stored.`}
        action={<SeedSamplesButton />}
        className="mb-6"
      >
        {sources.length === 0 ? (
          <EmptyState title="No sources yet">
            <p>
              Add a handle above, or load the ten bundled sample accounts to see the app
              working end to end without any credentials.
            </p>
          </EmptyState>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--border)]">
            {sources.map((source) => (
              <div
                key={source.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[13px] font-medium ${
                        source.enabled ? "text-ink" : "text-ink-3 line-through"
                      }`}
                    >
                      {source.kind === "handle" ? `@${source.value}` : source.value}
                    </span>
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">
                      {source.kind}
                    </span>
                    {source.provider && (
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">
                        {source.provider}
                      </span>
                    )}
                  </div>
                  {source.lastRunAt && (
                    <p className="mt-1 text-xs text-ink-3">
                      {timeAgo(source.lastRunAt)} — {source.lastStatus}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <ScrapeButton
                    sourceId={source.id}
                    label="Scrape"
                    variant="secondary"
                  />
                  <SourceControls source={source} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Recent runs" subtitle="The last dozen scrape attempts, newest first.">
        {runs.length === 0 ? (
          <p className="text-[13px] text-ink-3">No scrapes have run yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-3">
                  <th className="pb-2 font-medium">Source</th>
                  <th className="pb-2 font-medium">Scraper</th>
                  <th className="pb-2 text-right font-medium">Fetched</th>
                  <th className="pb-2 text-right font-medium">New</th>
                  <th className="pb-2 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3">
                      <span className="text-ink">{run.sourceLabel ?? "—"}</span>
                      {run.error && (
                        <span className="mt-0.5 block text-xs text-series-2">
                          {run.error}
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-ink-2">{run.provider}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-ink-2">
                      {run.fetched}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-ink-2">
                      {run.inserted}
                    </td>
                    <td className="py-2 text-right text-ink-3">{timeAgo(run.startedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
