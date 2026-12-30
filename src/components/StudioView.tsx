import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  AlertCircle,
  Check,
  Copy,
  Download,
} from "lucide-react";
import type {
  AiProviderId,
  AspectRatio,
  CameraMove,
  MusicGroove,
  PropType,
  Scene,
  SfxCue,
  StickmanPose,
  Storyboard,
  StudioConfig,
  StyleId,
  VoiceOption,
  VoiceProvider,
} from "../types/studio";
import { STICKMAN_STYLES, getStyle } from "../data/styles";
import { renderStickmanFrame } from "../engine/stickmanRenderer";
import type { StudioAudioEngine } from "../engine/audioEngine";
import {
  computeTimeline,
  estimateDurationFromNarration,
  formatDurationShort,
  formatTimecode,
  getActiveSceneAtTime,
  moveArrayItem,
  sanitizeFilename,
} from "../utils/timeline";
import {
  AI_PROVIDERS,
  buildOpenCodePrompt,
  getProviderMeta,
  isProviderConfigured,
} from "../utils/aiProviders";
import { triggerBlobDownload } from "../utils/videoLibrary";
import { StyleThumbnail } from "./StyleThumbnail";

type InspectorTab = "scene" | "style" | "audio" | "ai";

const POSES: Array<{ value: StickmanPose; label: string }> = [
  { value: "wave", label: "Wave" },
  { value: "present", label: "Present" },
  { value: "point", label: "Point" },
  { value: "think", label: "Think" },
  { value: "walk", label: "Walk" },
  { value: "run", label: "Run" },
  { value: "celebrate", label: "Celebrate" },
  { value: "shocked", label: "Shocked" },
  { value: "typing", label: "Typing" },
  { value: "shrug", label: "Shrug" },
  { value: "climb", label: "Climb" },
  { value: "look", label: "Look Around" },
];

const PROPS: Array<{ value: PropType; label: string }> = [
  { value: "lightbulb", label: "Lightbulb" },
  { value: "chart_up", label: "Rising Chart" },
  { value: "chart_down", label: "Falling Chart" },
  { value: "rocket", label: "Rocket" },
  { value: "globe", label: "Globe" },
  { value: "clock", label: "Clock" },
  { value: "lightning", label: "Lightning" },
  { value: "money", label: "Money" },
  { value: "laptop", label: "Laptop" },
  { value: "phone", label: "Phone" },
  { value: "trophy", label: "Trophy" },
  { value: "news", label: "Headline News" },
  { value: "brain", label: "Brain" },
  { value: "heart", label: "Heart" },
  { value: "target", label: "Target" },
];

const CAMERAS: Array<{ value: CameraMove; label: string }> = [
  { value: "static", label: "Static" },
  { value: "zoom_in", label: "Slow Zoom In" },
  { value: "pan_left", label: "Pan Left" },
  { value: "pan_right", label: "Pan Right" },
  { value: "bounce", label: "Energetic Bounce" },
];

const SFX_LIST: Array<{ value: SfxCue; label: string }> = [
  { value: "pop", label: "Pop" },
  { value: "whoosh", label: "Whoosh" },
  { value: "ding", label: "Ding" },
  { value: "boom", label: "Boom" },
  { value: "rise", label: "Rise" },
  { value: "swoosh", label: "Swoosh" },
  { value: "type", label: "Typing" },
  { value: "applause", label: "Applause" },
];

interface StudioViewProps {
  storyboard: Storyboard;
  onUpdateStoryboard: (updater: (prev: Storyboard) => Storyboard) => void;
  audioEngine: StudioAudioEngine;
  config: StudioConfig;
  geminiVoices: VoiceOption[];
  elevenlabsVoices: VoiceOption[];
  voiceProvider: VoiceProvider;
  onChangeVoiceProvider: (provider: VoiceProvider) => void;
  aiProvider: AiProviderId;
  onChangeAiProvider: (provider: AiProviderId) => void;
  voiceId: string;
  onChangeVoiceId: (id: string) => void;
  musicGroove: MusicGroove;
  onChangeMusicGroove: (groove: MusicGroove) => void;
  enableSfx: boolean;
  onToggleSfx: (enabled: boolean) => void;
  onDirectTopic: (topic: string) => Promise<void>;
  isDirecting: boolean;
  onVoiceScene: (sceneId: string) => Promise<void>;
  onVoiceAllScenes: () => Promise<void>;
  voicingSceneId: string | null;
  voicingAll: boolean;
  onRecordAndSave: () => Promise<void>;
  isRecording: boolean;
  recordingProgress: number;
  studioError: string | null;
  onDismissError: () => void;
}

export function StudioView({
  storyboard,
  onUpdateStoryboard,
  audioEngine,
  config,
  geminiVoices,
  elevenlabsVoices,
  voiceProvider,
  onChangeVoiceProvider,
  aiProvider,
  onChangeAiProvider,
  voiceId,
  onChangeVoiceId,
  musicGroove,
  onChangeMusicGroove,
  enableSfx,
  onToggleSfx,
  onDirectTopic,
  isDirecting,
  onVoiceScene,
  onVoiceAllScenes,
  voicingSceneId,
  voicingAll,
  onRecordAndSave,
  isRecording,
  recordingProgress,
  studioError,
  onDismissError,
}: StudioViewProps) {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("scene");
  const [selectedSceneId, setSelectedSceneId] = useState<string>(storyboard.scenes[0]?.id ?? "");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [topicInput, setTopicInput] = useState("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playTimeRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const lastPlayedSceneRef = useRef<number>(-1);
  const storyboardRef = useRef(storyboard);
  storyboardRef.current = storyboard;

  const { windows, totalDurationSec } = useMemo(
    () => computeTimeline(storyboard.scenes),
    [storyboard.scenes]
  );
  const windowsRef = useRef(windows);
  windowsRef.current = windows;
  const totalDurRef = useRef(totalDurationSec);
  totalDurRef.current = totalDurationSec;

  useEffect(() => {
    if (!storyboard.scenes.some((s) => s.id === selectedSceneId)) {
      setSelectedSceneId(storyboard.scenes[0]?.id ?? "");
      setCurrentTime(0);
      playTimeRef.current = 0;
    }
  }, [storyboard.scenes, selectedSceneId]);

  const activeSceneIndex = Math.max(
    0,
    storyboard.scenes.findIndex((s) => s.id === selectedSceneId)
  );
  const activeScene = storyboard.scenes[activeSceneIndex];
  const styleDef = getStyle(storyboard.styleId);
  const voicedCount = storyboard.scenes.filter((s) => Boolean(s.audioBase64)).length;

  const canvasWidth = storyboard.aspectRatio === "9:16" ? 540 : 960;
  const canvasHeight = storyboard.aspectRatio === "9:16" ? 960 : 540;

  // Draw helper
  const drawAtTime = (timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const active = getActiveSceneAtTime(windowsRef.current, timeSec);
    if (!active) return;
    renderStickmanFrame(ctx, canvas.width, canvas.height, {
      scene: active.window.scene,
      sceneIndex: active.window.index,
      totalScenes: windowsRef.current.length,
      styleId: storyboardRef.current.styleId,
      localSec: active.localSec,
      progress: active.progress,
      speaking: Boolean(active.window.scene.audioBase64),
      title: storyboardRef.current.title,
    });
  };

  // Repaint whenever storyboard, style, aspect ratio, or paused scrub time changes
  useEffect(() => {
    if (!isPlaying) {
      drawAtTime(currentTime);
    }
  }, [storyboard, currentTime, isPlaying]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      lastPlayedSceneRef.current = -1;
      audioEngine.stopAll();
      return;
    }

    audioEngine.ensureContext();
    if (musicGroove !== "none") {
      audioEngine.startMusic(musicGroove);
    }

    let rafId = 0;
    const step = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      let nextTime = playTimeRef.current + dt;
      if (nextTime >= totalDurRef.current) {
        playTimeRef.current = 0;
        setCurrentTime(0);
        setIsPlaying(false);
        return;
      }

      playTimeRef.current = nextTime;
      setCurrentTime(nextTime);

      const active = getActiveSceneAtTime(windowsRef.current, nextTime);
      if (active && active.window.index !== lastPlayedSceneRef.current) {
        lastPlayedSceneRef.current = active.window.index;
        setSelectedSceneId(active.window.scene.id);
        if (enableSfx) {
          audioEngine.playSfx(active.window.scene.sfx, 0.28);
        }
        if (active.window.scene.audioBase64) {
          void audioEngine
            .decodeSceneAudio(
              `${active.window.scene.id}:${active.window.scene.audioBase64.slice(0, 24)}`,
              active.window.scene.audioBase64
            )
            .then((buf) => {
              audioEngine.stopAllVoices();
              audioEngine.playBuffer(buf, active.localSec, 1.0);
            })
            .catch(() => {
              // Ignore decode errors during live preview
            });
        }
      }

      drawAtTime(nextTime);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngine.stopAll();
    };
  }, [isPlaying, musicGroove, enableSfx, audioEngine]);

  const handleTogglePlay = () => {
    if (isRecording) return;
    if (!isPlaying && currentTime >= totalDurationSec - 0.05) {
      playTimeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleRestart = () => {
    playTimeRef.current = 0;
    setCurrentTime(0);
    lastPlayedSceneRef.current = -1;
    if (storyboard.scenes[0]) {
      setSelectedSceneId(storyboard.scenes[0].id);
    }
    drawAtTime(0);
  };

  const handleScrub = (val: number) => {
    playTimeRef.current = val;
    setCurrentTime(val);
    const active = getActiveSceneAtTime(windows, val);
    if (active) setSelectedSceneId(active.window.scene.id);
    drawAtTime(val);
  };

  const handleSelectScene = (scene: Scene, startSec: number) => {
    setSelectedSceneId(scene.id);
    // Jump near mid-early point so whiteboard strokes look lively
    const previewOffset = Math.min(scene.durationSec * 0.35, 1.1);
    const target = Math.min(totalDurationSec, startSec + previewOffset);
    playTimeRef.current = target;
    setCurrentTime(target);
    drawAtTime(target);
  };

  const updateActiveScene = (patch: Partial<Scene>) => {
    if (!activeScene) return;
    onUpdateStoryboard((prev) => ({
      ...prev,
      isSample: false,
      updatedAt: Date.now(),
      scenes: prev.scenes.map((s) => (s.id === activeScene.id ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddScene = () => {
    const newScene: Scene = {
      id: `scene-${Date.now()}`,
      heading: `Scene ${storyboard.scenes.length + 1}`,
      narration: "And here is the surprising twist that brings the whole story together.",
      caption: "The surprising twist",
      durationSec: 4.5,
      pose: "point",
      prop: "lightning",
      camera: "zoom_in",
      sfx: "whoosh",
      mood: "excited",
    };
    onUpdateStoryboard((prev) => ({
      ...prev,
      isSample: false,
      updatedAt: Date.now(),
      scenes: [...prev.scenes, newScene],
    }));
    setSelectedSceneId(newScene.id);
  };

  const handleDeleteScene = (id: string) => {
    if (storyboard.scenes.length <= 1) return;
    onUpdateStoryboard((prev) => ({
      ...prev,
      isSample: false,
      updatedAt: Date.now(),
      scenes: prev.scenes.filter((s) => s.id !== id),
    }));
  };

  const handleMoveScene = (fromIdx: number, dir: -1 | 1) => {
    const toIdx = fromIdx + dir;
    if (toIdx < 0 || toIdx >= storyboard.scenes.length) return;
    onUpdateStoryboard((prev) => ({
      ...prev,
      isSample: false,
      updatedAt: Date.now(),
      scenes: moveArrayItem(prev.scenes, fromIdx, toIdx),
    }));
  };

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicInput.trim()) return;
    await onDirectTopic(topicInput.trim());
    setTopicInput("");
    setCurrentTime(0);
    playTimeRef.current = 0;
  };

  const activeVoices = voiceProvider === "elevenlabs" ? elevenlabsVoices : geminiVoices;

  return (
    <main className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6 sm:py-5">
      {studioError && (
        <div
          role="alert"
          className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{studioError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="shrink-0 text-xs font-semibold underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left Dominant Stage + Timeline */}
        <section className="min-w-0 flex-1">
          {/* Project title & clean unboxed metadata */}
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1">
              <label htmlFor="project-title" className="sr-only">
                Video project title
              </label>
              <input
                id="project-title"
                type="text"
                value={storyboard.title}
                onChange={(e) =>
                  onUpdateStoryboard((prev) => ({
                    ...prev,
                    title: e.target.value,
                    isSample: false,
                    updatedAt: Date.now(),
                  }))
                }
                className="font-display w-full bg-transparent text-xl font-bold tracking-tight text-[#171715] focus:outline-none focus:underline focus:decoration-[#D94826] focus:underline-offset-4 sm:text-[26px]"
              />
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C5B55] tabular-nums">
                <span>{styleDef.name}</span>
                <span aria-hidden="true">·</span>
                <span>{storyboard.aspectRatio}</span>
                <span aria-hidden="true">·</span>
                <span>{storyboard.scenes.length} scenes</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{formatDurationShort(totalDurationSec)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {voicedCount === storyboard.scenes.length && voicedCount > 0
                    ? "All voiced"
                    : `${voicedCount}/${storyboard.scenes.length} voiced`}
                </span>
                {storyboard.isSample && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sample storyboard</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onRecordAndSave}
              disabled={isRecording || voicingAll || isDirecting}
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#171715] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2F2F2C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94826] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRecording ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span className="font-mono tabular-nums">Saving {Math.round(recordingProgress * 100)}%</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Record &amp; Save Video</span>
                </>
              )}
            </button>
          </div>

          {/* Live Canvas Preview Frame */}
          <div className="overflow-hidden rounded-xl border border-[#E4E3DD] bg-white">
            <div
              className={`relative mx-auto flex w-full items-center justify-center ${
                storyboard.aspectRatio === "9:16" ? "bg-[#EBEAE4] py-4" : ""
              }`}
              style={
                storyboard.aspectRatio === "16:9"
                  ? { backgroundColor: styleDef.background }
                  : undefined
              }
            >
              <canvas
                ref={canvasRef}
                data-testid="stickman-canvas"
                width={canvasWidth}
                height={canvasHeight}
                className={
                  storyboard.aspectRatio === "9:16"
                    ? "h-[440px] w-auto rounded-lg shadow-sm sm:h-[490px]"
                    : "aspect-video max-h-[490px] w-full object-contain"
                }
              />

              {isRecording && (
                <div className="absolute inset-x-0 bottom-0 bg-black/70 px-4 py-2.5 text-white backdrop-blur-sm">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>Recording video with synced audio…</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(recordingProgress * 100)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/25">
                    <div
                      className="h-full bg-[#D94826] transition-[width] duration-150"
                      style={{ width: `${Math.round(recordingProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Transport Controls */}
            <div className="flex items-center gap-2 border-t border-[#E4E3DD] bg-white px-3 py-2.5 sm:gap-3 sm:px-4">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={isRecording}
                aria-label={isPlaying ? "Pause preview" : "Play preview"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D94826] text-white transition-colors hover:bg-[#BF3B1C] disabled:opacity-50"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleRestart}
                disabled={isRecording}
                aria-label="Restart preview from beginning"
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5C5B55] hover:bg-[#EFEEEA] hover:text-[#171715] sm:flex"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>

              <span className="font-mono shrink-0 text-[11px] text-[#171715] tabular-nums sm:w-12 sm:text-right sm:text-xs">
                {formatTimecode(currentTime)}
              </span>

              <label htmlFor="timeline-scrubber" className="sr-only">
                Scrub video timeline
              </label>
              <input
                id="timeline-scrubber"
                type="range"
                min={0}
                max={Math.max(0.1, totalDurationSec)}
                step={0.05}
                value={Math.min(currentTime, totalDurationSec)}
                onChange={(e) => handleScrub(Number(e.target.value))}
                disabled={isRecording}
                className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[#D94826]"
              />

              <span className="font-mono shrink-0 text-[11px] text-[#5C5B55] tabular-nums sm:w-12 sm:text-xs">
                {formatTimecode(totalDurationSec)}
              </span>

              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  audioEngine.setMuted(next);
                }}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5C5B55] hover:bg-[#EFEEEA] hover:text-[#171715]"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Horizontal Scene Timeline Strip */}
          <div className="mt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#171715]">Storyboard Scenes</h2>
              <button
                type="button"
                onClick={handleAddScene}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold text-[#D94826] hover:bg-[#D94826]/10"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Scene
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2" data-testid="scene-strip">
              {windows.map((win) => {
                const selected = win.scene.id === activeScene?.id;
                return (
                  <div
                    key={win.scene.id}
                    className={`group flex w-[205px] shrink-0 flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? "border-[#D94826] bg-white ring-1 ring-[#D94826]/20"
                        : "border-[#E4E3DD] bg-white hover:border-[#C9C8C0]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectScene(win.scene, win.startSec)}
                      className="text-left focus-visible:outline-2 focus-visible:outline-[#D94826]"
                    >
                      <div className="flex items-center justify-between font-mono text-[11px] text-[#5C5B55] tabular-nums">
                        <span>{String(win.index + 1).padStart(2, "0")}</span>
                        <span>
                          {win.durationSec.toFixed(1)}s{win.scene.audioBase64 ? " · Voiced" : ""}
                        </span>
                      </div>
                      <p className="mt-1.5 truncate text-sm font-semibold text-[#171715]">
                        {win.scene.heading}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C5B55]">
                        {win.scene.narration || "No narration yet."}
                      </p>
                    </button>

                    <div className="mt-3 flex items-center justify-between border-t border-[#EFEEEA] pt-2">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMoveScene(win.index, -1)}
                          disabled={win.index === 0}
                          aria-label={`Move scene ${win.index + 1} left`}
                          className="rounded p-1 text-[#5C5B55] hover:bg-[#EFEEEA] disabled:opacity-30"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveScene(win.index, 1)}
                          disabled={win.index === windows.length - 1}
                          aria-label={`Move scene ${win.index + 1} right`}
                          className="rounded p-1 text-[#5C5B55] hover:bg-[#EFEEEA] disabled:opacity-30"
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      {storyboard.scenes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteScene(win.scene.id)}
                          aria-label={`Delete scene ${win.index + 1}`}
                          className="rounded p-1 text-[#8A8982] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Inspector Panel */}
        <aside className="w-full shrink-0 rounded-xl border border-[#E4E3DD] bg-white lg:w-[370px]">
          {/* Inspector Segmented Tabs */}
          <div
            role="tablist"
            aria-label="Studio inspector"
            className="grid grid-cols-4 border-b border-[#E4E3DD] p-1.5"
          >
            {(
              [
                { id: "scene", label: "Scene" },
                { id: "style", label: "Style" },
                { id: "audio", label: "Sound" },
                { id: "ai", label: "AI APIs" },
              ] as const
            ).map((tab) => {
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setInspectorTab(tab.id)}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#EFEEEA] text-[#171715]"
                      : "text-[#5C5B55] hover:text-[#171715]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="p-4 sm:p-5">
            {inspectorTab === "scene" && (
              <div className="space-y-5">
                {/* Quick Script Generator */}
                <form onSubmit={handleDirectSubmit} className="border-b border-[#EFEEEA] pb-5">
                  <label htmlFor="quick-topic" className="block text-xs font-semibold text-[#171715]">
                    Generate Script from Any Topic
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="quick-topic"
                      type="text"
                      value={topicInput}
                      onChange={(e) => setTopicInput(e.target.value)}
                      placeholder="e.g. Why sleep resets memory"
                      className="h-9 flex-1 rounded-lg border border-[#E4E3DD] bg-[#FBFBF9] px-3 text-sm text-[#171715] placeholder:text-[#8A8982] focus:border-[#D94826] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isDirecting || !topicInput.trim()}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D94826] px-3 text-xs font-semibold text-white hover:bg-[#BF3B1C] disabled:opacity-50"
                    >
                      {isDirecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Direct
                    </button>
                  </div>
                </form>

                {activeScene && (
                  <>
                    <div>
                      <label htmlFor="scene-heading" className="block text-xs font-semibold text-[#171715]">
                        Scene {activeSceneIndex + 1} Heading
                      </label>
                      <input
                        id="scene-heading"
                        type="text"
                        value={activeScene.heading}
                        onChange={(e) => updateActiveScene({ heading: e.target.value })}
                        className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] px-3 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="scene-narration" className="text-xs font-semibold text-[#171715]">
                          Voiceover Script
                        </label>
                        <button
                          type="button"
                          onClick={() => void onVoiceScene(activeScene.id)}
                          disabled={voicingSceneId === activeScene.id || !activeScene.narration.trim()}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D94826] hover:underline disabled:opacity-50"
                        >
                          {voicingSceneId === activeScene.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Mic className="h-3 w-3" aria-hidden="true" />
                          )}
                          {activeScene.audioBase64 ? "Re-voice" : "Voice Scene"}
                        </button>
                      </div>
                      <textarea
                        id="scene-narration"
                        rows={3}
                        value={activeScene.narration}
                        onChange={(e) => {
                          const narration = e.target.value;
                          updateActiveScene({
                            narration,
                            durationSec: estimateDurationFromNarration(narration),
                            audioBase64: undefined,
                            audioMimeType: undefined,
                          });
                        }}
                        className="mt-1.5 w-full resize-none rounded-lg border border-[#E4E3DD] p-3 text-sm leading-relaxed text-[#171715] focus:border-[#D94826] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="scene-caption" className="block text-xs font-semibold text-[#171715]">
                        On-Screen Caption
                      </label>
                      <input
                        id="scene-caption"
                        type="text"
                        value={activeScene.caption}
                        onChange={(e) => updateActiveScene({ caption: e.target.value })}
                        className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] px-3 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="scene-pose" className="block text-xs font-semibold text-[#171715]">
                          Action Pose
                        </label>
                        <select
                          id="scene-pose"
                          value={activeScene.pose}
                          onChange={(e) => updateActiveScene({ pose: e.target.value as StickmanPose })}
                          className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] bg-white px-2.5 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                        >
                          {POSES.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="scene-prop" className="block text-xs font-semibold text-[#171715]">
                          Visual Prop
                        </label>
                        <select
                          id="scene-prop"
                          value={activeScene.prop}
                          onChange={(e) => updateActiveScene({ prop: e.target.value as PropType })}
                          className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] bg-white px-2.5 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                        >
                          {PROPS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="scene-camera" className="block text-xs font-semibold text-[#171715]">
                          Camera Move
                        </label>
                        <select
                          id="scene-camera"
                          value={activeScene.camera}
                          onChange={(e) => updateActiveScene({ camera: e.target.value as CameraMove })}
                          className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] bg-white px-2.5 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                        >
                          {CAMERAS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="scene-sfx" className="text-xs font-semibold text-[#171715]">
                            Sound Effect
                          </label>
                          <button
                            type="button"
                            onClick={() => audioEngine.playSfx(activeScene.sfx, 0.35)}
                            className="text-[11px] font-medium text-[#D94826] hover:underline"
                          >
                            Preview
                          </button>
                        </div>
                        <select
                          id="scene-sfx"
                          value={activeScene.sfx}
                          onChange={(e) => {
                            const cue = e.target.value as SfxCue;
                            updateActiveScene({ sfx: cue });
                            audioEngine.playSfx(cue, 0.3);
                          }}
                          className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] bg-white px-2.5 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                        >
                          {SFX_LIST.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#EFEEEA] pt-4">
                      <label htmlFor="scene-partner" className="text-xs font-semibold text-[#171715]">
                        Show second character
                      </label>
                      <input
                        id="scene-partner"
                        type="checkbox"
                        checked={Boolean(activeScene.hasPartner)}
                        onChange={(e) => updateActiveScene({ hasPartner: e.target.checked })}
                        className="h-4 w-4 accent-[#D94826]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="scene-duration" className="font-semibold text-[#171715]">
                          Scene Duration
                        </label>
                        <span className="font-mono text-[#5C5B55] tabular-nums">
                          {activeScene.durationSec.toFixed(1)}s
                        </span>
                      </div>
                      <input
                        id="scene-duration"
                        type="range"
                        min={2}
                        max={10}
                        step={0.1}
                        value={activeScene.durationSec}
                        onChange={(e) => updateActiveScene({ durationSec: Number(e.target.value) })}
                        className="mt-2 h-1.5 w-full cursor-pointer accent-[#D94826]"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {inspectorTab === "style" && (
              <div className="space-y-5">
                <div>
                  <span className="block text-xs font-semibold text-[#171715]">Aspect Ratio</span>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#EFEEEA] p-1">
                    {(
                      [
                        { id: "16:9", label: "16:9 Landscape" },
                        { id: "9:16", label: "9:16 Vertical" },
                      ] as Array<{ id: AspectRatio; label: string }>
                    ).map((ratio) => {
                      const active = storyboard.aspectRatio === ratio.id;
                      return (
                        <button
                          key={ratio.id}
                          type="button"
                          onClick={() =>
                            onUpdateStoryboard((prev) => ({ ...prev, aspectRatio: ratio.id }))
                          }
                          className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? "bg-white text-[#171715] shadow-sm"
                              : "text-[#5C5B55] hover:text-[#171715]"
                          }`}
                        >
                          {ratio.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#171715]">
                    Animation Style
                  </span>
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    {STICKMAN_STYLES.map((st) => {
                      const active = storyboard.styleId === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() =>
                            onUpdateStoryboard((prev) => ({
                              ...prev,
                              styleId: st.id as StyleId,
                            }))
                          }
                          aria-pressed={active}
                          className={`overflow-hidden rounded-lg border text-left transition-colors ${
                            active
                              ? "border-[#D94826] ring-1 ring-[#D94826]/30"
                              : "border-[#E4E3DD] hover:border-[#C9C8C0]"
                          }`}
                        >
                          <div className="aspect-video w-full overflow-hidden border-b border-[#EFEEEA]">
                            <StyleThumbnail styleId={st.id} />
                          </div>
                          <div className="px-2.5 py-2">
                            <p className="truncate text-xs font-semibold text-[#171715]">
                              {st.name}
                            </p>
                            <p className="font-mono text-[10px] text-[#5C5B55]">{st.code}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === "audio" && (
              <div className="space-y-5">
                <div>
                  <span className="block text-xs font-semibold text-[#171715]">
                    Voiceover Engine
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#EFEEEA] p-1">
                    <button
                      type="button"
                      onClick={() => onChangeVoiceProvider("gemini")}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                        voiceProvider === "gemini"
                          ? "bg-white text-[#171715] shadow-sm"
                          : "text-[#5C5B55] hover:text-[#171715]"
                      }`}
                    >
                      Free Gemini Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeVoiceProvider("elevenlabs")}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                        voiceProvider === "elevenlabs"
                          ? "bg-white text-[#171715] shadow-sm"
                          : "text-[#5C5B55] hover:text-[#171715]"
                      }`}
                    >
                      ElevenLabs
                    </button>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#5C5B55]">
                    {voiceProvider === "elevenlabs"
                      ? config.elevenlabsConfigured
                        ? "ElevenLabs is connected and ready for voice synthesis."
                        : "Add ELEVENLABS_API_KEY in Settings > Secrets to synthesize with ElevenLabs, or switch to Free Gemini Voice."
                      : "Included free with server-side Gemini TTS (24 kHz WAV narration)."}
                  </p>
                </div>

                <div>
                  <label htmlFor="voice-persona" className="block text-xs font-semibold text-[#171715]">
                    Voice Persona
                  </label>
                  <select
                    id="voice-persona"
                    value={voiceId}
                    onChange={(e) => onChangeVoiceId(e.target.value)}
                    className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] bg-white px-2.5 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                  >
                    {activeVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.description}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void onVoiceAllScenes()}
                  disabled={voicingAll || isRecording || (voiceProvider === "elevenlabs" && !config.elevenlabsConfigured)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#D94826] px-4 text-sm font-semibold text-white hover:bg-[#BF3B1C] disabled:opacity-50"
                >
                  {voicingAll ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Generating Voiceovers…</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      <span>Voice All Scenes ({storyboard.scenes.length})</span>
                    </>
                  )}
                </button>

                <div className="border-t border-[#EFEEEA] pt-5">
                  <label htmlFor="music-groove" className="block text-xs font-semibold text-[#171715]">
                    Background Sound Groove
                  </label>
                  <select
                    id="music-groove"
                    value={musicGroove}
                    onChange={(e) => onChangeMusicGroove(e.target.value as MusicGroove)}
                    className="mt-1.5 h-9 w-full rounded-lg border border-[#E4E3DD] bg-white px-2.5 text-sm text-[#171715] focus:border-[#D94826] focus:outline-none"
                  >
                    <option value="none">No background beat</option>
                    <option value="pulse">Calm Pulse</option>
                    <option value="upbeat">Upbeat Explainer</option>
                    <option value="mystery">Mystery Story</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <label htmlFor="sfx-toggle" className="text-xs font-semibold text-[#171715]">
                    Scene transition sound effects
                  </label>
                  <input
                    id="sfx-toggle"
                    type="checkbox"
                    checked={enableSfx}
                    onChange={(e) => onToggleSfx(e.target.checked)}
                    className="h-4 w-4 accent-[#D94826]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="master-volume" className="font-semibold text-[#171715]">
                      Output Volume
                    </label>
                    <span className="font-mono text-[#5C5B55] tabular-nums">
                      {Math.round(volume * 100)}%
                    </span>
                  </div>
                  <input
                    id="master-volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setVolume(val);
                      audioEngine.setVolume(val);
                    }}
                    className="mt-2 h-1.5 w-full cursor-pointer accent-[#D94826]"
                  />
                </div>

                <div className="rounded-lg bg-[#F6F6F3] p-3 text-xs leading-relaxed text-[#5C5B55]">
                  When you click <span className="font-semibold text-[#171715]">Record &amp; Save Video</span>, your voiceover, scene sound effects, and background groove are mixed directly into the exported video file.
                </div>
              </div>
            )}

            {inspectorTab === "ai" && (
              <div className="space-y-5">
                <div>
                  <span className="block text-xs font-semibold text-[#171715]">
                    Script &amp; Trend AI Provider
                  </span>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5B55]">
                    Choose which server-side AI API writes your stickman scripts and discovers topics.
                  </p>
                  <div className="mt-3 space-y-2">
                    {AI_PROVIDERS.map((p) => {
                      const active = aiProvider === p.id;
                      const connected = isProviderConfigured(p.id, config);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onChangeAiProvider(p.id)}
                          aria-pressed={active}
                          className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                            active
                              ? "border-[#D94826] bg-[#FFF8F6] ring-1 ring-[#D94826]/20"
                              : "border-[#E4E3DD] bg-white hover:border-[#C9C8C0]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#171715]">
                              {p.label}
                            </span>
                            <span
                              className={`text-[11px] font-medium ${
                                connected ? "text-[#15803D]" : "text-[#8A8982]"
                              }`}
                            >
                              {connected ? "Ready" : "Not set"}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-[#5C5B55]">
                            {p.id === "custom" && config.customAiLabel
                              ? `Connected to ${config.customAiLabel}`
                              : p.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg bg-[#F6F6F3] p-3 text-xs leading-relaxed text-[#5C5B55]">
                  <p className="font-semibold text-[#171715]">
                    Active: {getProviderMeta(aiProvider).label}
                  </p>
                  <p className="mt-1">
                    {isProviderConfigured(aiProvider, config)
                      ? "Configured on the server and ready for Direct and Auto-Make."
                      : `Add ${getProviderMeta(aiProvider).envHint} in Settings > Secrets to enable this API.`}
                  </p>
                </div>

                <div className="border-t border-[#EFEEEA] pt-5">
                  <span className="block text-xs font-semibold text-[#171715]">
                    Use with OpenCode / Stickman Director
                  </span>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5B55]">
                    Export this storyboard to run directly inside OpenCode, Claude Code, or Codex with{" "}
                    <span className="font-medium text-[#171715]">stickman-video-director</span>.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const promptText = buildOpenCodePrompt(storyboard);
                        void navigator.clipboard?.writeText(promptText).then(() => {
                          setCopiedPrompt(true);
                          window.setTimeout(() => setCopiedPrompt(false), 1800);
                        });
                      }}
                      className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#171715] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2F2F2C]"
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Prompt</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const stripped = {
                          ...storyboard,
                          scenes: storyboard.scenes.map(
                            ({ audioBase64: _a, audioMimeType: _m, ...rest }) => rest
                          ),
                        };
                        const blob = new Blob([JSON.stringify(stripped, null, 2)], {
                          type: "application/json",
                        });
                        triggerBlobDownload(
                          blob,
                          `${sanitizeFilename(storyboard.title)}-storyboard.json`
                        );
                      }}
                      className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E3DD] px-3 py-2 text-xs font-semibold text-[#171715] hover:bg-[#EFEEEA]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
