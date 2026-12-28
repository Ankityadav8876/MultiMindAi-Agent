# Deploy CortexAI

## GitHub Actions

The [workflow](.github/workflows/cortex.yml) tests pushes and pull requests to main without production credentials. Only a successful main push or a manual run on main can publish production. The CI suite uses disposable MongoDB, synthetic sessions and mock payments. Live provider checks remain opt-in locally.

1. In Render use a Git-backed service linked to this repository on main. For Node use root `backend`, build `npm run build`, start `npm start` and Node 22.22 or newer. The supplied render.yaml can create this service. Keep the 14 application variables and Atlas access described below. Set Auto-Deploy to Off. An Existing Image service cannot deploy a Git commit by ref.
2. Use a Vercel project for the static upload with root `./`, preset Other and no custom build or install command. Disable separate Git deployments to avoid bypassing CI. Keep the project's production hostname authorized in Firebase.
3. In GitHub open Settings → Secrets and variables → Actions. Add these repository secrets. Keep the backend credentials in Render only.

| Name | Source |
|---|---|
| RENDER_DEPLOY_HOOK_URL | Full private deploy hook from the Render service settings |
| RENDER_SERVICE_URL | Actual HTTPS onrender.com origin without /health |
| VERCEL_TOKEN | Vercel access token scoped to the project owner or team |
| VERCEL_ORG_ID | Vercel team ID or the linked project's orgId |
| VERCEL_PROJECT_ID | Vercel project settings, Project ID |
| VITE_FIREBASE_API_KEY | Public frontend Firebase key |
| VITE_RAZORPAY_KEY_ID | Public key ID matching Render |

4. In Actions → CortexAI CI and deployment select Run workflow on main after saving the secrets. A missing setting produces a deployment-skipped warning. Check the summary for an actual deployment. The workflow waits up to 20 minutes for /health to return the tested commit in X-Cortex-Commit before publishing the static site. Follow the production checks below.

## Alternative manual deployment from a Windows folder

This workflow uses a private Docker Hub image for Render and a static build for Vercel. Neither deployment needs a GitHub connection. Skip the Render Blueprint, Git imports and root vercel.json.

## 1. Prepare the local machine

Use Docker Desktop in Linux container mode and PowerShell. This machine has Node 22.15. The frontend commands below run Node 24.24 through npx without replacing the system version. Run these commands in the project root.

```powershell
Set-Location 'D:\Cortex Ai\Cortex-Agent-Ai'
node -v
docker version
```

To run locally after a reboot, use `npx.cmd --yes --package=node@24.24.0 -c "node run-local.mjs"` from the root. Open http://localhost:5187 and check http://127.0.0.1:10000/health. Stop the launcher with Ctrl+C before reinstalling packages. On a new machine install dependencies with `npm.cmd run build --prefix backend` and `npx.cmd --yes --package=node@24.24.0 -c "npm.cmd ci --prefix frontend"`. The launcher reads the existing service .env files and Firebase serviceAccountKey.json. It connects to the configured databases.

## 2. Publish the backend image

Create a **private** repository named cortex-backend in Docker Hub. Keep backend/.dockerignore in place. Build with backend as the context. Replace YOUR_USERNAME below.

```powershell
docker login
$image = 'YOUR_USERNAME/cortex-backend:v1'
docker build --platform linux/amd64 -t $image ./backend
docker run --rm --memory 512m $image npm test
docker push $image
```

Proceed only if each command succeeds. This uploads the image to Docker Hub.

## 3. Configure Render

1. In [Render](https://dashboard.render.com/) select **New > Web Service > Existing Image**.
2. Use docker.io/YOUR_USERNAME/cortex-backend:v1 with your Docker Hub username and a read-only registry token.
3. Choose a unique name, a region near MongoDB and Free if available. Leave Docker command empty. Set health check path to /health.
4. Enter the following environment variables in Render. Do not upload entire .env files.

| Render key | Value or source |
|---|---|
| NODE_ENV | production |
| AUTH_MONGODB_URI | MONGODB_URI in backend/services/auth/.env |
| CHAT_MONGODB_URI | MONGODB_URI in backend/services/chat/.env |
| AGENT_MONGODB_URI | MONGODB_URI in backend/services/agent/.env |
| BILLING_MONGODB_URI | MONGODB_URI in backend/services/billing/.env |
| FIREBASE_SERVICE_ACCOUNT_JSON | Full single-line JSON from backend/services/auth/serviceAccountKey.json |
| GROQ_API_KEY | Same key in backend/services/agent/.env |
| GOOGLE_API_KEY | Same key in backend/services/agent/.env |
| OPENROUTER_API_KEY | Same key in backend/services/agent/.env |
| TAVILY_API_KEY | Same key in backend/services/agent/.env |
| QDRANT_URL | Copy the working HTTPS endpoint from backend/services/agent/.env |
| QDRANT_API_KEY | Copy the matching database key from backend/services/agent/.env |
| RAZORPAY_KEY_ID | Same key in backend/services/billing/.env |
| RAZORPAY_KEY_SECRET | Same key in backend/services/billing/.env |

Keep all four database names. Set both Qdrant fields for long PDF semantic search. The local integration test retrieved five Qdrant matches across 21 chunks. Keyword fallback can still produce a correct answer if Qdrant is down. Leave the optional GOOGLE_VISION_MODEL unset for the tested default gemini-flash-lite-latest. Razorpay keys currently use test mode. Enable automatic capture in the Razorpay test dashboard and check the checkout flow there before accepting real payments.

To copy the Firebase value without printing it, use PowerShell on a trusted machine. Paste directly into Render, then clear clipboard and clipboard history.

```powershell
Get-Content ./backend/services/auth/serviceAccountKey.json -Raw | ConvertFrom-Json | ConvertTo-Json -Compress -Depth 12 | Set-Clipboard
```

5. Click **Create Web Service**. Under **Connect > Outbound**, copy the service IP ranges to the MongoDB Atlas project network access list. Retry the deploy if its initial database connection failed.
6. Check the assigned URL. Use its actual origin below. The Render hostname in the local config is an example until confirmed. Do not point production traffic at another person's service.

```powershell
$render = 'https://YOUR-SERVICE.onrender.com'
curl.exe -i "$render/health"
```

Expect HTTP 200 and OK. Render provides PORT. Leave HOST unset. MongoDB handles sessions, chat memory and rate limits automatically. Leave browser variables and internal service URLs unset.

[Render image deployment](https://render.com/docs/deploying-an-image) and [outbound addresses](https://render.com/docs/outbound-ip-addresses).

## 4. Build and deploy the frontend

In frontend/.env, check VITE_FIREBASE_API_KEY and VITE_RAZORPAY_KEY_ID. These are public browser settings. The Razorpay ID must match Render. Never put private keys or database credentials in VITE_ variables. Production uses /api through the rewrite, so VITE_SERVER_URL is ignored.

Keep the same PowerShell session with $render set. Run from the root.

```powershell
npx.cmd --yes --package=node@24.24.0 -c "npm.cmd run lint --prefix frontend && npm.cmd run build --prefix frontend"
if ($LASTEXITCODE -ne 0) { throw 'Frontend checks failed' }
$site = node ./prepare-vercel.mjs $render
if ($LASTEXITCODE -ne 0 -or !$site) { throw 'Staging failed' }
Set-Location -LiteralPath $site
Get-Content ./vercel.json
npx.cmd --yes vercel@latest login
npx.cmd --yes vercel@latest --prod
```

Stop on any error. The helper copies the static build into a new temporary folder outside the repository and writes the actual Render URL into its rewrite. Verify the URL before uploading. Select your own team, create a project the first time, choose directory ./ and preset Other. Leave the build and install commands empty and serve the current folder. Decline Git linking if prompted. No cloud environment variables are needed on Vercel for this locally built static site. Save the production hostname. [Vercel CLI](https://vercel.com/docs/cli/deploy).

## 5. Verify production

1. In Firebase Console open multimindai-f5ee5 > Authentication > Settings > Authorized domains. Add the Vercel production hostname without https:// or a slash. Check that Google is enabled in Sign-in method.
2. Visit https://YOUR-SITE.vercel.app/api/me while signed out. Expect HTTP 400 with an unauthorized JSON message. HTML indicates a missing rewrite.
3. Sign in, reload, open the balance drawer and check history. Use an account with credits.
4. Try Chat, an Auto follow-up, Search, Coding, PDF, PPT, Vision and image/PDF attachments. Check downloads within 10 minutes. Generated files are limited to 15 MiB. Free hosting can cold-start and large jobs can time out.
5. For future changes publish a fresh Docker tag and select it in Render. Rebuild the frontend, rerun the staging command, then use `npx.cmd --yes vercel@latest link` to select your existing project before deploying with --prod. No Git push is involved.

## Optional local regression checks

Use an empty disposable MongoDB only. Run from the repository root with port 27981 unused. Ensure the Docker command succeeds before continuing.

```powershell
docker run --rm -d --name cortex-local-qa --tmpfs /data/db -p 127.0.0.1:27981:27017 mongo:7
node backend/checks/integration.mjs
docker stop cortex-local-qa
```

For live AI tests run `node backend/checks/integration.mjs --live` before stopping the database. This uses provider quota, synthetic data and mock payments. It does not use personal account credits. Google sign-in, real payments, the microphone and deployed routing require separate interactive checks.
