# CortexAI

[![CI and deployment](https://github.com/Ankityadav8876/MultiMindAi-Agent/actions/workflows/cortex.yml/badge.svg?branch=main)](https://github.com/Ankityadav8876/MultiMindAi-Agent/actions/workflows/cortex.yml)

CortexAI is a multi-agent workspace for research, coding and document analysis. Ask a question, attach a PDF or image, or turn a conversation into a downloadable report or slide deck.

**[Open CortexAI](https://cortex-multimind-ai.vercel.app/)** · [Deployment guide](DEPLOYMENT.md) · [Backend health](https://cortex-multimind-ai.onrender.com/health) · [Workflow runs](https://github.com/Ankityadav8876/MultiMindAi-Agent/actions)

## Try it

Sign in with Google and check your credit balance. Choose **Auto** to route a prompt or select a mode directly. For file analysis, attach the file and send your question in the same message.

| Mode or attachment | Example | Credits |
| --- | --- | ---: |
| Auto | Choose an agent based on my request | Routed cost |
| Chat | Explain how a browser caches a page. | 1 |
| Search | Find the official Vite deployment guide and link to it. | 5 |
| Coding | Build a responsive pricing page with a monthly toggle. | 10 |
| PDF | Create a one-page project brief for a weather app. | 10 |
| PPT | Make a five-slide introduction to solar energy. | 10 |
| Vision | Generate an illustration of a lighthouse at dusk. | 10 |
| PDF Analyzer | Attach a report and ask which milestones are due in June. | 10 |
| Image Analyzer | Attach a chart and ask which category grew fastest. | 10 |

Uploads are limited to 20 MiB. PDFs need extractable text. Generated downloads are temporary and limited to 15 MiB. Save them promptly and verify important answers against the source.

## Architecture

```mermaid
flowchart LR
    UI["React + Vite on Vercel"] -->|"/api/*"| API["Express gateway on Render"]
    UI -->|Google sign-in| Firebase
    API --> Auth
    API --> Chat
    API --> Billing
    API --> Agents["LangGraph router"]
    Auth --> MongoDB
    Chat --> MongoDB
    Billing --> MongoDB
    Billing --> Razorpay
    Agents --> MongoDB
    Agents --> Qdrant
    Agents --> Providers["AI and search providers"]
```

- **Frontend** uses React, Redux Toolkit, Tailwind CSS and Monaco Editor. Vite proxies local API requests. Vercel rewrites production requests to Render.
- **Backend** runs the gateway and four service modules in one Node.js process. MongoDB stores accounts, sessions, conversations, credits and temporary downloads.
- **Retrieval** sends long PDFs through chunking, embeddings and Qdrant similarity search. Keyword ranking supplements semantic matches and provides a fallback if vector search fails.
- **Providers** include Groq, Google Gemini, OpenRouter, Tavily and Pollinations. Prompts and relevant file content may reach external providers. Use non-sensitive samples for testing.

## Run locally

Use Node.js 24.12 or newer in the 24.x series, npm and Git. You need MongoDB access, a Firebase project with Google sign-in enabled and credentials for the services you use. Use separate development databases and Razorpay test keys.

### 1. Install dependencies

```sh
git clone https://github.com/Ankityadav8876/MultiMindAi-Agent.git
cd MultiMindAi-Agent
npm run build --prefix backend
npm ci --prefix frontend
```

### 2. Configure the local files

Create the following files relative to the repository root. In each `.env` file, put one `NAME=value` pair per line. Keep credentials out of version control.

| File | Required settings |
| --- | --- |
| `backend/services/auth/.env` | `MONGODB_URI` for accounts and sessions |
| `backend/services/chat/.env` | `MONGODB_URI` for conversations |
| `backend/services/billing/.env` | `MONGODB_URI`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` |
| `backend/services/agent/.env` | `MONGODB_URI`, `GROQ_API_KEY`, `GOOGLE_API_KEY`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY`, `QDRANT_URL`, `QDRANT_API_KEY` |
| `backend/services/auth/serviceAccountKey.json` | Firebase Admin service account JSON for the same project as the web app |
| `frontend/.env` | `VITE_FIREBASE_API_KEY`, `VITE_RAZORPAY_KEY_ID` |

If you use your own Firebase project, update the web app identifiers in [firebase.js](frontend/utils/firebase.js) and authorize `localhost` in Firebase Authentication. The browser's Razorpay key ID must match the backend key ID. Only public settings belong in `VITE_*` variables.

### 3. Start the app

```sh
node run-local.mjs
```

Open [localhost:5187](http://localhost:5187) and check [API readiness](http://127.0.0.1:10000/health). Expect HTTP 200 and `OK`. Stop both servers with Ctrl+C.

## Test and build

Run these commands from the repository root after installing dependencies.

```sh
npm test --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

The [integration suite](backend/checks/integration.mjs) uses disposable MongoDB databases on port 27981 and mock payments. Follow the [regression setup](DEPLOYMENT.md#optional-local-regression-checks) before running it. Live provider checks are opt-in and can consume provider quota.

## Deploy with GitHub Actions

The [workflow](.github/workflows/cortex.yml) tests every push and every pull request targeting `main`. Only a successful push to `main` or a manual run on `main` can publish production. See the [hosting guide](DEPLOYMENT.md#github-actions) for Render's 14 runtime settings, Vercel configuration and Firebase authorized domains.

Configure these seven [GitHub Actions repository secrets](https://github.com/Ankityadav8876/MultiMindAi-Agent/settings/secrets/actions).

| Destination | Names | Where to find them |
| --- | --- | --- |
| Render | `RENDER_DEPLOY_HOOK_URL`, `RENDER_SERVICE_URL` | Private deploy hook and public service origin without `/health` |
| Vercel | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Deployment token, owning team ID and frontend project ID |
| Frontend build | `VITE_FIREBASE_API_KEY`, `VITE_RAZORPAY_KEY_ID` | Public web app key and Razorpay key ID from `frontend/.env` |

**A green workflow badge alone does not confirm deployment.** If a required secret is absent, the production job reports a warning and skips both hosts.

1. After pushing to `main`, open **Actions → CortexAI CI and deployment** and select the run for your commit. Use **Run workflow** only when you want to deploy without a new push.
2. Confirm the production job waited for Render's `/health` endpoint to return the tested commit in `X-Cortex-Commit`.
3. Check that the Vercel publish step ran and the run summary lists both deployments. Open the live site, sign in, refresh and send a test prompt.
