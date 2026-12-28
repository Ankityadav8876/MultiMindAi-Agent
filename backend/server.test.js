import test from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync } from "node:crypto"
import { once } from "node:events"

for (const name of ["GROQ", "OPENROUTER", "GOOGLE", "TAVILY"]) process.env[name + "_API_KEY"] = "test"
process.env.RAZORPAY_KEY_ID = "test"
process.env.RAZORPAY_KEY_SECRET = "test"
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
  project_id: "test", client_email: "test@example.org",
  private_key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" })
})

test("public API readiness and access boundaries", async t => {
  const { publicApp } = await import("./gateway/server.js")
  let ready = false
  const server = publicApp(() => ready).listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const request = (path, method = "GET") => fetch("http://127.0.0.1:" + server.address().port + path, { method })
  assert.equal((await request("/health")).status, 503)
  ready = true
  process.env.RENDER_GIT_COMMIT = "a".repeat(40)
  const health = await request("/health")
  assert.equal(health.status, 200)
  assert.equal(health.headers.get("x-cortex-commit"), process.env.RENDER_GIT_COMMIT)
  assert.equal(await health.text(), "OK")
  for (const path of ["auth/update-plan", "auth/deduct-credits", "chat/save-message"])
    assert.equal((await request("/api/" + path, "POST")).status, 404)
  assert.equal((await request("/api/me")).status, 400)
  assert.equal((await request("/api/agent/chat", "POST")).status, 400)
})
