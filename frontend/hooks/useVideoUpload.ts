"use client";
/**
 * useVideoUpload
 *
 * React hook that encapsulates the full upload lifecycle:
 *   idle → validating → uploading (with progress) → success | error
 *
 * Client-side pre-validation mirrors the server's rules so the user gets
 * instant feedback without a round-trip.
 *
 * Constants
 * ---------
 * MAX_SIZE_BYTES   – 50 MB  (matches MAX_CLIP_SIZE_BYTES on the server)
 * MAX_DURATION_SEC – 120 s  (matches MAX_CLIP_DURATION_SECONDS on the server)
 */

import { useCallback, useRef, useState } from "react";
import {
  uploadClip,
  type UploadProgress,
  type VideoClip,
} from "../lib/videosApi";

// ─── Limits (keep in sync with backend .env defaults) ────────────────────────
const MAX_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_DURATION_SEC = 120; // 2 minutes

// ─── State shape ─────────────────────────────────────────────────────────────

export type UploadStatus =
  | "idle"
  | "validating"
  | "uploading"
  | "success"
  | "error";

export interface UseVideoUploadState {
  status: UploadStatus;
  progress: UploadProgress | null;
  result: VideoClip | null;
  error: string | null;
  /** Blob URL for local preview; revoke when done. */
  previewUrl: string | null;
  /** Validated file ready for submission. */
  selectedFile: File | null;
}

export interface UseVideoUploadActions {
  /** Select and client-side validate a file (creates local preview). */
  selectFile: (file: File) => Promise<void>;
  /** Clear selection and reset state. */
  clearFile: () => void;
  /** Submit the selected file to the backend. */
  submit: (developerId: string, gameId: string, title: string) => Promise<void>;
  /** Reset to idle after success/error. */
  reset: () => void;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useVideoUpload(): UseVideoUploadState & UseVideoUploadActions {
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [result, setResult] = useState<VideoClip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Keep a ref to the object URL so we can revoke it on cleanup.
  const objectUrlRef = useRef<string | null>(null);

  const revokePreview = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  // ── selectFile ──────────────────────────────────────────────────────────────
  const selectFile = useCallback(
    async (file: File) => {
      revokePreview();
      setError(null);
      setResult(null);
      setStatus("validating");

      // 1. MIME / extension
      if (
        !file.name.toLowerCase().endsWith(".mp4") ||
        !file.type.includes("mp4")
      ) {
        setStatus("error");
        setError("Only .mp4 files are accepted. Please choose an MP4 video.");
        return;
      }

      // 2. Size
      if (file.size > MAX_SIZE_BYTES) {
        setStatus("error");
        setError(
          `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). ` +
            `Maximum allowed size is ${MAX_SIZE_BYTES / 1024 / 1024} MB.`,
        );
        return;
      }

      // 3. Duration (via a temporary <video> element)
      const url = URL.createObjectURL(file);
      const durationOk = await checkVideoDuration(url, MAX_DURATION_SEC);
      if (!durationOk) {
        URL.revokeObjectURL(url);
        setStatus("error");
        setError(
          `Clip is too long. Maximum duration is ${MAX_DURATION_SEC} seconds ` +
            `(${Math.floor(MAX_DURATION_SEC / 60)}m ${MAX_DURATION_SEC % 60}s).`,
        );
        return;
      }

      // All checks passed — store for preview
      objectUrlRef.current = url;
      setPreviewUrl(url);
      setSelectedFile(file);
      setStatus("idle");
    },
    [revokePreview],
  );

  // ── clearFile ───────────────────────────────────────────────────────────────
  const clearFile = useCallback(() => {
    revokePreview();
    setSelectedFile(null);
    setPreviewUrl(null);
    setStatus("idle");
    setError(null);
    setResult(null);
    setProgress(null);
  }, [revokePreview]);

  // ── submit ──────────────────────────────────────────────────────────────────
  const submit = useCallback(
    async (developerId: string, gameId: string, title: string) => {
      if (!selectedFile) {
        setError("No file selected. Please choose an MP4 clip first.");
        return;
      }
      if (!title.trim()) {
        setError("Please provide a title for the clip.");
        return;
      }

      setStatus("uploading");
      setError(null);
      setProgress({ percent: 0, label: "Starting upload…" });

      try {
        const clip = await uploadClip(
          developerId,
          gameId,
          title.trim(),
          selectedFile,
          (p) => {
            setProgress(p);
          },
        );

        revokePreview();
        setResult(clip);
        setStatus("success");
        setProgress({ percent: 100, label: "Upload complete!" });
      } catch (err) {
        setStatus("error");
        setError(
          err instanceof Error ? err.message : "An unexpected error occurred.",
        );
        setProgress(null);
      }
    },
    [selectedFile, revokePreview],
  );

  // ── reset ───────────────────────────────────────────────────────────────────
  const reset = useCallback(() => {
    clearFile();
  }, [clearFile]);

  return {
    status,
    progress,
    result,
    error,
    previewUrl,
    selectedFile,
    selectFile,
    clearFile,
    submit,
    reset,
  };
}

// ─── Utility ──────────────────────────────────────────────────────────────────

/**
 * Load a video URL into a hidden <video> element and resolve with whether its
 * duration is within the allowed limit.  Resolves `true` if the metadata
 * loads successfully and duration ≤ maxSeconds; `false` otherwise.
 */
function checkVideoDuration(url: string, maxSeconds: number): Promise<boolean> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    let settled = false;

    const cleanup = () => {
      video.src = "";
      video.remove();
    };

    const settle = (value: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(value);
    };

    video.onloadedmetadata = () => {
      settle(isFinite(video.duration) && video.duration <= maxSeconds);
    };

    video.onerror = () => {
      // If we can't probe, let the server validate instead.
      settle(true);
    };

    // Timeout safety net (5 s)
    const timer = setTimeout(() => {
      settle(true); // pass-through; server will catch it
    }, 5000);

    video.src = url;
  });
}
