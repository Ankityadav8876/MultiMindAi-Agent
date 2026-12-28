import { readFile } from "node:fs/promises"
import { checkAgentLimit } from "../config/agentLimit.js"
import { solidColorAnswer } from "../utils/analyzerEvidence.js"

export async function imageAnalyzer(state) {
  await checkAgentLimit(state.userId, "vision")
  const bytes = await readFile(state.file.path)
  if (state.file.mimetype === "image/png") {
    const color = await solidColorAnswer(bytes, state.prompt)
    if (color) return { ...state, aiResponse: color }
  }
  const data = bytes.toString("base64")
  const model = process.env.GOOGLE_VISION_MODEL || "gemini-flash-lite-latest"
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GOOGLE_API_KEY },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      generationConfig: { temperature: 0 },
      contents: [{ parts: [
        { text: state.prompt || "Describe the visible image." },
        { inlineData: { mimeType: state.file.mimetype, data } }
      ] }]
    })
  })
  if (!response.ok) throw Object.assign(new Error("Image analysis failed"), { status: response.status })
  const { candidates } = await response.json()
  const aiResponse = candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text).join("")
  return { ...state, aiResponse }
}
