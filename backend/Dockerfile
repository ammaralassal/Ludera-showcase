# Ludera API container (CAP: hosted API).
# Build from backend/:  docker build -t ludera-api .
# Run:                  docker run --env-file .env -p 8000:8000 ludera-api
FROM python:3.12-slim

# ffprobe (from ffmpeg) is what services/video_validation.py uses to check clip
# length. A single static binary keeps the image far smaller than apt's ffmpeg.
COPY --from=mwader/static-ffmpeg:7.1 /ffprobe /usr/local/bin/ffprobe

# uv installs exactly what uv.lock pins.
COPY --from=ghcr.io/astral-sh/uv:0.5.11 /uv /usr/local/bin/uv

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

# Dependencies first so code changes don't reinstall them.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY . .

# Run as a non-root user. The code stays root-owned and read-only; clip
# probing writes to /tmp only.
RUN useradd --create-home --uid 1000 app
USER app

# Railway, Render, Koyeb and Fly all inject PORT. 8000 is the local default.
ENV PORT=8000
EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
