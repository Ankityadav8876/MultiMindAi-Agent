import { start } from "./gateway/server.js"

start().catch(error => {
  console.error("Startup failed", error.name, error.code)
  process.exit(1)
})
