import {setTimeout as sleep} from "node:timers/promises"

const {GITHUB_SHA: sha, RENDER_SERVICE_URL: origin, RENDER_DEPLOY_HOOK_URL: hook} = process.env
if (!/^[0-9a-f]{40}$/.test(sha) || !/^https:\/\/[a-z0-9-]+\.onrender\.com\/?$/.test(origin))
  throw new Error("Invalid commit or Render service URL")
if (!/^https:\/\/api\.render\.com\/deploy\/srv-[a-z0-9-]+\?key=\S+$/i.test(hook))
  throw new Error("Expected a Render web service deploy hook")
const url = new URL(hook)
url.searchParams.set("ref", sha)
const response = await fetch(url, {
  method:"POST", redirect:"error", signal:AbortSignal.timeout(30000)
}).catch(()=>{ throw new Error("Render hook could not be reached") })
if (!response.ok) throw new Error("Render deploy request failed with HTTP " + response.status)

const deadline = Date.now() + 20 * 60_000
while (Date.now() < deadline) {
  const health = await fetch(new URL("/health", origin), {
    redirect:"error", signal:AbortSignal.timeout(15000)
  }).catch(()=>null)
  if (health?.status === 200 && health.headers.get("x-cortex-commit") === sha) {
    console.log("Render is healthy on " + sha)
    break
  }
  console.log("Waiting for the tested revision on Render")
  await sleep(15000)
}
if (Date.now() >= deadline) throw new Error("Render did not become ready on the tested revision")
