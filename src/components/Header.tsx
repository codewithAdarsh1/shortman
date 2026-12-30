import { Wand2 } from "lucide-react";

export type AppView = "studio" | "trends" | "library";

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  savedCount: number;
  onStartAutoMake: () => void;
  isBusy: boolean;
}

export function Header({
  activeView,
  onNavigate,
  savedCount,
  onStartAutoMake,
  isBusy,
}: HeaderProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: "studio", label: "Studio" },
    { id: "trends", label: "Trends" },
    { id: "library", label: savedCount > 0 ? `Library (${savedCount})` : "Library" },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-[#E4E3DD] bg-[#F6F6F3]/95 backdrop-blur-sm sm:h-16">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("studio")}
          className="font-display shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-[#171715] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] sm:text-xl"
        >
          StickDirector
        </button>

        {/* Zone 2: Clean text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-3.5 sm:gap-8"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D94826] sm:text-sm ${
                  active
                    ? "text-[#171715]"
                    : "text-[#5C5B55] hover:text-[#171715]"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-[17px] left-0 h-[2px] bg-[#D94826] sm:-bottom-[21px]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: One primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onStartAutoMake}
            disabled={isBusy}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D94826] px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BF3B1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] disabled:cursor-not-allowed disabled:opacity-60 sm:gap-2 sm:px-4 sm:text-sm"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Auto-Make Video</span>
            <span className="sm:hidden">Auto</span>
          </button>
        </div>
      </div>
    </header>
  );
}
