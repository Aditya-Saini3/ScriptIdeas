type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-series-1 text-white hover:opacity-90 disabled:opacity-50 border border-transparent",
  secondary:
    "bg-surface-2 text-ink border border-line hover:border-line-strong disabled:opacity-50",
  ghost: "text-ink-2 hover:text-ink hover:bg-surface-2 border border-transparent",
  danger: "text-series-2 hover:bg-surface-2 border border-transparent",
};

/** Shared button styling so every action in the app looks like the same app. */
export function buttonClass(variant: Variant = "secondary", extra = ""): string {
  return [
    "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5",
    "text-[13px] font-medium transition-colors",
    "disabled:cursor-not-allowed",
    VARIANTS[variant],
    extra,
  ].join(" ");
}
