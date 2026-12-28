import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { fileURLToPath } from "node:url"

// Keep service credentials in this process. Vite only exposes VITE_ variables.
process.chdir(fileURLToPath(new URL("./backend/", import.meta.url)))
for (const name of ["auth", "agent", "billing", "chat"]) {
  const env = parseEnv(readFileSync("services/" + name + "/.env", "utf8"))
  if (!env.MONGODB_URI) throw new Error("Missing MONGODB_URI for " + name)
  process.env[name.toUpperCase() + "_MONGODB_URI"] = env.MONGODB_URI
  for (const [key,value] of Object.entries(env)) {
    if (/^(GROQ_|GOOGLE_|TAVILY_|QDRANT_|OPENROUTER_|RAZORPAY_)/.test(key)) process.env[key] = value
  }
}
Object.assign(process.env, {
  FIREBASE_SERVICE_ACCOUNT_JSON: readFileSync("services/auth/serviceAccountKey.json","utf8"),
  PORT: "10000", HOST: "127.0.0.1", VITE_SERVER_URL: "/"
})
const { start } = await import("./backend/gateway/server.js")
await start()
const { createServer } = await import("./frontend/node_modules/vite/dist/node/index.js")
const server = await createServer({
  root: fileURLToPath(new URL("./frontend/", import.meta.url)),
  server: {
    host:"localhost", port:5187, strictPort:true,
    proxy:{ "/api":"http://127.0.0.1:10000" }
  }
})
await server.listen()
server.printUrls()
