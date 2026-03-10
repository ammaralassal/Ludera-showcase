# Code Review: PR #5 — feat: video uploads

**Author:** Ammar Alassal (`@ammaralassal`)
**Branch:** `ammaralassal/video-upload` -> `main`
**Linked issue:** [CAP-23](https://linear.app/capstone-1/issue/CAP-23)
**Stats:** +2,666 / -14 across 22 files
**Review date:** 2026-03-03

---

## PR Summary

Implements an end-to-end video upload system allowing developers to upload short MP4 gameplay clips. Clips are stored in S3 (via local MinIO for dev) with metadata persisted in PostgreSQL.

### Backend

- **5 new API endpoints** (`POST /videos/upload`, `GET /videos`, `GET /videos/{clip_id}`, `DELETE /videos/{clip_id}`, `DELETE /videos/{clip_id}/hard`)
- **New model:** `video_clips` table with FK references to `games` and `users`
- **S3 service:** configurable client supporting both MinIO (local) and AWS S3
- **Video validation:** MIME type, extension, file size (50 MB), magic bytes, duration (2 min via ffprobe)
- **New dependencies:** `boto3`, `ffmpeg-python`
- **Infrastructure:** MinIO added to `docker-compose.yml`, `.env.example` updated

### Frontend

- **Developer clips page** at `/developer/clips` with clip list, expand-to-play, and soft-delete
- **VideoUploader component** with drag-and-drop, client-side validation, preview, progress bar
- **useVideoUpload hook** managing the upload state machine (`idle -> validating -> uploading -> success/error`)
- **API client** (`videosApi.ts`) with XHR-based upload for real progress tracking

### Not implemented (per CAP-23 acceptance criteria)

- No real auth (uses `X-Developer-Id` header / localStorage instead of JWT)
- No caption or game status (Alpha/Beta/Released) during upload
- No moderation queue (clips go straight to `active` instead of `Pending Approval`)
- No admin moderation panel
- Presigned upload flow schemas exist but endpoints are not wired up
- No aspect ratio handling for vertical scroll UI

---

## Review Findings

Three parallel review agents were run: **Code Reuse**, **Code Quality**, and **Efficiency**.

### Bugs

| # | Severity | File | Description |
|---|----------|------|-------------|
| 1 | **High** | `VideoUploader.tsx:100-102` | `onSuccess` callback called during render body — fires on every re-render while in success state, not just once. Should be in a `useEffect`. |
| 2 | **Medium** | `useVideoUpload.ts:195-224` | `checkVideoDuration` sets a 5s `setTimeout` that is never cleared when `onloadedmetadata` or `onerror` fires first. Causes stale cleanup calls on already-removed video elements. |

### Security

| # | Severity | File | Description |
|---|----------|------|-------------|
| 3 | **High** | `main.py:96-104` | `/health/env` endpoint returns `AWS_ACCESS_KEY_ID` in response body with no authentication. Leaks credentials to any caller. |

### Dead Code

| # | Severity | File | Description |
|---|----------|------|-------------|
| 4 | Low | `s3.py:115-116` | `refresh_playback_url()` is a one-line alias of `generate_playback_url()`, never called anywhere. |
| 5 | Low | `schemas/video_clip.py:13-84` | `VideoClipCreate`, `PresignedUploadResponse`, `VideoClipConfirm` are defined but never imported or used. Describe a two-step presigned upload flow that doesn't exist. |
| 6 | Low | `test_s3_connection.py`, `test_upload_debug.py` | Ad-hoc debug scripts (not part of a test framework) committed to repo root. Reference private functions like `s3_service._get_client()`. |

### Duplication

| # | Severity | File(s) | Description |
|---|----------|---------|-------------|
| 7 | Medium | `main.py:67-72` vs `db/deps.py:3-8` | `get_db()` defined identically in both files. All routers import from `db.deps`; the `main.py` copy is redundant. |
| 8 | Medium | `videos.py:291-299, 329-336, 374-381` | "Fetch clip by owner + 404" query pattern repeated 3 times in `get_clip`, `soft_delete_clip`, `hard_delete_clip`. Should be a shared helper. |
| 9 | Low | `s3.py:60, 88, 101` | `if not S3_BUCKET_NAME: raise RuntimeError(...)` guard duplicated in every function. Should be consolidated into `_get_client()`. |
| 10 | Low | `useVideoUpload.ts:119-127, 164-172` | `clearFile()` and `reset()` are near-identical — both call `revokePreview()` and reset all state. One should delegate to the other. |
| 11 | Low | `s3.py:16` | Redundant `load_dotenv()` call — already called at top of `main.py` before any imports. |
| 12 | Medium | `videosApi.ts:17`, `create/page.tsx:7`, `[username]/page.tsx:7` | API base URL defined 3 times with different names (`API_BASE` vs `API_URL`) and different operators (`??` vs `||`). Should be a shared constant. |
| 13 | Low | `videosApi.ts:131, 147, 162` | Error-extraction pattern (`body?.detail ?? fallback`) repeated 3-4 times. Should be a helper function. |

### Code Quality

| # | Severity | File(s) | Description |
|---|----------|---------|-------------|
| 14 | **High** | `video_clip.py:49` + `videos.py` (6 locations) | Clip status uses raw string literals (`"uploading"`, `"active"`, `"deleted"`) with no enum or constants. A typo would silently pass. |
| 15 | Medium | `videosApi.ts:29` | Frontend `VideoClip.status` typed as bare `string` instead of `"active" \| "deleted" \| "uploading"`. |
| 16 | Low | `schemas/video_clip.py:46` | Uses `model_config = {"from_attributes": True}` while every other schema in the codebase uses the `class Config` pattern. |
| 17 | Medium | `videos.py:45`, `users.py:36`, `main.py:27` | `role_id=2` (Developer) hardcoded in 3 places. Only `videos.py` defines a named constant; the others use bare literals. Should be a shared constant. |
| 18 | Low | `video_validation.py:31` | MIME type allowlist is inline string literals. Should be a module-level constant. |
| 19 | Medium | `video_validation.py:32-87` | Service-layer module directly raises `fastapi.HTTPException`, coupling it to the web framework. Should raise domain exceptions. |
| 20 | Low | `clips/page.tsx, VideoUploader.tsx` | 12 hand-rolled inline SVG icon components across 2 files. Should be consolidated into a shared icons module. |

### Efficiency

| # | Severity | File(s) | Description |
|---|----------|---------|-------------|
| 21 | **High** | `video_validation.py:49` + `videos.py:200` | Entire file (up to 50 MB) read into memory, then copied into `BytesIO` for S3 upload. Peak memory ~150 MB per concurrent upload. Should stream to S3. |
| 22 | Medium | `video_validation.py:92-96` | Full file written to disk again as a temp file for `ffprobe`, doubling disk I/O per upload. |
| 23 | Medium | `s3.py:36-51` | `_get_client()` creates a new boto3 client on every call (service model loading, credential resolution). Called twice per upload. Should be a cached singleton. |
| 24 | Medium | `videos.py:254-264` | `list_clips` has no pagination — loads all rows via `.all()`. `VideoClipListResponse.total` field suggests pagination was intended but never wired. |
| 25 | Low | `videos.py:204, 217` + `video_clip.py:40` | Presigned URL stored in DB expires after 1 hour. List endpoint returns stale URLs. URL should be generated on-the-fly. |
| 26 | Low | `video_validation.py:49-67` | Size check happens after `await file.read()` has already consumed the entire upload into RAM. A 500 MB file is fully buffered before being rejected. |

---

## Fixes Applied

### Bugs fixed
1. **`VideoUploader.tsx`** — Moved `onSuccess` call from render body into a `useEffect` that fires once on transition to success.
2. **`useVideoUpload.ts`** — Added `clearTimeout` and a `settled` guard to `checkVideoDuration` to prevent double-resolve and stale cleanup.

### Security fixed
3. **`main.py`** — Removed `/health/env` endpoint that leaked `AWS_ACCESS_KEY_ID`.

### Dead code removed
4. **`s3.py`** — Removed unused `refresh_playback_url()` alias.
5. **`schemas/video_clip.py`** — Removed `VideoClipCreate`, `PresignedUploadResponse`, `VideoClipConfirm` (unused schemas).
6. **`s3.py`** — Removed redundant `load_dotenv()` call.

### Deduplication
7. **`main.py`** — Removed duplicate `get_db()` definition; now imports from `db.deps`.
8. **`videos.py`** — Extracted `_get_owned_clip()` helper replacing 3 near-identical query blocks.
9. **`s3.py`** — Consolidated `S3_BUCKET_NAME` emptiness guard into `_get_client()`.
10. **`useVideoUpload.ts`** — `reset()` now delegates to `clearFile()`.

### Efficiency
11. **`s3.py`** — `_get_client()` now caches the boto3 client as a module-level singleton.

### Consistency
12. **`schemas/video_clip.py`** — Changed to `class Config` pattern to match codebase convention.
13. **`models/video_clip.py` + `videos.py`** — Replaced all bare status string literals with named constants (`CLIP_STATUS_UPLOADING`, `CLIP_STATUS_ACTIVE`, `CLIP_STATUS_DELETED`).

### Not fixed (larger refactors, noted for future sprints)

- **Memory:** Entire file buffered in memory during upload (~150 MB peak per request) — requires streaming architecture
- **Stale URLs:** `playback_url` stored in DB expires (presigned URL TTL) — architectural decision needed
- **Inline SVG icons** duplicated across files — needs a shared icons module
- **API base URL** duplicated across 3 frontend files — needs shared config
- **`video_validation.py`** raises `HTTPException` directly — couples service layer to FastAPI
- **No pagination** on `list_clips` endpoint — unbounded query
- **`role_id=2`** hardcoded in 3 files — needs a shared constant module
