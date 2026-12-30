import type { Scene } from "../types/studio";

export interface SceneWindow {
  scene: Scene;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export function computeTimeline(scenes: Scene[]): {
  windows: SceneWindow[];
  totalDurationSec: number;
} {
  let cursor = 0;
  const windows: SceneWindow[] = scenes.map((scene, index) => {
    const durationSec = Math.max(1.5, Number.isFinite(scene.durationSec) ? scene.durationSec : 4);
    const startSec = cursor;
    const endSec = Math.round((cursor + durationSec) * 1000) / 1000;
    cursor = endSec;
    return { scene, index, startSec, endSec, durationSec };
  });
  return { windows, totalDurationSec: cursor };
}

export interface ActiveSceneState {
  window: SceneWindow;
  localSec: number;
  progress: number;
}

export function getActiveSceneAtTime(
  windows: SceneWindow[],
  timeSec: number
): ActiveSceneState | null {
  if (windows.length === 0) return null;
  const clamped = Math.max(0, timeSec);
  for (const win of windows) {
    if (clamped < win.endSec) {
      const localSec = clamped - win.startSec;
      const progress = win.durationSec > 0 ? Math.min(1, Math.max(0, localSec / win.durationSec)) : 0;
      return { window: win, localSec, progress };
    }
  }
  const last = windows[windows.length - 1];
  return { window: last, localSec: last.durationSec, progress: 1 };
}

export function estimateDurationFromNarration(narration: string): number {
  const words = narration.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 3.5;
  return Math.max(2.8, Math.min(10, Math.round((words / 2.55 + 0.9) * 10) / 10));
}

export function getActiveWordIndex(text: string, progress: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return -1;
  const clamped = Math.min(0.9999, Math.max(0, progress));
  return Math.floor(clamped * words.length);
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${mins}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function formatDurationShort(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "stickman-video";
}

export function moveArrayItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.slice();
  }
  const copy = items.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}
