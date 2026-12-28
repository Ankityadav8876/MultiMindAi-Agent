import { saveDownload } from "../utils/downloads.js"
import { getModel } from "../config/llmModels.js"
import { generatePpt } from "../utils/generatePpt.js"
import { checkAgentLimit } from "../config/agentLimit.js"
export const pptAgent=async (state) => {

        await checkAgentLimit(state.userId,"ppt")
        const llm=await getModel("ppt")
        const prompt=`You are a professional presentation designer.

Return ONLY valid JSON.

Format:

{
"title":"",
"subtitle":"",
"slides":[
{
"title":"",
"points":[
"",
"",
"",
""
]
}
]
}

Rules:

- Generate exactly 6 content slides.
- Each slide should have 4-6 concise bullet points.
- No markdown.
- No explanation.
- No code block.
- Return ONLY JSON.

Topic:

${state.prompt}`

const res=await llm.invoke(prompt)
const content = typeof res.content === "string" ? res.content : JSON.stringify(res.content)
const json = content.match(/\{[\s\S]*\}/)?.[0]
if (!json) throw new Error("The model returned an invalid presentation outline. Please try again.")
const data=JSON.parse(json)
const ppt=await generatePpt(data)
const buffer=await ppt.write({
    outputType:"nodebuffer"
})

const filename=`ppt-${Date.now()}.pptx`

const downloadUrl=await saveDownload(filename,buffer,"application/vnd.openxmlformats-officedocument.presentationml.presentation",10*60)

return {
    ...state,
    aiResponse:`# ✅ Presentation Generated

**${data.title}**

📥 [Download PPT](${downloadUrl})

_Link expires in 10 minutes._`
}
}
