# Deploying the API

The FastAPI backend runs as a Docker container (it needs `ffprobe` and
`psycopg2`, and takes 50 MB uploads, so it can't run on Cloudflare Workers).
It talks to the shared **Neon** database and the **Cloudflare R2** bucket.

| Host | Role | Free? | Notes |
|---|---|---|---|
| Railway | Primary | 30-day trial with a one-time $5 credit, then $1/month free credit or $5/month Hobby | Always on; deploys from `backend/railway.json` |
| Render | Fallback | Free web service, 512 MB RAM | Sleeps after 15 min idle and takes up to ~1 min to wake. Open `/health` about 5 min before a demo |
| **Azure Container Apps** | **Live** | Monthly free grant + Azure for Students US$100 credit | Scales to zero; ~10-30 s cold start. Deploys from `main` via GitHub Actions |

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
| `S3_PRESIGNED_URL_EXPIRY` | Optional. Seconds a playback link stays valid. Default `3600`. The API signs a fresh link on every response |
| `CORS_ORIGINS` | Hosted frontend origin(s), comma-separated, no trailing slash, e.g. `https://ludera.<subdomain>.workers.dev` |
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

This is the live setup. Azure for Students gives US$100 of credit for 12 months
with no card, and Container Apps has a monthly free grant (180,000 vCPU-seconds,
360,000 GiB-seconds, 2 million requests). The registry (ACR Basic, ~$5/month)
comes out of the credit.

| | |
|---|---|
| Resource group | `ludera-rg` |
| Region | `northcentralus` (closest allowed region to Neon `us-east-1`) |
| Environment | `ludera-api-env` (an *express* environment) |
| App | `ludera-api` |
| Registry | `caa27c1d0f9eacr.azurecr.io` |

Three things student subscriptions block, and how this setup gets around them:

- **Regions.** Only some regions are allowed. List them with
  `az policy assignment list --query "[].parameters.listOfAllowedLocations.value" -o tsv`.
- **ACR Tasks** (`az containerapp up --source`, `az acr build`). Build the image
  locally or in GitHub Actions and push it instead.
- **Managed identities** on express environments. `az containerapp up` adds one
  and fails, so use `az containerapp create` with the registry's admin
  username and password.

### Steps

Run from the repo root. Secrets come from a local env file that git ignores
(here `backend/.venv/backend.env`), so they never go in shell history or git.

```bash
az extension add --name containerapp --upgrade
for p in Microsoft.App Microsoft.OperationalInsights Microsoft.ContainerRegistry; do
  az provider register -n $p --wait
done
az group create -n ludera-rg -l northcentralus

# Creates the environment, log workspace and registry. Its own build step fails
# on student subscriptions (ACR Tasks); that's expected.
az containerapp up -n ludera-api -g ludera-rg -l northcentralus \
  --source backend --ingress external --target-port 8000

# Build on your machine (amd64: Azure runs x86) and push.
ACR=caa27c1d0f9eacr
TAG=$(git rev-parse --short HEAD)
az acr update -n $ACR --admin-enabled true
az acr login -n $ACR
docker buildx build --platform linux/amd64 -t $ACR.azurecr.io/ludera-api:$TAG --push backend

# Create the app with registry username/password (not a managed identity).
ACR_USER=$(az acr credential show -n $ACR --query username -o tsv)
ACR_PASS=$(az acr credential show -n $ACR --query "passwords[0].value" -o tsv)
az containerapp create -n ludera-api -g ludera-rg \
  --environment ludera-api-env \
  --image $ACR.azurecr.io/ludera-api:$TAG \
  --registry-server $ACR.azurecr.io \
  --registry-username "$ACR_USER" --registry-password "$ACR_PASS" \
  --ingress external --target-port 8000

# Secrets and settings.
set -a; . backend/.venv/backend.env; set +a
az containerapp secret set -n ludera-api -g ludera-rg --secrets \
  db-url="$DATABASE_URL" jwt-secret="$JWT_SECRET_KEY" \
  r2-key-id="$AWS_ACCESS_KEY_ID" r2-secret="$AWS_SECRET_ACCESS_KEY"
az containerapp update -n ludera-api -g ludera-rg \
  --min-replicas 0 --max-replicas 1 --cpu 0.5 --memory 1.0Gi \
  --set-env-vars \
    DATABASE_URL=secretref:db-url JWT_SECRET_KEY=secretref:jwt-secret \
    AWS_ACCESS_KEY_ID=secretref:r2-key-id AWS_SECRET_ACCESS_KEY=secretref:r2-secret \
    AWS_ENDPOINT_URL="$AWS_ENDPOINT_URL" AWS_REGION=auto \
    S3_BUCKET_NAME="$S3_BUCKET_NAME" S3_PRESIGNED_URL_EXPIRY=604800

# Check.
URL=$(az containerapp show -n ludera-api -g ludera-rg --query properties.configuration.ingress.fqdn -o tsv)
curl "https://$URL/health/db"     # {"db_status":"connected",...}
```

If it doesn't connect: `az containerapp logs show -n ludera-api -g ludera-rg --tail 50`.

- **Cold starts:** the app scales to zero when idle, so the first request takes
  ~10-30 s. Open `/health` before a demo, or set `--min-replicas 1` for the day.
- **Spend:** set a budget alert in **Cost Management**. Remaining credit is at
  microsoftazuresponsorships.com.
- **Changing a setting:** `az containerapp update --set-env-vars NAME=value`
  (or `secret set` for a secret). It creates a new revision automatically.

### Continuous deployment

`.github/workflows/deploy-api.yaml` runs on every push to `main` that touches
`backend/`, and can be run by hand from the Actions tab (main only). It runs
the backend tests, builds the image on GitHub's runner, pushes it to the
registry, points the app at it, and fails unless `/health/db` reports
`connected`. Images are tagged with the commit SHA.

GitHub signs in to Azure with OIDC, so no Azure password is stored in GitHub.
It signs in as a **user-assigned managed identity** in `ludera-rg`. Student
accounts can't register directory apps (`az ad app create` fails with
"Insufficient privileges"), but a managed identity is an ordinary Azure
resource. It isn't attached to the container app, so the express environment's
identity restriction doesn't apply. One-time setup (needs Owner on the
subscription and admin on the repo):

```bash
SUB=$(az account show --query id -o tsv)
TENANT=$(az account show --query tenantId -o tsv)
az identity create -n ludera-github-deploy -g ludera-rg -l northcentralus
CLIENT_ID=$(az identity show -n ludera-github-deploy -g ludera-rg --query clientId -o tsv)
PRINCIPAL_ID=$(az identity show -n ludera-github-deploy -g ludera-rg --query principalId -o tsv)

# Contributor on ludera-rg only: enough to push images and update the app.
# Passing the object id skips a directory lookup that student accounts can't do.
az role assignment create --assignee-object-id "$PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal --role Contributor \
  --scope /subscriptions/$SUB/resourceGroups/ludera-rg

# Trust GitHub tokens from this repo's "production" environment, nothing else.
az identity federated-credential create -n github-production \
  --identity-name ludera-github-deploy -g ludera-rg \
  --issuer https://token.actions.githubusercontent.com \
  --subject 'repo:BSD-Capstone-Project-2026@235156146/Ludera@1132988169:environment:production' \
  --audiences api://AzureADTokenExchange

REPO=BSD-Capstone-Project-2026/Ludera
gh api -X PUT repos/$REPO/environments/production
gh secret set AZURE_CLIENT_ID       --repo $REPO --env production --body "$CLIENT_ID"
gh secret set AZURE_TENANT_ID       --repo $REPO --env production --body "$TENANT"
gh secret set AZURE_SUBSCRIPTION_ID --repo $REPO --env production --body "$SUB"
```

The `subject` must match what GitHub sends exactly. This org uses the
immutable form (`owner@id/repo@id`), so renaming the repo doesn't break it. If
sign-in fails with `AADSTS700213`, the error message prints the subject GitHub
presented; update the credential to that string with
`az identity federated-credential update` (same flags).

To deploy by hand without CI:

```bash
TAG=$(git rev-parse --short HEAD)
docker buildx build --platform linux/amd64 -t caa27c1d0f9eacr.azurecr.io/ludera-api:$TAG --push backend
az containerapp update -n ludera-api -g ludera-rg --image caa27c1d0f9eacr.azurecr.io/ludera-api:$TAG
```

Roll back by pointing the app at an older tag, or from **Revisions** in the portal.

## Deploying the web frontend (Cloudflare Workers)

The Next.js frontend runs on Cloudflare Workers through the OpenNext adapter
(`frontend/open-next.config.ts`, `frontend/wrangler.jsonc`, worker name
`ludera`). Wrangler needs Node 22.12 or newer.

**First deploy (CLI), from `frontend/`:**

```bash
pnpm exec wrangler login   # one time, opens the browser
NEXT_PUBLIC_API_URL=https://<api-domain> pnpm run deploy:cf
```

The site lands at `https://ludera.<subdomain>.workers.dev`.

**Alternative: Git integration.** In the Cloudflare dashboard, open the
Worker → **Settings** → **Build** and connect the GitHub repo:

- Root directory: `frontend`
- Build command: `pnpm opennextjs-cloudflare build`
- Deploy command: `pnpm opennextjs-cloudflare deploy`
- Build variable: `NEXT_PUBLIC_API_URL=https://<api-domain>` (set it in the
  dashboard, never in git)

**CORS:** add `https://ludera.<subdomain>.workers.dev` to the API's
`CORS_ORIGINS`, or sign-in and the feed fail in the browser.

**Redeploy:** rerun `pnpm run deploy:cf`, or push to the connected branch if
Git integration is on. `NEXT_PUBLIC_API_URL` is baked in at build time, so
changing it needs a rebuild.

**Local check:** `NEXT_PUBLIC_API_URL=http://localhost:8000 pnpm run preview:cf`
builds the Worker and serves it locally in `workerd`.

**Smoke test:** homepage loads, feed loads, a game page opens, sign-up works,
login works, a clip plays.

## Point the clients at it

- **Web frontend:** set `NEXT_PUBLIC_API_URL=https://<api-domain>` in the
  frontend host and rebuild. Add the frontend's origin to `CORS_ORIGINS`.
- **Desktop app:** `NEXT_PUBLIC_API_URL` is baked in at build time, e.g.
  `NEXT_PUBLIC_API_URL=https://<api-domain> pnpm run dist:mac`
  (see [desktop-packaging.md](desktop-packaging.md)).

## Updating

- **Azure (live):** merge to `main`. The **Deploy API** workflow ships any
  change under `backend/`. Watch it in the Actions tab; a red run means the
  new revision failed its health check.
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

- Playback links are presigned R2 URLs, signed from `s3_key` on every
  response, and valid for `S3_PRESIGNED_URL_EXPIRY` seconds (default 1 hour).
  A page left open longer than that shows broken videos until it refetches. The
  stored `video_clips.playback_url` column is legacy and is never served.
- Uploads are read into memory (up to 50 MB each). This is fine on 512 MB for
  a demo, but don't run many uploads at once on the free plans.
- The container filesystem is temporary. Everything lasting lives in Neon or R2.
