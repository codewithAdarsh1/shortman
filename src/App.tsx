import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AiProviderId,
  MusicGroove,
  SavedVideoRecord,
  Scene,
  Storyboard,
  StudioConfig,
  TrendItem,
  VoiceOption,
  VoiceProvider,
} from "./types/studio";
import { SAMPLE_STORYBOARD } from "./data/sampleStoryboard";
import { StudioAudioEngine } from "./engine/audioEngine";
import { recordStoryboardVideo } from "./engine/videoRecorder";
import {
  deleteSavedVideo,
  getSavedVideoBlob,
  listSavedVideos,
  saveVideoToLibrary,
  triggerBlobDownload,
} from "./utils/videoLibrary";
import { computeTimeline, sanitizeFilename } from "./utils/timeline";
import { Header, type AppView } from "./components/Header";
import { StudioView } from "./components/StudioView";
import { TrendsView } from "./components/TrendsView";
import { LibraryView } from "./components/LibraryView";
import { AutoMakeModal, type AutoMakeState } from "./components/AutoMakeModal";

const STORYBOARD_STORAGE_KEY = "stickdirector_active_storyboard_v1";

function loadInitialStoryboard(): Storyboard {
  try {
    const raw = localStorage.getItem(STORYBOARD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Storyboard;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fall back to sample storyboard
  }
  return SAMPLE_STORYBOARD;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("studio");
  const [storyboard, setStoryboard] = useState<Storyboard>(loadInitialStoryboard);
  const [config, setConfig] = useState<StudioConfig>({
    geminiConfigured: true,
    elevenlabsConfigured: false,
  });
  const [geminiVoices, setGeminiVoices] = useState<VoiceOption[]>([
    { id: "Puck", label: "Puck", description: "Upbeat explainer", provider: "gemini" },
    { id: "Kore", label: "Kore", description: "Clear narrator", provider: "gemini" },
  ]);
  const [elevenlabsVoices, setElevenlabsVoices] = useState<VoiceOption[]>([]);
  const [voiceProvider, setVoiceProvider] = useState<VoiceProvider>("gemini");
  const [aiProvider, setAiProvider] = useState<AiProviderId>("gemini");
  const [voiceId, setVoiceId] = useState<string>("Puck");
  const [musicGroove, setMusicGroove] = useState<MusicGroove>("pulse");
  const [enableSfx, setEnableSfx] = useState<boolean>(true);

  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trendsError, setTrendsError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("All");
  const [trendsFetchedAt, setTrendsFetchedAt] = useState<string | null>(null);

  const [savedVideos, setSavedVideos] = useState<SavedVideoRecord[]>([]);
  const [isDirecting, setIsDirecting] = useState(false);
  const [voicingSceneId, setVoicingSceneId] = useState<string | null>(null);
  const [voicingAll, setVoicingAll] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [studioError, setStudioError] = useState<string | null>(null);

  const [autoMake, setAutoMake] = useState<AutoMakeState>({
    open: false,
    step: "idle",
    selectedTopic: "",
    progress: 0,
    message: "",
  });

  const autoAbortRef = useRef<AbortController | null>(null);
  const audioEngine = useMemo(() => new StudioAudioEngine(), []);

  useEffect(() => {
    return () => {
      audioEngine.dispose();
    };
  }, [audioEngine]);

  // Persist storyboard structure (without audio blobs to stay safely within localStorage quota)
  useEffect(() => {
    try {
      const stripped: Storyboard = {
        ...storyboard,
        scenes: storyboard.scenes.map(({ audioBase64: _a, audioMimeType: _m, ...rest }) => rest),
      };
      localStorage.setItem(STORYBOARD_STORAGE_KEY, JSON.stringify(stripped));
    } catch {
      // Ignore storage quota warnings
    }
  }, [storyboard]);

  // Load server config, voices, and saved videos from IndexedDB
  useEffect(() => {
    void (async () => {
      try {
        const [cfgRes, voiceRes, library] = await Promise.all([
          fetch("/api/config"),
          fetch("/api/voices"),
          listSavedVideos(),
        ]);
        if (cfgRes.ok) {
          setConfig((await cfgRes.json()) as StudioConfig);
        }
        if (voiceRes.ok) {
          const data = (await voiceRes.json()) as {
            geminiVoices?: VoiceOption[];
            elevenlabsVoices?: VoiceOption[];
          };
          if (data.geminiVoices?.length) setGeminiVoices(data.geminiVoices);
          if (data.elevenlabsVoices?.length) setElevenlabsVoices(data.elevenlabsVoices);
        }
        setSavedVideos(library);
      } catch {
        // Keep defaults cleanly
      }
    })();
  }, []);

  const handleChangeVoiceProvider = (provider: VoiceProvider) => {
    setVoiceProvider(provider);
    if (provider === "elevenlabs" && elevenlabsVoices[0]) {
      setVoiceId(elevenlabsVoices[0].id);
    } else if (provider === "gemini" && geminiVoices[0]) {
      setVoiceId(geminiVoices[0].id);
    }
  };

  const fetchTrends = async (category: string, query?: string): Promise<TrendItem[]> => {
    setActiveCategory(category);
    setTrendsLoading(true);
    setTrendsError(null);
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, query, provider: aiProvider }),
      });
      const data = (await res.json()) as {
        trends?: TrendItem[];
        fetchedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch live internet trends.");
      }
      const list = data.trends ?? [];
      setTrends(list);
      setTrendsFetchedAt(data.fetchedAt ?? new Date().toISOString());
      return list;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load live trends.";
      setTrendsError(msg);
      throw err;
    } finally {
      setTrendsLoading(false);
    }
  };

  const directScriptFromTopic = async (
    topic: string,
    summary?: string,
    preferredStyle?: Storyboard["styleId"],
    signal?: AbortSignal
  ): Promise<Storyboard> => {
    const styleToUse = preferredStyle ?? storyboard.styleId;
    const res = await fetch("/api/direct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic,
        summary,
        styleId: styleToUse,
        sceneCount: 5,
        provider: aiProvider,
      }),
      signal,
    });
    const data = (await res.json()) as {
      title?: string;
      hook?: string;
      category?: string;
      scenes?: Scene[];
      error?: string;
    };
    if (!res.ok || !data.scenes?.length) {
      throw new Error(data.error || "Failed to generate stickman script.");
    }
    return {
      id: `proj-${Date.now()}`,
      title: data.title || topic,
      hook: data.hook || "",
      category: data.category || "Trending",
      styleId: styleToUse,
      aspectRatio: storyboard.aspectRatio,
      isSample: false,
      updatedAt: Date.now(),
      scenes: data.scenes,
    };
  };

  const synthesizeVoiceForText = async (
    text: string,
    signal?: AbortSignal
  ): Promise<{ audioBase64: string; mimeType: string; provider: VoiceProvider; durationSec?: number }> => {
    const useEleven = voiceProvider === "elevenlabs" && config.elevenlabsConfigured;
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        provider: useEleven ? "elevenlabs" : "gemini",
        voiceId,
        style: "Clear, lively, engaging stickman video narrator",
      }),
      signal,
    });
    const data = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
      provider?: VoiceProvider;
      error?: string;
    };
    if (!res.ok || !data.audioBase64) {
      throw new Error(data.error || "Failed to generate voiceover audio.");
    }
    let durationSec: number | undefined;
    try {
      const buf = await audioEngine.decodeSceneAudio(
        `tmp-${Date.now()}-${Math.random()}`,
        data.audioBase64
      );
      durationSec = Math.max(2.6, Math.round((buf.duration + 0.45) * 10) / 10);
    } catch {
      durationSec = undefined;
    }
    return {
      audioBase64: data.audioBase64,
      mimeType: data.mimeType || "audio/wav",
      provider: data.provider || (useEleven ? "elevenlabs" : "gemini"),
      durationSec,
    };
  };

  const handleDirectTopic = async (topic: string) => {
    setStudioError(null);
    setIsDirecting(true);
    try {
      const next = await directScriptFromTopic(topic);
      setStoryboard(next);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : "Script generation failed.");
    } finally {
      setIsDirecting(false);
    }
  };

  const handleSelectTrendForStudio = async (trend: TrendItem) => {
    setActiveView("studio");
    setStudioError(null);
    setIsDirecting(true);
    try {
      const next = await directScriptFromTopic(trend.title, trend.summary, trend.suggestedStyle);
      next.sourceUrl = trend.sourceUrl;
      next.sourceTitle = trend.sourceTitle;
      setStoryboard(next);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : "Failed to direct trend script.");
    } finally {
      setIsDirecting(false);
    }
  };

  const handleVoiceScene = async (sceneId: string) => {
    const target = storyboard.scenes.find((s) => s.id === sceneId);
    if (!target || !target.narration.trim()) return;
    setStudioError(null);
    setVoicingSceneId(sceneId);
    try {
      const res = await synthesizeVoiceForText(target.narration);
      setStoryboard((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        scenes: prev.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                audioBase64: res.audioBase64,
                audioMimeType: res.mimeType,
                audioProvider: res.provider,
                durationSec: res.durationSec ?? s.durationSec,
              }
            : s
        ),
      }));
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : "Voiceover generation failed.");
    } finally {
      setVoicingSceneId(null);
    }
  };

  const handleVoiceAllScenes = async () => {
    setStudioError(null);
    setVoicingAll(true);
    try {
      const updatedScenes: Scene[] = [];
      for (const scene of storyboard.scenes) {
        if (!scene.narration.trim()) {
          updatedScenes.push(scene);
          continue;
        }
        const res = await synthesizeVoiceForText(scene.narration);
        updatedScenes.push({
          ...scene,
          audioBase64: res.audioBase64,
          audioMimeType: res.mimeType,
          audioProvider: res.provider,
          durationSec: res.durationSec ?? scene.durationSec,
        });
      }
      setStoryboard((prev) => ({ ...prev, updatedAt: Date.now(), scenes: updatedScenes }));
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : "Voiceover generation failed.");
    } finally {
      setVoicingAll(false);
    }
  };

  const saveRecordedBlob = async (board: Storyboard, blob: Blob, mimeType: string) => {
    const { totalDurationSec } = computeTimeline(board.scenes);
    const id = `vid-${Date.now()}`;
    const strippedBoard: Storyboard = {
      ...board,
      scenes: board.scenes.map(({ audioBase64: _a, audioMimeType: _m, ...rest }) => rest),
    };
    const record: SavedVideoRecord = {
      id,
      title: board.title || "Untitled Stickman Video",
      category: board.category || "Explainer",
      styleId: board.styleId,
      aspectRatio: board.aspectRatio,
      durationSec: totalDurationSec,
      sizeBytes: blob.size,
      mimeType,
      createdAt: Date.now(),
      sceneCount: board.scenes.length,
      hasVoiceover: board.scenes.some((s) => Boolean(s.audioBase64)),
      storyboard: strippedBoard,
    };
    await saveVideoToLibrary(record, blob);
    setSavedVideos(await listSavedVideos());
    return record;
  };

  const handleRecordAndSave = async () => {
    setStudioError(null);
    setIsRecording(true);
    setRecordingProgress(0);
    try {
      const result = await recordStoryboardVideo({
        storyboard,
        audioEngine,
        musicGroove,
        enableSfx,
        onProgress: (prog) => setRecordingProgress(prog),
      });
      await saveRecordedBlob(storyboard, result.blob, result.mimeType);
      const ext = result.mimeType.includes("mp4") ? "mp4" : "webm";
      triggerBlobDownload(result.blob, `${sanitizeFilename(storyboard.title)}.${ext}`);
      setActiveView("library");
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : "Video recording failed.");
    } finally {
      setIsRecording(false);
      setRecordingProgress(0);
    }
  };

  const runAutoMakePipeline = async (explicitTrend?: TrendItem) => {
    autoAbortRef.current?.abort();
    const controller = new AbortController();
    autoAbortRef.current = controller;

    setAutoMake({
      open: true,
      step: explicitTrend ? "script" : "trend",
      selectedTopic: explicitTrend?.title ?? "",
      progress: 0.08,
      message: explicitTrend
        ? "Writing stickman storyboard…"
        : "Scanning the internet for top trending stories…",
    });

    try {
      let chosen = explicitTrend;
      if (!chosen) {
        const res = await fetch("/api/trends", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category: activeCategory, provider: aiProvider }),
          signal: controller.signal,
        });
        const data = (await res.json()) as { trends?: TrendItem[]; error?: string; fetchedAt?: string };
        if (!res.ok || !data.trends?.length) {
          throw new Error(data.error || "Could not find a live trending topic right now.");
        }
        setTrends(data.trends);
        setTrendsFetchedAt(data.fetchedAt ?? new Date().toISOString());
        chosen = data.trends[0];
      }

      setAutoMake((prev) => ({
        ...prev,
        step: "script",
        selectedTopic: chosen!.title,
        progress: 0.25,
        message: "Directing scenes, poses, props, and sound cues…",
      }));

      const directed = await directScriptFromTopic(
        chosen.title,
        chosen.summary,
        chosen.suggestedStyle,
        controller.signal
      );
      directed.sourceUrl = chosen.sourceUrl;
      directed.sourceTitle = chosen.sourceTitle;

      setAutoMake((prev) => ({
        ...prev,
        step: "voice",
        progress: 0.4,
        message: `Generating voiceover (0/${directed.scenes.length})…`,
      }));

      const voicedScenes: Scene[] = [];
      for (let i = 0; i < directed.scenes.length; i++) {
        if (controller.signal.aborted) throw new Error("Cancelled.");
        const scene = directed.scenes[i];
        try {
          const audio = await synthesizeVoiceForText(scene.narration, controller.signal);
          voicedScenes.push({
            ...scene,
            audioBase64: audio.audioBase64,
            audioMimeType: audio.mimeType,
            audioProvider: audio.provider,
            durationSec: audio.durationSec ?? scene.durationSec,
          });
        } catch (voiceErr) {
          // If voice generation fails (e.g., quota/rate limit), continue gracefully with SFX + captions
          if (controller.signal.aborted) throw voiceErr;
          voicedScenes.push(scene);
        }
        const frac = (i + 1) / directed.scenes.length;
        setAutoMake((prev) => ({
          ...prev,
          progress: 0.4 + frac * 0.25,
          message: `Generating voiceover (${i + 1}/${directed.scenes.length})…`,
        }));
      }

      const finalBoard: Storyboard = { ...directed, scenes: voicedScenes };
      setStoryboard(finalBoard);

      setAutoMake((prev) => ({
        ...prev,
        step: "record",
        progress: 0.66,
        message: "Recording animated stickman video with sound…",
      }));

      const recorded = await recordStoryboardVideo({
        storyboard: finalBoard,
        audioEngine,
        musicGroove,
        enableSfx,
        signal: controller.signal,
        onProgress: (p, sceneIdx) => {
          setAutoMake((prev) => ({
            ...prev,
            progress: 0.66 + p * 0.34,
            message: `Rendering scene ${sceneIdx + 1} of ${finalBoard.scenes.length}…`,
          }));
        },
      });

      const saved = await saveRecordedBlob(finalBoard, recorded.blob, recorded.mimeType);
      setAutoMake({
        open: true,
        step: "done",
        selectedTopic: finalBoard.title,
        progress: 1,
        message: "Saved to your Library.",
        savedVideoId: saved.id,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setAutoMake((prev) => ({ ...prev, open: false, step: "idle" }));
        return;
      }
      setAutoMake((prev) => ({
        ...prev,
        step: "error",
        error: err instanceof Error ? err.message : "Auto-Make failed unexpectedly.",
      }));
    }
  };

  const handleDownloadLastAuto = async () => {
    if (!autoMake.savedVideoId) return;
    const record = savedVideos.find((v) => v.id === autoMake.savedVideoId);
    if (!record) return;
    const blob = await getSavedVideoBlob(record.id);
    if (!blob) return;
    const ext = record.mimeType.includes("mp4") ? "mp4" : "webm";
    triggerBlobDownload(blob, `${sanitizeFilename(record.title)}.${ext}`);
  };

  const handleDeleteSavedVideo = async (id: string) => {
    await deleteSavedVideo(id);
    setSavedVideos(await listSavedVideos());
  };

  const handleLoadSavedStoryboard = (record: SavedVideoRecord) => {
    setStoryboard(record.storyboard);
    setActiveView("studio");
  };

  const isBusy = isRecording || voicingAll || isDirecting || (autoMake.open && autoMake.step !== "done" && autoMake.step !== "error");

  return (
    <div className="min-h-screen bg-[#F6F6F3] text-[#171715]">
      <Header
        activeView={activeView}
        onNavigate={(view) => {
          setActiveView(view);
          if (view === "trends" && trends.length === 0 && !trendsLoading && !trendsError) {
            void fetchTrends(activeCategory).catch(() => {});
          }
        }}
        savedCount={savedVideos.length}
        onStartAutoMake={() => void runAutoMakePipeline()}
        isBusy={isBusy}
      />

      {activeView === "studio" && (
        <StudioView
          storyboard={storyboard}
          onUpdateStoryboard={setStoryboard}
          audioEngine={audioEngine}
          config={config}
          geminiVoices={geminiVoices}
          elevenlabsVoices={elevenlabsVoices}
          voiceProvider={voiceProvider}
          onChangeVoiceProvider={handleChangeVoiceProvider}
          aiProvider={aiProvider}
          onChangeAiProvider={setAiProvider}
          voiceId={voiceId}
          onChangeVoiceId={setVoiceId}
          musicGroove={musicGroove}
          onChangeMusicGroove={setMusicGroove}
          enableSfx={enableSfx}
          onToggleSfx={setEnableSfx}
          onDirectTopic={handleDirectTopic}
          isDirecting={isDirecting}
          onVoiceScene={handleVoiceScene}
          onVoiceAllScenes={handleVoiceAllScenes}
          voicingSceneId={voicingSceneId}
          voicingAll={voicingAll}
          onRecordAndSave={handleRecordAndSave}
          isRecording={isRecording}
          recordingProgress={recordingProgress}
          studioError={studioError}
          onDismissError={() => setStudioError(null)}
        />
      )}

      {activeView === "trends" && (
        <TrendsView
          trends={trends}
          loading={trendsLoading}
          error={trendsError}
          activeCategory={activeCategory}
          fetchedAt={trendsFetchedAt}
          onFetchTrends={(cat, query) => {
            void fetchTrends(cat, query).catch(() => {});
          }}
          onSelectForStudio={(t) => void handleSelectTrendForStudio(t)}
          onAutoMakeFromTrend={(t) => void runAutoMakePipeline(t)}
          isBusy={isBusy}
        />
      )}

      {activeView === "library" && (
        <LibraryView
          videos={savedVideos}
          onDelete={(id) => void handleDeleteSavedVideo(id)}
          onLoadStoryboard={handleLoadSavedStoryboard}
          onStartAutoMake={() => void runAutoMakePipeline()}
        />
      )}

      <AutoMakeModal
        state={autoMake}
        onCancel={() => autoAbortRef.current?.abort()}
        onClose={() => setAutoMake((prev) => ({ ...prev, open: false, step: "idle" }))}
        onOpenLibrary={() => {
          setAutoMake((prev) => ({ ...prev, open: false, step: "idle" }));
          setActiveView("library");
        }}
        onDownloadLast={() => void handleDownloadLastAuto()}
      />
    </div>
  );
}
