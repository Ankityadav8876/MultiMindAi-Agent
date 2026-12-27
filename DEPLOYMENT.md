# Cortex deployment

1. In Render create a Blueprint from this repository on main. The root render.yaml starts one free Node service with four separate Mongo connections. For each AUTH, CHAT, AGENT and BILLING prefixed MONGODB_URI use MONGODB_URI from the corresponding backend/services/<name>/.env. Keep the database names. Allow the service outbound IPs in Atlas.
2. FIREBASE_SERVICE_ACCOUNT_JSON is the complete compact JSON from backend/services/auth/serviceAccountKey.json. Use the agent .env for the AI and Qdrant fields and billing .env for both Razorpay fields. Keep secrets in Render only. This entry point uses MongoDB TTL collections for sessions, cache, rate limits and generated files. No Redis URL or AWS keys are needed. Generated files have a 15 MiB limit. Old S3 links are not migrated.
3. Check /health returns 200 and confirm the assigned hostname matches frontend/vercel.json before sending any traffic. Change the rewrite if Render adds a suffix.
4. In Vercel import main with repository root ./ and Other preset and only VITE_FIREBASE_API_KEY and VITE_RAZORPAY_KEY_ID from frontend/.env. The API uses a same-origin rewrite. Add the final Vercel hostname under Firebase Authentication authorized domains.
5. Test /health on Render, /api/me on Vercel (400 when signed out), Google login, chat, downloads, logout and sandbox payments. Review AWS resources separately before retiring them.

For local combined operation set the Render variables including CACHE_BACKEND=mongo in the shell and run npm run build then npm start from backend. Use a same-origin reverse proxy for /api. Run npm test in backend and npm run lint and npm run build in frontend.
