import { CheckCircle2, Download, Film, Loader2, X, AlertCircle } from "lucide-react";

export type AutoMakeStep = "idle" | "trend" | "script" | "voice" | "record" | "done" | "error";

export interface AutoMakeState {
  open: boolean;
  step: AutoMakeStep;
  selectedTopic: string;
  progress: number;
  message: string;
  error?: string;
  savedVideoId?: string;
}

interface AutoMakeModalProps {
  state: AutoMakeState;
  onCancel: () => void;
  onClose: () => void;
  onOpenLibrary: () => void;
  onDownloadLast: () => void;
}

const STEPS: Array<{ key: AutoMakeStep; label: string }> = [
  { key: "trend", label: "Find live trending topic online" },
  { key: "script", label: "Direct stickman script & scenes" },
  { key: "voice", label: "Generate voiceover audio" },
  { key: "record", label: "Animate, mix sound & save video" },
];

const ORDER: Record<AutoMakeStep, number> = {
  idle: -1,
  trend: 0,
  script: 1,
  voice: 2,
  record: 3,
  done: 4,
  error: -2,
};

export function AutoMakeModal({
  state,
  onCancel,
  onClose,
  onOpenLibrary,
  onDownloadLast,
}: AutoMakeModalProps) {
  if (!state.open) return null;

  const isRunning = state.step !== "done" && state.step !== "error" && state.step !== "idle";
  const currentIdx = ORDER[state.step];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="automake-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E4E3DD] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="automake-title"
              className="font-display text-xl font-bold tracking-tight text-[#171715]"
            >
              {state.step === "done"
                ? "Video Ready & Saved"
                : state.step === "error"
                  ? "Auto-Make Stopped"
                  : "Creating Your Video"}
            </h2>
            {state.selectedTopic && (
              <p className="mt-1 text-sm text-[#5C5B55]">{state.selectedTopic}</p>
            )}
          </div>
          {!isRunning && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Auto-Make dialog"
              className="rounded-md p-1.5 text-[#5C5B55] hover:bg-[#EFEEEA] hover:text-[#171715]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <ol className="mt-6 space-y-3 border-y border-[#E4E3DD] py-5">
          {STEPS.map((s, idx) => {
            const done = state.step === "done" || (currentIdx > idx && state.step !== "error");
            const active = state.step === s.key;
            return (
              <li key={s.key} className="flex items-center gap-3 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                  {done ? (
                    <CheckCircle2 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
                  ) : active ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#D94826]" aria-hidden="true" />
                  ) : (
                    <span className="h-2.5 w-2.5 rounded-full border border-[#C9C8C0]" />
                  )}
                </span>
                <span className={active ? "font-semibold text-[#171715]" : done ? "text-[#171715]" : "text-[#8A8982]"}>
                  {s.label}
                </span>
              </li>
            );
          })}
        </ol>

        {isRunning && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-[#5C5B55]">
              <span>{state.message}</span>
              <span className="font-mono tabular-nums">{Math.round(state.progress * 100)}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEEEA]">
              <div
                className="h-full bg-[#D94826] transition-[width] duration-200"
                style={{ width: `${Math.max(6, Math.round(state.progress * 100))}%` }}
              />
            </div>
          </div>
        )}

        {state.step === "error" && state.error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-[#FEF2F2] p-3 text-sm text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{state.error}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          {isRunning && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-[#E4E3DD] px-4 py-2 text-sm font-medium text-[#171715] hover:bg-[#EFEEEA]"
            >
              Cancel
            </button>
          )}
          {state.step === "error" && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#171715] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F2F2C]"
            >
              Close
            </button>
          )}
          {state.step === "done" && (
            <>
              <button
                type="button"
                onClick={onDownloadLast}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E4E3DD] px-4 py-2 text-sm font-medium text-[#171715] hover:bg-[#EFEEEA]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download
              </button>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-4 py-2 text-sm font-semibold text-white hover:bg-[#BF3B1C]"
              >
                <Film className="h-4 w-4" aria-hidden="true" />
                Open Library
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
