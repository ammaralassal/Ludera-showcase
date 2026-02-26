from __future__ import annotations

import logging
import os
import subprocess
import json
import tempfile
from typing import Optional

from fastapi import HTTPException, UploadFile, status

logger = logging.getLogger(__name__)

MAX_FILE_SIZE_BYTES: int = int(os.getenv("MAX_CLIP_SIZE_BYTES", str(50 * 1024 * 1024)))

MAX_DURATION_SECONDS: int = int(os.getenv("MAX_CLIP_DURATION_SECONDS", "120"))

_MP4_BOX_TYPES = {b"ftyp", b"mdat", b"moov", b"pnot", b"wide", b"free"}


def _is_mp4_magic(header: bytes) -> bool:
    if len(header) < 8:
        return False
    box_type = header[4:8]
    return box_type in _MP4_BOX_TYPES



async def validate_clip(file: UploadFile) -> tuple[bytes, Optional[int]]:
    declared_type = (file.content_type or "").lower()
    if declared_type not in ("video/mp4", "application/mp4"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Unsupported file type '{declared_type}'. "
                "Only MP4 video files are accepted (Content-Type: video/mp4)."
            ),
        )

    filename = file.filename or ""
    if not filename.lower().endswith(".mp4"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"File '{filename}' does not have an .mp4 extension. "
                "Please upload an MP4 file."
            ),
        )
    raw: bytes = await file.read()
    file_size = len(raw)

    if file_size == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The uploaded file is empty.",
        )

    if file_size > MAX_FILE_SIZE_BYTES:
        limit_mb = MAX_FILE_SIZE_BYTES / (1024 * 1024)
        actual_mb = file_size / (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                f"File size {actual_mb:.1f} MB exceeds the maximum allowed "
                f"size of {limit_mb:.0f} MB."
            ),
        )
    if not _is_mp4_magic(raw):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "The uploaded file does not appear to be a valid MP4 container. "
                "Please ensure the file is not corrupted or renamed."
            ),
        )
    duration = _probe_duration(raw)

    if duration is not None and duration > MAX_DURATION_SECONDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Clip duration {duration}s exceeds the maximum allowed "
                f"duration of {MAX_DURATION_SECONDS}s "
                f"({MAX_DURATION_SECONDS // 60}m {MAX_DURATION_SECONDS % 60}s). "
                "Please upload a shorter gameplay clip."
            ),
        )

    return raw, duration


def _probe_duration(raw: bytes) -> Optional[int]:
    try:
        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
            tmp.write(raw)
            tmp_path = tmp.name

        result = subprocess.run(
            [
                "ffprobe",
                "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                tmp_path,
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )

        if result.returncode != 0:
            logger.warning("ffprobe returned non-zero exit code: %s", result.stderr)
            return None

        data = json.loads(result.stdout)
        duration_str = data.get("format", {}).get("duration")
        if duration_str is None:
            return None

        return int(float(duration_str))

    except (FileNotFoundError, PermissionError):
        logger.info("ffprobe not found on PATH; duration check skipped.")
        return None
    except subprocess.TimeoutExpired:
        logger.warning("ffprobe timed out while probing clip duration.")
        return None
    except (json.JSONDecodeError, KeyError, ValueError) as exc:
        logger.warning("Failed to parse ffprobe output: %s", exc)
        return None
    finally:
        try:
            os.unlink(tmp_path)
        except Exception:
            pass
