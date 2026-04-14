# Repository Guidelines

## Project Structure & Module Organization
This repo is split into `backend/` and `frontend/`. The FastAPI API lives in `backend/`, with routes in `backend/routers/`, SQLAlchemy models in `backend/models/`, schemas in `backend/schemas/`, DB setup in `backend/db/`, and storage/video helpers in `backend/services/`. The Next.js app lives in `frontend/app/`, shared UI in `frontend/components/` and `frontend/app/components/`, client helpers in `frontend/lib/`, and Electron entry files in `frontend/electron/`. Local infrastructure is defined in `docker-compose.yml`. Sprint notes live in `SPRINT_2/`.

## Build, Test, and Development Commands
Start local services from the repo root with `docker compose up -d`.

- `cd backend && uv sync`: install Python dependencies.
- `cd backend && uv run uvicorn main:app --reload`: run the API on `localhost:8000`.
- `cd backend && uv run python setup_minio.py`: create the local MinIO bucket.
- `cd frontend && pnpm install`: install frontend dependencies.
- `cd frontend && pnpm run dev`: run Next.js on `localhost:3000`.
- `cd frontend && pnpm run dev:electron`: run Next.js and Electron together.
- `cd frontend && pnpm run build`: production build.
- `cd frontend && pnpm run lint`: run Next.js ESLint checks.

## Coding Style & Naming Conventions
Use 4-space indentation in Python and 2-space indentation in TypeScript, TSX, JS, and CSS. Follow existing FastAPI and React patterns rather than introducing new structure. Use `PascalCase` for React components (`VideoUploader.tsx`), `camelCase` for hooks and helper modules (`useVideoUpload.ts`, `homepageApi.ts`), and lowercase route folders in `frontend/app/`. Prefer absolute imports through `@/*` in the frontend.

## Testing Guidelines
There is no formal automated test suite yet. Current backend checks are manual scripts such as `backend/test_s3_connection.py` and `backend/test_upload_debug.py`, plus health checks like `GET /health/db`. Before opening a PR, run `pnpm run lint`, start both apps locally, and verify the affected flows manually. If you add tests, keep backend files as `test_*.py` and frontend tests as `*.test.ts(x)` near the feature.

## Commit & Pull Request Guidelines
Recent history favors short, imperative commits with prefixes like `feat:` and `chore:`. Follow that format when practical, for example `feat: add homepage follow state`. Keep commits focused. PRs should include a clear summary, linked issue or sprint item, setup or schema changes, and screenshots or recordings for frontend changes. Call out new env vars, ports, or seed data requirements explicitly.

## Configuration Tips
Copy `backend/.env.example` to `backend/.env` before running the API. Default local services expect PostgreSQL on `5432`, pgAdmin on `5050`, and MinIO on `9000` and `9001`.
