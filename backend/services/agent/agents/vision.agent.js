import { setTimeout as delay } from "node:timers/promises"
import { saveDownload } from "../utils/downloads.js"
import { getModel } from "../config/llmModels.js"
import axios from "axios"
import { checkAgentLimit } from "../config/agentLimit.js"
export const visionAgent=async (state) => {

        await checkAgentLimit(state.userId,"vision")
         const llm=await getModel("vision")
    const res=await llm.invoke(`
        You are an elite AI image prompt engineer.

Convert the user request into a highly detailed image generation prompt.

Requirements:

- Cinematic lighting
- Professional composition
- Ultra realistic
- High detail
- Beautiful color palette
- Sharp focus
- 8K quality
- Photorealistic
- Depth of field
- Professional photography
- Stunning visuals

Return only the image prompt.

User Request:
${state.prompt}

        `)

const prompt=res.content.trim()

const imageUrl=`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}`

const imageRes = await fetchImage(imageUrl)
const buffer=Buffer.from(imageRes.data)
const mime = imageRes.headers["content-type"]?.split(";")[0]
const ext = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[mime]
if (!ext) throw new Error("Expected image data")
const filename = "image-" + Date.now() + "." + ext

const downloadUrl=await saveDownload(filename,buffer,mime,10*60)

return {
    ...state,
    aiResponse:`
![Generated Image](${downloadUrl})

📥 [Download Image](${downloadUrl})

⏳ Link expires in 10 minutes.`
}
}

async function fetchImage(url) {
  const deadline = AbortSignal.timeout(110000)
  for (let attempt = 0; ; attempt++) {
    try {
      return await axios.get(url, { responseType:"arraybuffer", signal:deadline, maxContentLength:15 * 1024 ** 2 })
    } catch (error) {
      const retryable = [502,503,504].includes(error.response?.status) || error.code === "ECONNRESET"
      if (!retryable || attempt >= 2 || deadline.aborted) throw error
      await delay(2000 * (attempt+1), undefined, {signal:deadline})
    }
  }
}
