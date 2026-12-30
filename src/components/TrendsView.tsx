import { useState } from "react";
import { ArrowUpRight, AlertCircle, Loader2, RefreshCw, Search, Wand2, Clapperboard } from "lucide-react";
import type { TrendItem } from "../types/studio";
import { getStyle } from "../data/styles";

const CATEGORIES = ["All", "Tech & AI", "World News", "Science", "Culture", "Sports", "Finance"];

interface TrendsViewProps {
  trends: TrendItem[];
  loading: boolean;
  error: string | null;
  activeCategory: string;
  fetchedAt: string | null;
  onFetchTrends: (category: string, query?: string) => void;
  onSelectForStudio: (trend: TrendItem) => void;
  onAutoMakeFromTrend: (trend: TrendItem) => void;
  isBusy: boolean;
}

export function TrendsView({
  trends,
  loading,
  error,
  activeCategory,
  fetchedAt,
  onFetchTrends,
  onSelectForStudio,
  onAutoMakeFromTrend,
  isBusy,
}: TrendsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onFetchTrends(activeCategory, searchQuery.trim());
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-6 border-b border-[#E4E3DD] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#171715] sm:text-4xl" style={{ textWrap: "balance" }}>
            Live Internet Trends
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#5C5B55]">
            Search what people are talking about right now across the web. Pick any story to direct a stickman script, or let Auto-Make voice, animate, and save it for you.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex w-full max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A8982]"
              aria-hidden="true"
            />
            <label htmlFor="trend-search" className="sr-only">
              Search a specific trending topic
            </label>
            <input
              id="trend-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search a topic (e.g. robotics, movies)"
              className="h-10 w-full rounded-lg border border-[#E4E3DD] bg-white pr-3 pl-9 text-sm text-[#171715] placeholder:text-[#8A8982] focus:border-[#D94826] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#171715] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2F2F2C] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Find Trends</span>
          </button>
        </form>
      </div>

      {/* Category segmented filter bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Trend categories"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFEEEA] p-1"
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFetchTrends(cat, searchQuery.trim())}
                className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-white text-[#171715] shadow-sm"
                    : "text-[#5C5B55] hover:text-[#171715]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {fetchedAt && !loading && (
          <p className="font-mono text-xs text-[#5C5B55] tabular-nums">
            Updated {new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-medium">Could not fetch live trends</p>
            <p className="mt-0.5 text-[#B91C1C]">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => onFetchTrends(activeCategory, searchQuery.trim())}
            className="shrink-0 whitespace-nowrap text-xs font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col rounded-xl border border-[#E4E3DD] bg-white p-6"
            >
              <div className="h-3 w-28 animate-pulse rounded bg-[#EFEEEA]" />
              <div className="mt-4 h-6 w-4/5 animate-pulse rounded bg-[#EFEEEA]" />
              <div className="mt-3 h-4 w-full animate-pulse rounded bg-[#F3F2EE]" />
              <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-[#F3F2EE]" />
              <div className="mt-8 h-9 w-full animate-pulse rounded-lg bg-[#EFEEEA]" />
            </div>
          ))}
        </div>
      ) : trends.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-[#D5D4CD] bg-white px-6 py-16 text-center">
          <h2 className="font-display text-xl font-semibold text-[#171715]">
            Ready to scan what is trending
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5C5B55]">
            Click Find Live Trends to search today&apos;s top stories on the internet and turn any of them into a voiced stickman video.
          </p>
          <button
            type="button"
            onClick={() => onFetchTrends(activeCategory, searchQuery.trim())}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#BF3B1C]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Find Live Trends
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {trends.map((trend) => {
            const styleDef = getStyle(trend.suggestedStyle);
            return (
              <article
                key={trend.id}
                className="flex flex-col justify-between rounded-xl border border-[#E4E3DD] bg-white p-6 transition-colors hover:border-[#C9C8C0]"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#5C5B55]">
                    <span className="font-medium text-[#171715]">{trend.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{styleDef.name}</span>
                  </div>
                  <h2 className="font-display mt-3 text-xl font-bold leading-snug tracking-tight text-[#171715]">
                    {trend.title}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#5C5B55]">
                    {trend.summary}
                  </p>
                  {trend.hook && (
                    <p className="mt-4 border-t border-[#EFEEEA] pt-3 text-xs leading-relaxed text-[#171715]">
                      <span className="font-semibold">Opening hook:</span> &ldquo;{trend.hook}&rdquo;
                    </p>
                  )}
                  {trend.sourceUrl && (
                    <a
                      href={trend.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#5C5B55] hover:text-[#171715] hover:underline"
                    >
                      <span className="max-w-[240px] truncate">
                        {trend.sourceTitle || "Source article"}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <div className="mt-6 flex items-center gap-2 border-t border-[#EFEEEA] pt-4">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSelectForStudio(trend)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E3DD] px-3 py-2 text-xs font-semibold text-[#171715] transition-colors hover:bg-[#EFEEEA] disabled:opacity-50"
                  >
                    <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Script
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onAutoMakeFromTrend(trend)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D94826] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BF3B1C] disabled:opacity-50"
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Make & Save
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
