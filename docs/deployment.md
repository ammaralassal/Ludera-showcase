# Deploying the API

The FastAPI backend runs as a Docker container (it needs `ffprobe` and
`psycopg2`, and takes 50 MB uploads, so it can't run on Cloudflare Workers).
It talks to the shared **Neon** database and the **Cloudflare R2** bucket.

| Host | Role | Free? | Notes |
|---|---|---|---|
| Railway | Primary | 30-day trial with a one-time $5 credit, then $1/month free credit or $5/month Hobby | Always on; deploys from `backend/railway.json` |
| Render | Fallback | Free web service, 512 MB RAM | Sleeps after 15 min idle and takes up to ~1 min to wake. Open `/health` about 5 min before a demo |
| Azure Container Apps | Alternative | Monthly free grant + Azure for Students US$100 credit | Scales to zero; ~10-30 s cold start. CLI deploy below |

Everything the container needs is in [`backend/Dockerfile`](../backend/Dockerfile).
Build and run it locally the same way a host does:

```bash
cd backend
docker build -t ludera-api .
docker run --rm --env-file .env -p 8000:8000 ludera-api
curl localhost:8000/health/db   # {"db_status":"connected",...}
```

(`--env-file` passes values verbatim, so strip quotes from `.env` and point
`DATABASE_URL` at Neon or `host.docker.internal`, not `localhost`.)

## Environment variables

Set these in the host's dashboard, never in git.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon connection string, ending in `?sslmode=require` |
| `JWT_SECRET_KEY` | Long random string: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | R2 API token (Object Read & Write, scoped to the bucket) |
| `AWS_ENDPOINT_URL` | `https://<account-id>.r2.cloudflarestorage.com` |
| `AWS_REGION` | `auto` |
| `S3_BUCKET_NAME` | The R2 bucket name |
| `S3_PRESIGNED_URL_EXPIRY` | `604800` (7 days, the maximum) until CAP-64 lands |
| `CORS_ORIGINS` | Hosted frontend origin(s), comma-separated, no trailing slash, e.g. `https://ludera.pages.dev` |
| `JEV_API_KEY` | Optional. Blank uses the rules ranker |

`PORT` is injected by the host; don't set it. `localhost` and `127.0.0.1` on any
port are always allowed by CORS, which covers the desktop app (its bundled
Next server runs on `http://127.0.0.1:<random port>`).

On startup the API creates missing tables, runs `db/migrations.py`, and seeds
roles and demo data. All of it is idempotent, so pointing a new deploy at the
shared Neon database is safe.

## First deploy: Railway

1. railway.com → **New Project** → **Deploy from GitHub repo** → pick this repo.
2. Service **Settings** → **Root Directory**: `backend`. Railway picks up
   `railway.json` and builds the Dockerfile.
3. **Variables** → add everything in the table above (the **Raw Editor**
   accepts a pasted `.env` block).
4. **Settings** → **Networking** → **Generate Domain**. That is the public
   HTTPS URL.
5. Check `https://<domain>/health/db` returns `"db_status":"connected"`.
   Railway also uses that path as its health check, so a deploy that can't
   reach Neon won't go live.

## First deploy: Render (fallback)

1. render.com → **New** → **Blueprint** → pick this repo. It reads
   `render.yaml` (Docker, free plan, root `backend`).
2. Fill in the variables it asks for (the `sync: false` ones). It generates
   `JWT_SECRET_KEY` itself.
3. Wait for the build, then open `https://<service>.onrender.com/health/db`.

Before a demo, open `/health` about 5 minutes early so the service is awake.

## First deploy: Azure Container Apps (student credit)

Azure for Students gives US$100 of credit for 12 months with no card. Container
Apps on the Consumption plan also has a monthly free grant (180,000 vCPU-seconds,
360,000 GiB-seconds and 2 million requests), so a demo-sized API mostly runs
inside it. `--source` builds the image in an Azure Container Registry (Basic, about
$5/month), and that comes out of the credit.

```bash
az login
az extension add --name containerapp --upgrade
az provider register -n Microsoft.App --wait
az provider register -n Microsoft.OperationalInsights --wait
az group create -n ludera-rg -l eastus

# Builds backend/Dockerfile in Azure and creates the app with a public HTTPS URL.
# The first revision fails to start because it has no env vars yet; the next steps fix that.
az containerapp up -n ludera-api -g ludera-rg -l eastus \
  --source backend --ingress external --target-port 8000

# Secrets live in Azure, never in git.
az containerapp secret set -n ludera-api -g ludera-rg --secrets \
  db-url='<neon url>' jwt-secret='<random>' \
  r2-key-id='<r2 key id>' r2-secret='<r2 secret>'

az containerapp update -n ludera-api -g ludera-rg \
  --min-replicas 0 --max-replicas 1 --cpu 0.5 --memory 1.0Gi \
  --set-env-vars \
    DATABASE_URL=secretref:db-url \
    JWT_SECRET_KEY=secretref:jwt-secret \
    AWS_ACCESS_KEY_ID=secretref:r2-key-id \
    AWS_SECRET_ACCESS_KEY=secretref:r2-secret \
    AWS_ENDPOINT_URL=https://<account-id>.r2.cloudflarestorage.com \
    AWS_REGION=auto S3_BUCKET_NAME=<bucket> \
    S3_PRESIGNED_URL_EXPIRY=604800 CORS_ORIGINS=https://<frontend>

az containerapp show -n ludera-api -g ludera-rg \
  --query properties.configuration.ingress.fqdn -o tsv   # the public URL
```

- **Region:** student subscriptions only allow some regions. If a command fails
  with `RequestDisallowedByAzure`, use another region (e.g. `eastus2`, `westus2`).
- **Cold starts:** with `--min-replicas 0` the app scales to zero when idle and
  the first request takes ~10-30 s. Open `/health` before a demo, or set
  `--min-replicas 1` for the demo day, which costs more but stays well within the credit.
- **Updating:** rerun the same `az containerapp up ... --source backend`
  command. It rebuilds the image and makes a new revision; env vars and secrets
  carry over. Roll back from **Revisions** in the portal.
- **Spend:** set a budget alert in **Cost Management** and check the remaining
  credit at microsoftazuresponsorships.com.
- **Upload size:** Azure doesn't document a request-size cap for Container Apps.
  Upload a ~45 MB clip once after the first deploy to confirm 50 MB works.

## Point the clients at it

- **Web frontend:** set `NEXT_PUBLIC_API_URL=https://<api-domain>` in the
  frontend host and rebuild. Add the frontend's origin to `CORS_ORIGINS`.
- **Desktop app:** `NEXT_PUBLIC_API_URL` is baked in at build time, e.g.
  `NEXT_PUBLIC_API_URL=https://<api-domain> pnpm run dist:mac`
  (see [desktop-packaging.md](desktop-packaging.md)).

## Updating

- **Railway:** pushes to the connected branch (default `main`) deploy
  automatically. To redeploy by hand: service → **Deployments** → **Redeploy**.
- **Render:** `autoDeploy` is off in `render.yaml`, so deploys only happen
  when you choose. Use **Manual Deploy** → **Deploy latest commit**.
- **Changing a variable:** edit it in the dashboard. Both hosts restart the
  service with the new value.
- **Rolling back:** Railway → Deployments → older deploy → **Rollback**.
  Render → **Events** → **Rollback**.

## Smoke test after a deploy

1. `GET /health/db` returns `connected`.
2. Sign in from the hosted frontend (exercises CORS + JWT).
3. Upload a short MP4 as a developer; it should appear in the feed and play.
   Check `ffprobe` worked: a clip over `MAX_CLIP_DURATION_SECONDS` is rejected.

## Known limits

- Playback links are presigned R2 URLs, and SigV4 caps them at 7 days. A feed
  response older than that shows broken videos until it is refetched. CAP-64
  (durable clip links) removes this.
- Uploads are read into memory (up to 50 MB each). This is fine on 512 MB for
  a demo, but don't run many uploads at once on the free plans.
- The container filesystem is temporary. Everything lasting lives in Neon or R2.
