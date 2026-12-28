// Run explicitly against a disposable loopback MongoDB. No real login or payment.
import assert from "node:assert/strict"
import { channel } from "node:diagnostics_channel"
import { createHmac, generateKeyPairSync, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { setTimeout as delay } from "node:timers/promises"

const live = process.argv.includes("--live")
const run = randomUUID().replaceAll("-", "")
for (const service of ["AUTH", "CHAT", "BILLING", "AGENT"]) {
  process.env[service + "_MONGODB_URI"] = "mongodb://127.0.0.1:27981/" + service + run
}
Object.assign(process.env, {
  PORT:"10987", HOST:"127.0.0.1",
  RAZORPAY_KEY_ID:"test", RAZORPAY_KEY_SECRET:randomUUID(),
  FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({
    project_id:"test", client_email:"local@example.org",
    private_key:generateKeyPairSync("rsa",{modulusLength:2048}).privateKey.export({type:"pkcs8",format:"pem"})
  })
})
const env = live ? parseEnv(readFileSync(new URL("../services/agent/.env", import.meta.url),"utf8")) : {}
for (const key of ["GOOGLE_API_KEY","GROQ_API_KEY","OPENROUTER_API_KEY","TAVILY_API_KEY","QDRANT_URL","QDRANT_API_KEY"]) {
  process.env[key] = env[key] || "test"
}

let failed = false
async function check(name, work) {
  try {
    await work()
    console.log("PASS", name)
  } catch (error) {
    failed = true
    console.error("FAIL", name, error.name, error.code, error.stack?.split("\n").find(line=>line.includes("integration.mjs")))
  }
}
const {start} = await import("../gateway/server.js")
const {default:User} = await import("../services/auth/models/user.model.js")
const {default:cache} = await import("../services/auth/config/cache.js")
const {default:razorpay} = await import("../services/billing/config/razorpay.js")
await start()
await check("MongoDB cache expiry, deletion and rate limits", async()=>{
  const key = randomUUID()
  await cache.set(key, "old", -1)
  assert.equal(await cache.get(key), undefined)
  await cache.set(key, "current", 60)
  assert.equal(await cache.get(key), "current")
  await cache.del(key)
  assert.equal(await cache.get(key), undefined)
  const {checkAgentLimit} = await import("../services/agent/config/agentLimit.js")
  for (let i=1; i<=5; i++) assert.equal((await checkAgentLimit(key,"pdf")).remaining,5-i)
  await assert.rejects(checkAgentLimit(key,"pdf"), err=>err.status===429 && err.data.remainingTime>0)
})
const id = randomUUID()
const user = await User.create({firebaseUid:id, credits:0, totalCredits:0})
await cache.set("user-session-"+user.id,id)
await cache.set("session-"+id,JSON.stringify({userId:user.id, credits:0}))
const api = (path, body, session=id) => {
  const headers = {cookie:"session="+session}
  if (body && !(body instanceof FormData)) {
    headers["content-type"]="application/json"
    body=JSON.stringify(body)
  }
  return fetch("http://127.0.0.1:10987"+path,{headers,body,method:body?"POST":"GET",signal:AbortSignal.timeout(160000)})
}
await delay(150)
assert.equal((await api("/health")).status,200)
const conversation = await (await api("/api/chat/create-conversation")).json()
const chatPath = "/api/chat/get-messages/"+conversation._id
await check("health, sessions, chat ownership, no-credit guard",async()=>{
  assert.equal((await api("/api/me")).status,200)
  const other = randomUUID()
  await cache.set("session-"+other,JSON.stringify({userId:randomUUID()}))
  assert.equal((await api(chatPath,null,other)).status,404)
  const edit = {id:conversation._id,title:"Local test"}
  assert.equal((await api("/api/chat/update-conversation",edit,other)).status,404)
  assert.equal((await (await api("/api/chat/update-conversation",edit)).json()).title,edit.title)
  assert.equal((await api("/api/agent/chat",{conversationId:conversation._id,agent:"chat",prompt:"hello"})).status,402)
  assert.deepEqual(await (await api(chatPath)).json(),[])
})

await check("mock checkout, payment capture, concurrent verification and retry",async()=>{
  const order = {id:"order_"+run,currency:"INR",amount:19900}
  razorpay.orders.create = async input => { assert.equal(input.amount, order.amount); return order }
  const create = plan=>api("/api/billing/create",{plan})
  assert.equal((await create("free")).status,404)
  assert.equal((await create("starter")).status,200)
  const payload={razorpay_order_id:order.id, razorpay_payment_id:"pay_test", razorpay_signature:"bad"}
  const verify = ()=>api("/api/billing/verify",payload)
  assert.equal((await verify()).status,400)
  payload.razorpay_signature = createHmac("sha256",process.env.RAZORPAY_KEY_SECRET).update(order.id+"|pay_test").digest("hex")
  const receipt={order_id:order.id,amount:19900,currency:"INR",status:"authorized"}
  razorpay.payments.fetch=async()=>receipt
  assert.equal((await verify()).status,409)
  receipt.status="captured"
  for (const r of await Promise.all([verify(),verify()])) assert.equal(r.status,200)
  assert.equal((await verify()).status,200)
  assert.equal((await User.findById(user.id)).credits,500)
  assert.equal((await (await api("/api/me")).json()).credits,500)
})

if (live) {
  const {generatePdf}=await import("../services/agent/utils/generatePdf.js")
  const {createCanvas}=await import("../services/agent/node_modules/@napi-rs/canvas/index.js")
  const canvas=createCanvas(80,80)
  const ctx=canvas.getContext("2d")
  ctx.fillStyle="blue"
  ctx.fillRect(0,0,80,80)
  const tests=[
    ["chat","Reply only with 7 plus 8 as digits",1,/15/],
    ["auto","What is the previous result plus two? Reply with digits.",1,/17/],
    ["search","Find the official Vite guide, give just the URL.",5,/https?:\/\/(?:www\.)?vite(?:js)?\.dev\/guide/i],
    ["pdf","Create a short one-page PDF on rain.",10,/Download PDF/i],
    ["ppt","Make a short two-slide presentation about rain.",10,/Download PPT/i],
    ["pdfRag","What is the sample number?",10,/8235/],
    ["longPdf","What is the sample number?",10,/8235/],
    ["imageAnalyzer","What color is this square?",10,/blue/i],
    ["coding","Generate a minimal website with a blue Hello button. Use index.html, style.css, script.js.",10,/generated/i],
    ["vision","Generate an image of a teal apple on white.",10,/Download Image/i]
  ]
  for (const [name,prompt,cost,expected] of tests) {
    if (process.argv.length>3 && !process.argv.slice(3).includes(name)) continue
    await check(name,async()=>{
      const before=(await User.findById(user.id)).credits
      const conv = ["auto","chat"].includes(name) ? conversation : await (await api("/api/chat/create-conversation")).json()
      const body=new FormData()
      body.set("prompt",prompt)
      body.set("conversationId",conv._id)
      body.set("agent",["pdfRag","longPdf","imageAnalyzer"].includes(name)?"auto":name)
      if (name==="pdfRag" || name==="longPdf") {
        const pdf=await generatePdf({title:"Weather",sections:[{heading:"Rain",points:["Light rain in spring. ".repeat(name==="longPdf"?630:1),"Sample number 8235"]}]})
        body.set("file",new Blob([pdf],{type:"application/pdf"}),"sample.pdf")
      }
      if (name==="imageAnalyzer") body.set("file",new Blob([canvas.toBuffer("image/png")],{type:"image/png"}),"sample.png")
      const retrieval = channel("cortex.pdf.retrieval")
      const events = []
      const record = event => events.push(event)
      if (name==="longPdf") retrieval.subscribe(record)
      let response
      try {
        response=await api("/api/agent/chat",body)
      } finally {
        if (name==="longPdf") retrieval.unsubscribe(record)
      }
      const result=await response.json()
      if (name==="longPdf") {
        console.log("PDF retrieval", events)
        assert.equal(events.length,1)
        assert.equal(events[0].source,"qdrant")
        assert.ok(events[0].matches>0)
      }
      assert.equal(response.status,200)
      assert.match(result.answer,expected)
      assert.equal(result.credits,before-cost)
      if (name==="coding") assert.ok(result.artifacts[0].files.some(f=>f.name==="index.html" && f.content))
      if (["pdf","ppt","vision"].includes(name)) {
        const file=await api(result.answer.match(/\/api\/files\/[\da-f-]+/)[0])
        assert.equal(file.status,200)
        const bytes=Buffer.from(await file.arrayBuffer())
        assert.ok(bytes.length>500)
        if(name==="pdf") assert.equal(bytes.toString("ascii",0,4),"%PDF")
        if(name==="ppt") assert.equal(bytes.toString("ascii",0,2),"PK")
        if(name==="vision") assert.match(file.headers.get("content-type"),/^image\//)
      }
      const history=await (await api("/api/chat/get-messages/"+conv._id)).json()
      assert.equal(history.at(-1).content,result.answer)
    })
  }
}
await check("logout and session invalidation",async()=>{
  assert.equal((await api("/api/auth/logout")).status,200)
  assert.equal((await api("/api/me")).status,400)
})
process.exit(failed?1:0)
