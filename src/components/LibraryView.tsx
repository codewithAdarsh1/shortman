import { useEffect, useState } from "react";
import { Download, Film, FolderOpen, Play, Trash2, Wand2, X } from "lucide-react";
import type { SavedVideoRecord } from "../types/studio";
import { getStyle } from "../data/styles";
import { formatBytes, formatDurationShort, sanitizeFilename } from "../utils/timeline";
import { getSavedVideoBlob, triggerBlobDownload } from "../utils/videoLibrary";
import { StyleThumbnail } from "./StyleThumbnail";

interface LibraryViewProps {
  videos: SavedVideoRecord[];
  onDelete: (id: string) => void;
  onLoadStoryboard: (record: SavedVideoRecord) => void;
  onStartAutoMake: () => void;
}

export function LibraryView({
  videos,
  onDelete,
  onLoadStoryboard,
  onStartAutoMake,
}: LibraryViewProps) {
  const [previewVideo, setPreviewVideo] = useState<{
    record: SavedVideoRecord;
    url: string;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewVideo?.url) {
        URL.revokeObjectURL(previewVideo.url);
      }
    };
  }, [previewVideo]);

  const handleOpenPreview = async (record: SavedVideoRecord) => {
    setError(null);
    try {
      const blob = await getSavedVideoBlob(record.id);
      if (!blob) {
        setError("Video file could not be found in local storage.");
        return;
      }
      if (previewVideo?.url) URL.revokeObjectURL(previewVideo.url);
      setPreviewVideo({ record, url: URL.createObjectURL(blob) });
    } catch {
      setError("Failed to load video file from storage.");
    }
  };

  const handleDownload = async (record: SavedVideoRecord) => {
    setError(null);
    try {
      const blob = await getSavedVideoBlob(record.id);
      if (!blob) {
        setError("Video file could not be found in local storage.");
        return;
      }
      const ext = record.mimeType.includes("mp4") ? "mp4" : "webm";
      triggerBlobDownload(blob, `${sanitizeFilename(record.title)}.${ext}`);
    } catch {
      setError("Failed to download video file.");
    }
  };

  const closePreview = () => {
    if (previewVideo?.url) URL.revokeObjectURL(previewVideo.url);
    setPreviewVideo(null);
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-[#E4E3DD] pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#171715] sm:text-4xl">
            Saved Videos
          </h1>
          <p className="mt-2 text-[15px] text-[#5C5B55]">
            Videos rendered with sound are saved locally in your browser so you can replay, edit, or download them anytime.
          </p>
        </div>
        {videos.length > 0 && (
          <p className="font-mono text-xs text-[#5C5B55] tabular-nums">
            {videos.length} {videos.length === 1 ? "video" : "videos"} saved
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {videos.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-[#D5D4CD] bg-white px-6 py-20 text-center">
          <Film className="mx-auto h-8 w-8 text-[#8A8982]" aria-hidden="true" />
          <h2 className="font-display mt-4 text-xl font-semibold text-[#171715]">
            No saved videos yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5C5B55]">
            Hit Record &amp; Save inside the Studio, or click Auto-Make Video to automatically find a trending story and export a stickman video with sound.
          </p>
          <button
            type="button"
            onClick={onStartAutoMake}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#BF3B1C]"
          >
            <Wand2 className="h-4 w-4" aria-hidden="true" />
            Auto-Make First Video
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {videos.map((record) => {
            const styleDef = getStyle(record.styleId);
            const confirming = confirmDeleteId === record.id;
            return (
              <article
                key={record.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#E4E3DD] bg-white"
              >
                <button
                  type="button"
                  onClick={() => handleOpenPreview(record)}
                  aria-label={`Play saved video ${record.title}`}
                  className="group relative aspect-video w-full overflow-hidden border-b border-[#E4E3DD] bg-[#171715] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D94826]"
                >
                  <StyleThumbnail
                    styleId={record.styleId}
                    className="transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors group-hover:bg-black/30">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-[#171715] shadow-md transition-transform group-hover:scale-105">
                      <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C5B55] tabular-nums">
                      <span>{styleDef.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{record.aspectRatio}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatDurationShort(record.durationSec)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatBytes(record.sizeBytes)}</span>
                    </div>
                    <h2 className="font-display mt-2 text-lg font-bold leading-snug text-[#171715]">
                      {record.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#5C5B55]">
                      {record.hasVoiceover ? "Voiced with sound effects" : "Sound effects & captions"}
                      {" · "}
                      {new Date(record.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#EFEEEA] pt-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownload(record)}
                        aria-label={`Download ${record.title}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#171715] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F2F2C]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => onLoadStoryboard(record)}
                        aria-label={`Open ${record.title} in Studio`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E3DD] px-3 py-1.5 text-xs font-medium text-[#171715] hover:bg-[#EFEEEA]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                    </div>

                    {confirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(record.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded px-2 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded px-2 py-1 text-xs text-[#5C5B55] hover:bg-[#EFEEEA]"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(record.id)}
                        aria-label={`Delete ${record.title}`}
                        className="rounded-md p-1.5 text-[#8A8982] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {previewVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Video preview: ${previewVideo.record.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-4xl overflow-hidden rounded-xl bg-[#171715] text-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="font-display truncate text-base font-bold">
                  {previewVideo.record.title}
                </h3>
                <p className="font-mono text-xs text-white/65 tabular-nums">
                  {previewVideo.record.aspectRatio} · {formatDurationShort(previewVideo.record.durationSec)} · {formatBytes(previewVideo.record.sizeBytes)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(previewVideo.record)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D94826] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#BF3B1C]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Close video preview"
                  className="rounded-md p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-black">
              <video
                src={previewVideo.url}
                controls
                autoPlay
                className="max-h-[75vh] w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
