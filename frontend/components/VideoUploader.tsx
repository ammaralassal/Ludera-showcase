"use client";

/**
 * VideoUploader
 *
 * Self-contained drag-and-drop upload widget for the Developer Portal.
 *
 * Props
 * -----
 * developerId  – UUID of the authenticated developer (from session/localStorage).
 * gameId       – UUID of the game this clip belongs to.
 * onSuccess    – called with the newly created VideoClip after a successful upload.
 *
 * Features
 * --------
 * • Drag-and-drop and click-to-browse file selection.
 * • Client-side validation: MIME type, extension, size (50 MB), duration (2 min).
 * • Local <video> preview before upload so the developer can review the clip.
 * • XHR-based upload with a real progress bar.
 * • Inline error display with clear, actionable messages.
 * • Success state showing the uploaded clip's metadata.
 */

import React, { useCallback, useEffect, useId, useRef, useState, DragEvent, ChangeEvent } from "react";
import { useVideoUpload } from "../hooks/useVideoUpload";
import { type VideoClip, formatBytes, formatDuration } from "../lib/videosApi";

// ─── Props ────────────────────────────────────────────────────────────────────

interface VideoUploaderProps {
  developerId: string;
  gameId: string;
  onSuccess?: (clip: VideoClip) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function VideoUploader({ developerId, gameId, onSuccess }: VideoUploaderProps) {
  const id = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);

  const { status, progress, result, error, previewUrl, selectedFile, selectFile, clearFile, submit, reset } =
    useVideoUpload();

  // ── File selection ──────────────────────────────────────────────────────────

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      void selectFile(file);
    },
    [selectFile]
  );

  const handleInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      handleFile(e.target.files?.[0]);
      // Reset the input value so the same file can be re-selected after clear.
      e.target.value = "";
    },
    [handleFile]
  );

  // ── Drag-and-drop ───────────────────────────────────────────────────────────

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files?.[0];
      handleFile(file);
    },
    [handleFile]
  );

  // ── Submit ──────────────────────────────────────────────────────────────────

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void submit(developerId, gameId, title);
    },
    [submit, developerId, gameId, title]
  );

  // ── Success callback (fire once on transition to success) ──────────────────
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    if (status === "success" && result) {
      onSuccessRef.current?.(result);
    }
  }, [status, result]);

  // ─── Render ────────────────────────────────────────────────────────────────

  // Success screen
  if (status === "success" && result) {
    return (
      <SuccessCard
        clip={result}
        onUploadAnother={() => {
          reset();
          setTitle("");
        }}
      />
    );
  }

  const isUploading = status === "uploading";
  const hasFile = selectedFile !== null;
  const canSubmit = hasFile && title.trim().length > 0 && !isUploading && status !== "validating";

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6">
      {/* ── Drop zone ───────────────────────────────────────────────────────── */}
      {!hasFile && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Drop zone: click or drag an MP4 file here"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={[
            "flex flex-col items-center justify-center gap-3 p-12 rounded-2xl border-2 border-dashed",
            "cursor-pointer transition-colors duration-200 select-none",
            isDragOver
              ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30"
              : "border-gray-300 dark:border-gray-600 hover:border-indigo-400 hover:bg-gray-50 dark:hover:bg-gray-800/40",
          ].join(" ")}
        >
          <UploadIcon className="h-12 w-12 text-gray-400" />
          <div className="text-center">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Drag &amp; drop your gameplay clip here
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              or click to browse &nbsp;·&nbsp; MP4 only &nbsp;·&nbsp; max 50 MB &nbsp;·&nbsp; max 2 min
            </p>
          </div>
          <input
            ref={fileInputRef}
            id={`${id}-file`}
            type="file"
            accept="video/mp4,.mp4"
            className="sr-only"
            onChange={handleInputChange}
            aria-hidden="true"
          />
        </div>
      )}

      {/* ── Error banner ────────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800"
        >
          <ErrorIcon className="h-5 w-5 mt-0.5 shrink-0 text-red-500" />
          <div className="flex-1 text-sm text-red-700 dark:text-red-300">{error}</div>
          <button
            onClick={() => { clearFile(); setTitle(""); }}
            className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Preview + form ───────────────────────────────────────────────────── */}
      {hasFile && status !== "error" && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Video preview */}
          <div className="rounded-xl overflow-hidden bg-black aspect-video">
            {previewUrl && (
              <video
                src={previewUrl}
                controls
                className="w-full h-full object-contain"
                aria-label="Preview of selected gameplay clip"
              />
            )}
          </div>

          {/* File metadata */}
          <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
            <FileIcon className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium text-gray-700 dark:text-gray-200">
              {selectedFile?.name}
            </span>
            <span className="shrink-0">{formatBytes(selectedFile?.size ?? 0)}</span>
          </div>

          {/* Title input */}
          <div className="space-y-1.5">
            <label htmlFor={`${id}-title`} className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Clip title <span aria-hidden>*</span>
            </label>
            <input
              id={`${id}-title`}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Boss fight showcase"
              maxLength={120}
              required
              disabled={isUploading}
              className={[
                "w-full rounded-lg border px-4 py-2.5 text-sm",
                "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100",
                "border-gray-300 dark:border-gray-600",
                "focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent",
                "disabled:opacity-60 disabled:cursor-not-allowed",
              ].join(" ")}
            />
            <p className="text-xs text-gray-400">{title.length}/120 characters</p>
          </div>

          {/* Progress bar */}
          {isUploading && progress !== null && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                <span>{progress.label}</span>
                <span>{progress.percent}%</span>
              </div>
              <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-200"
                  style={{ width: `${progress.percent}%` }}
                  role="progressbar"
                  aria-valuenow={progress.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={!canSubmit}
              className={[
                "flex-1 rounded-xl py-2.5 px-6 text-sm font-semibold text-white",
                "bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                "transition-colors duration-150",
              ].join(" ")}
            >
              {isUploading ? "Uploading…" : "Upload clip"}
            </button>
            <button
              type="button"
              onClick={() => { clearFile(); setTitle(""); }}
              disabled={isUploading}
              className={[
                "rounded-xl py-2.5 px-4 text-sm font-medium",
                "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200",
                "border border-gray-300 dark:border-gray-600 hover:border-gray-400",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                "transition-colors duration-150",
              ].join(" ")}
            >
              Clear
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// ─── Success card ─────────────────────────────────────────────────────────────

function SuccessCard({ clip, onUploadAnother }: { clip: VideoClip; onUploadAnother: () => void }) {
  return (
    <div className="w-full max-w-2xl mx-auto rounded-2xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-6 space-y-4">
      <div className="flex items-center gap-3">
        <CheckIcon className="h-7 w-7 text-green-500 shrink-0" />
        <div>
          <p className="font-semibold text-green-800 dark:text-green-200">Clip uploaded successfully!</p>
          <p className="text-xs text-green-600 dark:text-green-400">{clip.title}</p>
        </div>
      </div>

      {/* Playback preview */}
      <div className="rounded-xl overflow-hidden bg-black aspect-video">
        <video src={clip.playback_url} controls className="w-full h-full object-contain" />
      </div>

      {/* Metadata grid */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">Clip ID</dt>
          <dd className="font-mono text-xs truncate text-gray-700 dark:text-gray-200">{clip.clip_id}</dd>
        </div>
        <div>
          <dt className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">Size</dt>
          <dd className="text-gray-700 dark:text-gray-200">{formatBytes(clip.file_size_bytes)}</dd>
        </div>
        <div>
          <dt className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">Duration</dt>
          <dd className="text-gray-700 dark:text-gray-200">{formatDuration(clip.duration_seconds)}</dd>
        </div>
        <div>
          <dt className="text-gray-500 dark:text-gray-400 text-xs uppercase tracking-wide">Uploaded</dt>
          <dd className="text-gray-700 dark:text-gray-200">
            {new Date(clip.uploaded_at).toLocaleString()}
          </dd>
        </div>
      </dl>

      <button
        onClick={onUploadAnother}
        className="w-full rounded-xl py-2.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors duration-150"
      >
        Upload another clip
      </button>
    </div>
  );
}

// ─── SVG icon helpers (inline to avoid an icon-library dependency) ─────────────

function UploadIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
      <polyline points="16 8 12 4 8 8" />
      <line x1="12" y1="4" x2="12" y2="16" />
    </svg>
  );
}

function FileIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  );
}
