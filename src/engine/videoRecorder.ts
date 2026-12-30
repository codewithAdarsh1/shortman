import type { MusicGroove, Storyboard } from "../types/studio";
import { computeTimeline, getActiveSceneAtTime } from "../utils/timeline";
import { renderStickmanFrame } from "./stickmanRenderer";
import type { StudioAudioEngine } from "./audioEngine";

function pickRecorderMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

export interface RecordVideoOptions {
  storyboard: Storyboard;
  audioEngine: StudioAudioEngine;
  musicGroove: MusicGroove;
  enableSfx: boolean;
  onProgress?: (progress: number, sceneIndex: number, elapsedSec: number) => void;
  signal?: AbortSignal;
}

export interface RecordedVideoResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

export async function recordStoryboardVideo(
  opts: RecordVideoOptions
): Promise<RecordedVideoResult> {
  const { storyboard, audioEngine, musicGroove, enableSfx, onProgress, signal } = opts;
  const isVertical = storyboard.aspectRatio === "9:16";
  const width = isVertical ? 720 : 1280;
  const height = isVertical ? 1280 : 720;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to initialize 2D canvas for video export.");

  const { windows, totalDurationSec } = computeTimeline(storyboard.scenes);
  if (windows.length === 0) throw new Error("Cannot record an empty storyboard.");

  audioEngine.stopAll();
  audioEngine.ensureContext();

  // Pre-decode any available voiceover audio buffers
  const buffers = new Map<string, AudioBuffer>();
  for (const win of windows) {
    if (win.scene.audioBase64) {
      try {
        const buf = await audioEngine.decodeSceneAudio(
          `${win.scene.id}:${win.scene.audioBase64.slice(0, 24)}`,
          win.scene.audioBase64
        );
        buffers.set(win.scene.id, buf);
      } catch {
        // Continue recording with visual + SFX even if one clip fails decode
      }
    }
  }

  const canvasStream = canvas.captureStream(30);
  const audioStream = audioEngine.getRecordingStream();
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioStream.getAudioTracks(),
  ]);

  const mimeType = pickRecorderMimeType();
  const recorder = new MediaRecorder(
    combinedStream,
    mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : { videoBitsPerSecond: 3_500_000 }
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  // Paint initial frame before start
  renderStickmanFrame(ctx, width, height, {
    scene: windows[0].scene,
    sceneIndex: 0,
    totalScenes: windows.length,
    styleId: storyboard.styleId,
    localSec: 0,
    progress: 0,
    speaking: buffers.has(windows[0].scene.id),
    title: storyboard.title,
  });

  return new Promise<RecordedVideoResult>((resolve, reject) => {
    let rafId = 0;
    let lastSceneIdx = -1;
    let finished = false;
    const startMs = performance.now();

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      audioEngine.stopAll();
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      cleanup();
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // Ignore stop errors
      }
      reject(new Error("Recording cancelled."));
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error("Video encoder failed while recording."));
    };

    recorder.onstop = () => {
      signal?.removeEventListener("abort", onAbort);
      cleanup();
      if (finished) return;
      finished = true;
      const finalType = mimeType || "video/webm";
      const blob = new Blob(chunks, { type: finalType });
      resolve({ blob, mimeType: finalType, durationSec: totalDurationSec });
    };

    recorder.start(200);
    if (musicGroove !== "none") {
      audioEngine.startMusic(musicGroove);
    }

    const tick = () => {
      if (finished || signal?.aborted) return;
      const elapsedSec = (performance.now() - startMs) / 1000;
      const active = getActiveSceneAtTime(windows, elapsedSec);

      if (active) {
        if (active.window.index !== lastSceneIdx) {
          lastSceneIdx = active.window.index;
          if (enableSfx) {
            audioEngine.playSfx(active.window.scene.sfx, 0.34);
          }
          const voiceBuf = buffers.get(active.window.scene.id);
          if (voiceBuf) {
            audioEngine.playBuffer(voiceBuf, 0, 1.0);
          }
        }

        renderStickmanFrame(ctx, width, height, {
          scene: active.window.scene,
          sceneIndex: active.window.index,
          totalScenes: windows.length,
          styleId: storyboard.styleId,
          localSec: active.localSec,
          progress: active.progress,
          speaking: buffers.has(active.window.scene.id),
          title: storyboard.title,
        });

        onProgress?.(
          Math.min(1, elapsedSec / Math.max(0.1, totalDurationSec)),
          active.window.index,
          elapsedSec
        );
      }

      if (elapsedSec >= totalDurationSec + 0.15) {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
