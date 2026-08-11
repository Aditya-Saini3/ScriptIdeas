import type { ReactNode } from "react";

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-line bg-surface-1 p-5 lg:p-6 ${className}`}
    >
      {(title || action) && (
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
            {subtitle && (
              <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * A hero number. Proportional figures on purpose — `tabular-nums` makes a large
 * standalone number look loosely spaced.
 */
export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-1 px-5 py-4">
      <div className="text-xs font-medium uppercase tracking-wide text-ink-3">{label}</div>
      <div className="mt-2 text-3xl font-semibold leading-none tracking-tight text-ink">
        {value}
      </div>
      {hint && <div className="mt-2 text-xs leading-relaxed text-ink-3">{hint}</div>}
    </div>
  );
}

/**
 * One row of a bar table: a label, a magnitude bar, and its value.
 *
 * The bar is anchored at the left baseline with a rounded data-end, and the
 * value is labelled *outside* the bar so short bars never clip their own text.
 * Single series throughout, so one hue — the length carries the magnitude and
 * colouring by value on top of that would be redundant.
 */
export function BarRow({
  label,
  sublabel,
  value,
  fraction,
  title,
  href,
}: {
  label: ReactNode;
  sublabel?: ReactNode;
  value: string;
  /** 0–1, relative to the largest row in the group. */
  fraction: number;
  title?: string;
  href?: string;
}) {
  const width = `${Math.max(Math.min(fraction, 1) * 100, 1.5)}%`;
  const labelEl = (
    <span className="truncate text-[13px] text-ink">{label}</span>
  );

  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 py-1.5"
      title={title}
    >
      <div className="flex min-w-0 items-baseline gap-2">
        {href ? (
          <a href={href} className="min-w-0 truncate hover:underline">
            {labelEl}
          </a>
        ) : (
          labelEl
        )}
        {sublabel && (
          <span className="shrink-0 text-[11px] tabular-nums text-ink-3">{sublabel}</span>
        )}
      </div>

      <span className="text-[13px] tabular-nums text-ink-2">{value}</span>

      <div className="col-span-2 h-2 w-full overflow-hidden rounded-[4px] bg-track">
        <div
          className="h-full rounded-r-[4px] bg-series-1"
          style={{ width }}
          role="presentation"
        />
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent";
}) {
  const tones = {
    neutral: "bg-surface-2 text-ink-2",
    accent: "bg-surface-2 text-series-1",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {description && (
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-2">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-surface-1 px-6 py-12 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {children && (
        <div className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-ink-2">
          {children}
        </div>
      )}
    </div>
  );
}
