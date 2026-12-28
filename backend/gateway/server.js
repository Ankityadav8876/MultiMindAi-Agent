import "dotenv/config"
import express from "express"
import cookieParser from "cookie-parser"
import { once } from "node:events"
import protect from "./middleware/auth.middleware.js"
import { getCurrentUser } from "./controllers/user.controller.js"
import { login, logOut } from "../services/auth/controllers/auth.controller.js"
import auth from "../services/auth/routes/auth.route.js"
import chat from "../services/chat/routes/chat.routes.js"
import Conversation from "../services/chat/models/coversation.model.js"
import { createConversation, getConversations, getMessages, updateConversation } from "../services/chat/controllers/chat.controller.js"
import billing from "../services/billing/routes/billing.route.js"
import agent from "../services/agent/routes/agent.route.js"
import { getDownload } from "../services/agent/utils/downloads.js"

export function publicApp(ready) {
  const app = express()
  app.get("/health", (req, res) => {
    res.set("Cache-Control", "no-store")
    const revision = process.env.RENDER_GIT_COMMIT
    if (/^[a-f0-9]{40}$/.test(revision)) res.set("X-Cortex-Commit", revision)
    res.sendStatus(ready() ? 200 : 503)
  })
  app.use(cookieParser(), express.json())
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "private, no-store")
    next()
  })
  app.post("/api/auth/login", login)
  app.get("/api/auth/logout", logOut)
  app.get("/api/files/:id", getDownload)
  app.get("/api/me", protect, getCurrentUser)
  app.get("/api/chat/create-conversation", protect, createConversation)
  app.get("/api/chat/get-conversations", protect, getConversations)
  app.post("/api/chat/update-conversation", protect, updateConversation)
  app.get("/api/chat/get-messages/:conversationId", protect, async (req, res) => {
    const id = req.params.conversationId
    if (!/^[a-f0-9]{24}$/.test(id) || !await Conversation.exists({ _id: id, userId: req.user.userId }))
      return res.sendStatus(404)
    return getMessages(req, res)
  })
  app.use("/api/billing", protect, billing)
  app.use("/api/agent", protect, agent)
  app.use((err, req, res, next) => {
    if (err.code === "LIMIT_FILE_SIZE") return res.status(413).json({message:"Upload a file smaller than 20 MB."})
    if (err.status && err.data) return res.status(err.status).json(err.data)
    console.error(err.name, err.code)
    res.status(err.status || 500).json({ message: "Request failed" })
  })
  return app
}

export async function start() {
  const databases = await Promise.all(["auth", "chat", "agent", "billing"].map(async name => {
    const { default: connect } = await import("../services/" + name + "/config/db.js")
    return connect(process.env[name.toUpperCase() + "_MONGODB_URI"])
  }))
  // Internal writes and plan changes are available only on loopback.
  const internal = express()
  internal.use(express.json({limit:"2mb"}))
  internal.use("/auth", auth)
  internal.use("/chat", chat)
  const server = internal.listen(0, "127.0.0.1")
  await once(server, "listening")
  const base = "http://127.0.0.1:" + server.address().port
  process.env.AUTH_SERVICE = base + "/auth"
  process.env.CHAT_SERVICE = base + "/chat"
  publicApp(() => databases.every(db => db.connection.readyState === 1))
    .listen(process.env.PORT || 10000, process.env.HOST || "0.0.0.0")
}
