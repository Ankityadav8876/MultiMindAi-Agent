import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

// Move only a copy of the built site into an isolated, Git-free upload folder.
const origin = process.argv[2]?.replace(/\/$/, "")
if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin || "")) {
  throw new Error("Provide the HTTPS origin of your Render web service.")
}
const dist = fileURLToPath(new URL("./frontend/dist/", import.meta.url))
if (!existsSync(join(dist, "index.html"))) throw new Error("Build the frontend first.")
for (const name of readdirSync(dist, {recursive:true, withFileTypes:true})) {
  if (name.isSymbolicLink() || name.name.startsWith(".") || /\.(pem|key|map|env|json)$/i.test(name.name)) {
    throw new Error("Unexpected file in dist: " + name.name)
  }
}
const target = mkdtempSync(join(tmpdir(), "cortex-static-"))
cpSync(dist, target, {recursive:true})
const { rewrites } = JSON.parse(readFileSync(new URL("./frontend/vercel.json", import.meta.url)))
rewrites[0].destination = origin + "/api/:path*"
writeFileSync(join(target,"vercel.json"), JSON.stringify({framework:null, rewrites}, null, 2))
console.log(target)
