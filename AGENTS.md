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
Automated tests run on every pull request to `main` via GitHub Actions (`.github/workflows/tests.yaml`), and failing tests must be fixed before merging.

- Backend: `cd backend && uv run pytest`. Requires Docker running and a one-time `docker exec capstone-db createdb -U capstone capstone_test`. Tests live in `backend/tests/test_*.py` and use a throwaway `capstone_test` database, never the dev database or Neon. Use the helpers in `backend/tests/conftest.py` (`make_user`, `make_game`, `make_clip`, `auth_headers`) instead of creating data by hand.
- Frontend: `cd frontend && pnpm test`. Tests live next to the feature as `*.test.ts(x)`; fake API calls with `vi.mock` or `vi.stubGlobal("fetch", ...)` rather than calling a real backend.
- Manual S3/MinIO debug scripts are in `backend/scripts/` (for example `uv run python -m scripts.debug_upload`). They are not tests.

Before opening a PR, run both test suites and `pnpm run lint`, and add or update tests for the behavior you changed.

## Commit & Pull Request Guidelines
Recent history favors short, imperative commits with prefixes like `feat:` and `chore:`. Follow that format when practical, for example `feat: add homepage follow state`. Keep commits focused. PRs should include a clear summary, linked issue or sprint item, setup or schema changes, and screenshots or recordings for frontend changes. Call out new env vars, ports, or seed data requirements explicitly.

## Configuration Tips
Copy `backend/.env.example` to `backend/.env` before running the API. Default local services expect PostgreSQL on `5432`, pgAdmin on `5050`, and MinIO on `9000` and `9001`.
